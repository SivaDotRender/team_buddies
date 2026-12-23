import { Room, Client } from 'colyseus';
import { performance } from 'node:perf_hooks';
import type {
  PlayerInput,
  MatchSnapshot,
  MatchEventMsg,
  MatchEnded,
  MatchResultsData,
  LockedMatchConfig,
  Player,
  Team,
  EntitySnapshot,
  MatchEvent,
} from '@team-buddies/game-protocol';
import {
  MatchSimulation,
  getMap,
  resetEntityIdCounter,
  AiController,
  isBuddy,
  type TeamId,
  type PlayerId,
  type EntityId,
  type PlayerCommand,
  type MatchEvent as CoreMatchEvent,
  type LevelData,
} from '@team-buddies/game-core';
import { findLobbyRoom } from '../sessionRegistry.js';
import { MatchRoomState, TeamResultState, EntityState } from '../schema/MatchState.js';

export interface MatchRoomOptions {
  id?: string;
  lobbyRoomId: string;
  lockedConfig: LockedMatchConfig;
  players: Player[];
  teams: Team[];
  seed?: number;
}

interface PlayerSlot {
  playerId: PlayerId;
  teamId: TeamId;
  unitId: EntityId;
  connected: boolean;
  reconnectToken: string;
  reconnectTimer?: ReturnType<typeof setTimeout>;
  permanentAi: boolean;
}

const TICK_HZ = 60;
const TICK_MS = 1000 / TICK_HZ;
const SNAPSHOT_HZ = 20;
const SNAPSHOT_MS = 1000 / SNAPSHOT_HZ;
const INPUT_TIMEOUT_MS = 50;
const RECONNECT_WINDOW_MS = 120_000;

function makeId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

function makeToken(): string {
  return `rt_${Math.random().toString(36).slice(2)}_${Date.now().toString(36)}`;
}

/**
 * Colyseus room that runs the authoritative match simulation.
 *
 * - Instantiates MatchSimulation from game-core with a locked config and seed.
 * - Ticks the simulation at 60 Hz using a fixed interval loop.
 * - Broadcasts snapshots at 20 Hz and reliable events as they occur.
 * - Buffers player inputs by frame and simulates with a ≈50 ms timeout.
 * - Supports reconnect tokens and a 120 s reconnect window; disconnected
 *   human teams are AI-driven until reconnect or window expiry.
 * - Notifies the owning LobbyRoom when the match ends.
 */
export class MatchRoom extends Room<MatchRoomState> {
  private lockedConfig!: LockedMatchConfig;
  private lobbyRoomId!: string;
  private sim!: MatchSimulation;
  private level!: LevelData;
  private playerSlots = new Map<PlayerId, PlayerSlot>();
  private clientPlayerMap = new Map<string, PlayerId>();
  private inputBuffer = new Map<number, Map<PlayerId, PlayerCommand>>();
  private aiControllers = new Map<TeamId, AiController>();
  private tickTimer!: ReturnType<typeof setInterval>;
  private snapshotTimer!: ReturnType<typeof setInterval>;
  private currentFrame = 0;
  private frameStartTime = 0;
  private ended = false;

  onCreate(options: MatchRoomOptions) {
    this.autoDispose = false;
    this.roomId = options.id ?? makeId('match');
    this.lockedConfig = options.lockedConfig;
    this.lobbyRoomId = options.lobbyRoomId;

    const level = getMap(options.lockedConfig.worldId, options.lockedConfig.mapId);
    if (!level) {
      throw new Error(`Unknown map: ${options.lockedConfig.worldId}/${options.lockedConfig.mapId}`);
    }
    this.level = level;

    const humanPlayerIds = options.players.map((p) => p.id);
    const seed = options.seed ?? Date.now();

    resetEntityIdCounter();
    this.sim = new MatchSimulation({
      config: options.lockedConfig,
      level,
      seed,
      humanPlayerIds,
    });

    // Build player slots mapping every human player to their active unit.
    for (const player of options.players) {
      if (player.teamId === null) continue;
      const unitId = this.sim.getActiveUnitForPlayer(player.id);
      if (!unitId) continue;
      const slot: PlayerSlot = {
        playerId: player.id,
        teamId: player.teamId,
        unitId,
        connected: false,
        reconnectToken: makeToken(),
        permanentAi: false,
      };
      this.playerSlots.set(player.id, slot);
    }

    const state = new MatchRoomState();
    state.phase = 'running';
    this.syncStateToRoomState(state);
    this.setState(state);

    this.frameStartTime = performance.now();
    this.registerMessages();
    this.startLoops();
  }

