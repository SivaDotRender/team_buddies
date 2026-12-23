import { Room, Client } from 'colyseus';
import type {
  InputActions,
  LockedMatchConfig,
  MatchEvent,
  PlayerInput,
  Player,
  Team,
} from '@team-buddies/game-protocol';
import type { TeamId } from '@team-buddies/game-core';
import { MatchRoomState, TeamResultState, EntityState } from '../schema/MatchState.js';

export interface MatchRoomOptions {
  id?: string;
  lockedConfig: LockedMatchConfig;
  players: Player[];
  teams: Team[];
}

function makeId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

/**
 * Colyseus room that runs an authoritative match.
 *
 * This is a skeleton implementation for Milestone 3: it accepts framed
 * player inputs, advances a stub simulation tick, broadcasts snapshots at
 * 20 Hz and reliable events, and ends the match after a short duration.
 */
export class MatchRoom extends Room<MatchRoomState> {
  private lockedConfig!: LockedMatchConfig;
  private playerUnitMap = new Map<string, string>(); // playerId -> unitId
  private snapshotInterval!: ReturnType<typeof setInterval>;
  private tickInterval!: ReturnType<typeof setInterval>;

  onCreate(options: MatchRoomOptions) {
    this.autoDispose = false;
    this.roomId = options.id ?? makeId('match');
    this.lockedConfig = options.lockedConfig;
    // Reference kept for future simulation integration; currently unused.
    void this.lockedConfig;

    const state = new MatchRoomState();
    state.phase = 'running';

    for (const team of options.teams) {
      const teamState = new TeamResultState();
      teamState.id = team.id;
      teamState.score = 0;
      teamState.kills = 0;
      teamState.deaths = 0;
      teamState.eliminated = false;
      state.teams.set(String(team.id), teamState);
    }

    for (const player of options.players) {
      if (player.teamId === null) continue;
      const unitId = makeId('buddy');
      this.playerUnitMap.set(player.id, unitId);
      const entity = new EntityState();
      entity.id = unitId;
      entity.kind = 'buddy';
      entity.teamId = player.teamId;
      entity.posX = Math.random() * 10 - 5;
      entity.posY = 0;
      entity.posZ = Math.random() * 10 - 5;
      entity.velX = 0;
      entity.velY = 0;
      entity.velZ = 0;
      entity.health = 100;
      state.entities.push(entity);
    }

    this.setState(state);
    this.startLoops();

    this.onMessage('player_input', (client: Client, msg: PlayerInput) => {
      this.handleInput(client.sessionId, msg);
    });
  }

  onJoin(_client: Client, _options: unknown) {
    // Room is already running; clients are migrated in as they load.
  }

  onLeave(client: Client, _consented: boolean) {
    // Stub: in a full implementation the player's team becomes AI-driven
    // until reconnect or the reconnect window expires.
    const unitId = this.playerUnitMap.get(client.sessionId);
    if (!unitId) return;
    const entity = this.state.entities.find((e) => e.id === unitId);
    if (entity) {
      entity.health = 0;
    }
  }

  onDispose() {
    clearInterval(this.snapshotInterval);
    clearInterval(this.tickInterval);
  }

  private startLoops() {
    // 60 Hz simulation tick.
    this.tickInterval = setInterval(() => this.simulateTick(1000 / 60), 1000 / 60);

    // 20 Hz snapshot broadcast.
    this.snapshotInterval = setInterval(() => this.broadcastSnapshot(), 1000 / 20);

    // End the stub match after 5 seconds so tests can observe completion.
    setTimeout(() => this.endMatch('victory'), 5000);
  }

  private handleInput(playerId: string, msg: PlayerInput) {
    if (this.state.phase !== 'running') return;
    const unitId = this.playerUnitMap.get(playerId);
    if (unitId && msg.unitId !== unitId) {
      // Player is sending input for a unit they do not control.
      return;
    }

    const entity = this.state.entities.find((e) => e.id === msg.unitId);
    if (!entity) return;

    // Stub movement integration using the input actions.
    const speed = 0.15;
    entity.velX = msg.actions.moveX * speed;
    entity.velZ = msg.actions.moveZ * speed;
    entity.posX += entity.velX;
    entity.posZ += entity.velZ;

    if (msg.actions.fire) {
      this.emitEvent({
        tick: this.state.tick,
        type: 'weapon_fired',
        payload: { unitId: entity.id, teamId: entity.teamId },
      });
    }
  }

  private simulateTick(dtMs: number) {
    if (this.state.phase !== 'running') return;

    this.state.tick += 1;
    this.state.elapsedMs += dtMs;

    // Stub physics: apply velocity damping.
    for (const entity of this.state.entities) {
      entity.velX *= 0.9;
      entity.velZ *= 0.9;
    }
  }

  private broadcastSnapshot() {
    if (this.state.phase !== 'running') return;

    this.broadcast('match_snapshot', {
      type: 'match_snapshot',
      tick: this.state.tick,
      elapsedMs: this.state.elapsedMs,
      teams: Object.fromEntries(
        Array.from(this.state.teams.entries()).map(([k, v]) => [k, { ...v }])
      ),
      entities: this.state.entities.map((e) => ({ ...e })),
    });
  }

  private emitEvent(event: MatchEvent) {
    this.broadcast('match_event', { type: 'match_event', event });
  }

  private endMatch(reason: 'victory' | 'time_limit' | 'score_limit' | 'forfeit') {
    if (this.state.phase === 'completed') return;
    this.state.phase = 'completed';

    const teamResults = Array.from(this.state.teams.values()).map((team) => ({
      teamId: team.id as TeamId,
      score: team.score,
      kills: team.kills,
      deaths: team.deaths,
      eliminated: team.eliminated,
    }));

    this.broadcast('match_ended', {
      type: 'match_ended',
      reason,
      results: {
        winningTeamId: 0,
        teamResults,
        durationMs: this.state.elapsedMs,
        reason: reason === 'victory' ? 'Victory' : reason,
      },
    });
  }
}

export type { InputActions };