  onJoin(client: Client, options: { playerId?: PlayerId; reconnectToken?: string }) {
    let slot: PlayerSlot | undefined;

    if (options.reconnectToken) {
      slot = Array.from(this.playerSlots.values()).find((s) => s.reconnectToken === options.reconnectToken);
    }
    if (!slot && options.playerId) {
      slot = this.playerSlots.get(options.playerId);
    }

    if (!slot) {
      client.send('error', {
        type: 'error',
        code: 'invalid_match_join',
        message: 'Could not match player to a match slot',
      });
      return;
    }

    slot.connected = true;
    slot.permanentAi = false;
    if (slot.reconnectTimer) {
      clearTimeout(slot.reconnectTimer);
      slot.reconnectTimer = undefined;
    }
    this.clientPlayerMap.set(client.sessionId, slot.playerId);

    client.send('reconnect_token', {
      type: 'reconnect_token',
      playerId: slot.playerId,
      token: slot.reconnectToken,
    });

    this.notifyLobbyPlayerStatus(slot.playerId, 'connected');
  }

  onLeave(client: Client, consented: boolean) {
    const playerId = this.clientPlayerMap.get(client.sessionId);
    this.clientPlayerMap.delete(client.sessionId);
    if (!playerId) return;

    const slot = this.playerSlots.get(playerId);
    if (!slot) return;

    slot.connected = false;
    this.notifyLobbyPlayerStatus(playerId, 'disconnected');

    if (consented) {
      this.convertToPermanentAi(playerId);
      return;
    }

    slot.reconnectTimer = setTimeout(() => {
      this.convertToPermanentAi(playerId);
    }, RECONNECT_WINDOW_MS);
  }

  onDispose() {
    this.stopLoops();
  }

  private registerMessages() {
    this.onMessage('player_input', (client: Client, msg: PlayerInput) => {
      this.handleInput(client.sessionId, msg);
    });
  }

  private handleInput(sessionId: string, msg: PlayerInput) {
    if (this.ended) return;

    const playerId = this.clientPlayerMap.get(sessionId);
    if (!playerId) return;

    const slot = this.playerSlots.get(playerId);
    if (!slot || !slot.connected || slot.permanentAi) return;

    // Reject stale or far-future inputs.
    if (msg.frame < this.currentFrame) return;
    if (msg.frame > this.currentFrame + 10) return;

    // Validate unit ownership.
    if (msg.unitId !== slot.unitId) return;

    const cmd = this.toGameCoreCommand(msg, playerId);
    let frameBuffer = this.inputBuffer.get(msg.frame);
    if (!frameBuffer) {
      frameBuffer = new Map();
      this.inputBuffer.set(msg.frame, frameBuffer);
    }
    frameBuffer.set(playerId, cmd);
  }

  private toGameCoreCommand(msg: PlayerInput, playerId: PlayerId): PlayerCommand {
    return {
      frame: msg.frame,
      playerId,
      unitId: msg.unitId,
      actions: {
        move: { x: msg.actions.moveX, y: msg.actions.moveZ },
        aim: { x: msg.actions.aimX, y: msg.actions.aimY, z: msg.actions.aimZ },
        fire: msg.actions.fire,
        jump: msg.actions.jump,
        interact: msg.actions.interact,
        breakUse: msg.actions.breakUse,
        switchBuddy: msg.actions.switchBuddy,
        buildShape: msg.actions.buildShape,
      },
    };
  }

  private startLoops() {
    this.tickTimer = setInterval(() => this.simulateFrame(), TICK_MS);
    this.snapshotTimer = setInterval(() => this.broadcastSnapshot(), SNAPSHOT_MS);
  }

  private stopLoops() {
    clearInterval(this.tickTimer);
    clearInterval(this.snapshotTimer);
  }

  private simulateFrame() {
    if (this.ended) return;

    const now = performance.now();
    const deadline = this.frameStartTime + INPUT_TIMEOUT_MS;

    const frameBuffer = this.inputBuffer.get(this.currentFrame) ?? new Map();
    const connectedHumanSlots = Array.from(this.playerSlots.values()).filter(
      (s) => s.connected && !s.permanentAi
    );
    const allReceived = connectedHumanSlots.every((s) => frameBuffer.has(s.playerId));

    if (!allReceived && now < deadline) {
      // Wait for missing inputs or until the timeout expires.
      return;
    }

    const commands: PlayerCommand[] = Array.from(frameBuffer.values());

    // Fill disconnected human teams with AI commands.
    commands.push(...this.generateAiCommandsForDisconnectedHumans());

    const output = this.sim.tick(TICK_MS, commands);

    this.pruneInputBuffer();
    this.currentFrame++;
    this.frameStartTime = performance.now();

    this.syncStateToRoomState();
    this.processEvents(output.events);
  }

  private generateAiCommandsForDisconnectedHumans(): PlayerCommand[] {
    const out: PlayerCommand[] = [];
    for (const slot of this.playerSlots.values()) {
      if (slot.connected && !slot.permanentAi) continue;

      // Computer teams are already AI-controlled inside MatchSimulation.
      const team = this.sim.state.teams[slot.teamId];
      if (team?.isComputer) continue;

      let controller = this.aiControllers.get(slot.teamId);
      if (!controller) {
        controller = new AiController(slot.teamId, this.lockedConfig.computerDifficulty);
        this.aiControllers.set(slot.teamId, controller);
      }

      for (const entity of Object.values(this.sim.state.entities)) {
        if (
          isBuddy(entity) &&
          entity.teamId === slot.teamId &&
          entity.active &&
          entity.state !== 'dead'
        ) {
          const actions = controller.think(entity, this.sim.state, this.level);
          out.push({
            frame: this.currentFrame,
            playerId: slot.playerId,
            unitId: entity.id,
            actions,
          });
        }
      }
    }
    return out;
  }

  private pruneInputBuffer() {
    // Remove buffers for frames that have been simulated.
    for (const frame of this.inputBuffer.keys()) {
      if (frame <= this.currentFrame) {
        this.inputBuffer.delete(frame);
      }
    }
  }

  private syncStateToRoomState(state: MatchRoomState = this.state) {
    state.tick = this.sim.state.tick;
    state.elapsedMs = this.sim.state.elapsedMs;
    state.phase = this.sim.state.phase.kind;

    state.teams.clear();
    for (const team of Object.values(this.sim.state.teams)) {
      const ts = new TeamResultState();
      ts.id = team.id;
      ts.score = team.score;
      ts.kills = team.kills;
      ts.deaths = team.deaths;
      ts.eliminated = !team.active;
      state.teams.set(String(team.id), ts);
    }

    state.entities.length = 0;
    for (const entity of Object.values(this.sim.state.entities)) {
      if (!entity.active) continue;
      const es = new EntityState();
      es.id = entity.id;
      es.kind = entity.kind;
      es.teamId = entity.teamId ?? 0;
      es.posX = entity.position.x;
      es.posY = entity.position.y;
      es.posZ = entity.position.z;
      es.velX = entity.velocity.x;
      es.velY = entity.velocity.y;
      es.velZ = entity.velocity.z;
      es.health = entity.health;
      state.entities.push(es);
    }
  }

  private broadcastSnapshot() {
    if (this.ended) return;

    const snapshot: MatchSnapshot = {
      type: 'match_snapshot',
      tick: this.sim.state.tick,
      elapsedMs: this.sim.state.elapsedMs,
      teams: Object.fromEntries(
        Object.values(this.sim.state.teams).map((t) => [
          String(t.id),
          { id: t.id, score: t.score, kills: t.kills, deaths: t.deaths, eliminated: !t.active },
        ])
      ),
      entities: Object.values(this.sim.state.entities)
        .filter((e) => e.active)
        .map((e): EntitySnapshot => {
          return {
            id: e.id,
            kind: e.kind as EntitySnapshot['kind'],
            teamId: e.teamId,
            position: { ...e.position },
            velocity: { ...e.velocity },
            health: e.health,
          };
        }),
    };

    this.broadcast('match_snapshot', snapshot);
  }

  private processEvents(events: CoreMatchEvent[]) {
    for (const event of events) {
      if (event.type === 'match_ended') {
        this.handleMatchEnded(event);
        continue;
      }

      const protocolEvent = this.toProtocolEvent(event);
      if (protocolEvent) {
        const msg: MatchEventMsg = { type: 'match_event', event: protocolEvent };
        this.broadcast('match_event', msg);
      }
    }
  }

  private toProtocolEvent(event: CoreMatchEvent): MatchEvent | null {
    switch (event.type) {
      case 'entity_spawned':
        return {
          tick: event.tick,
          type: 'entity_spawned',
          payload: { entityId: event.entityId, kind: event.kind, teamId: event.teamId },
        };
      case 'entity_destroyed':
        return {
          tick: event.tick,
          type: 'entity_destroyed',
          payload: { entityId: event.entityId, reason: event.reason },
        };
      case 'damage_dealt':
        return {
          tick: event.tick,
          type: 'damage_dealt',
          payload: {
            targetId: event.targetId,
            sourceId: event.sourceId,
            amount: event.amount,
            lethal: event.remainingHealth <= 0,
          },
        };
      case 'crate_picked_up':
        return {
          tick: event.tick,
          type: 'crate_picked_up',
          payload: { crateId: event.crateId, unitId: event.unitId },
        };
      case 'crate_dropped':
        return {
          tick: event.tick,
          type: 'crate_dropped',
          payload: { crateId: event.crateId, unitId: event.unitId },
        };
      case 'crate_stacked':
        return {
          tick: event.tick,
          type: 'crate_stacked',
          payload: { crateId: event.crateId, padId: event.padId },
        };
      case 'recipe_built':
        return {
          tick: event.tick,
          type: 'recipe_built',
          payload: {
            teamId: this.sim.state.entities[event.padId]?.teamId ?? 0,
            padId: event.padId,
            pileShape: event.pileShape,
            toyId: event.toyId,
            isMega: event.isMega,
          },
        };
      case 'score_changed':
        return {
          tick: event.tick,
          type: 'score_changed',
          payload: { teamId: event.teamId, delta: 0, total: event.score, reason: event.reason },
        };
      default:
        return null;
    }
  }

  private handleMatchEnded(event: CoreMatchEvent & { type: 'match_ended' }) {
    if (this.ended) return;
    this.ended = true;
    this.stopLoops();

    const results: MatchResultsData = {
      winningTeamId: event.winnerTeamId,
      teamResults: event.results.teamResults.map((t) => ({
        teamId: t.teamId,
        score: t.score,
        kills: t.kills,
        deaths: t.deaths,
        eliminated: t.survivors === 0,
      })),
      durationMs: event.results.durationMs,
      reason: event.reason,
    };

    const msg: MatchEnded = {
      type: 'match_ended',
      reason: event.reason === 'elimination' ? 'victory' : event.reason,
      results,
    };
    this.broadcast('match_ended', msg);

    const lobby = findLobbyRoom(this.lobbyRoomId);
    if (lobby) {
      lobby.onMatchEnded(results);
    }

    // Dispose after a short delay so clients receive the final message.
    setTimeout(() => {
      this.disconnect().catch(() => undefined);
    }, 5000);
  }

  private convertToPermanentAi(playerId: PlayerId) {
    const slot = this.playerSlots.get(playerId);
    if (!slot) return;
    slot.permanentAi = true;
    slot.reconnectTimer = undefined;

    const lobby = findLobbyRoom(this.lobbyRoomId);
    if (lobby) {
      lobby.onMatchPlayerRemoved(playerId);
    }
  }

  private notifyLobbyPlayerStatus(playerId: PlayerId, status: 'connected' | 'disconnected') {
    const lobby = findLobbyRoom(this.lobbyRoomId);
    if (lobby) {
      lobby.onMatchPlayerStatusChanged(playerId, status);
    }
  }
}
