import { Room, Client, matchMaker } from 'colyseus';
import type {
  AssignTeam,
  Chat,
  ConfigUpdated,
  LifecycleState,
  MatchConfig,
  MatchRef,
  ReadyChanged,
  RematchRequest,
  ServerRegistry,
  SessionSnapshot,
  SessionState,
  SetReady,
  Team,
  TeamAssigned,
  UpdateConfig,
  MatchResultsData,
} from '@team-buddies/game-protocol';
import { canStartMatch, validateMatchConfig } from '@team-buddies/game-protocol';
import type { TeamId } from '@team-buddies/game-core';
import {
  LobbyState,
  MatchConfigState,
  MatchLimitState,
  MatchRefState,
  PlayerState,
  TeamState,
} from '../schema/LobbyState.js';
import { registerLobby, unregisterLobby } from '../sessionRegistry.js';

export interface LobbyRoomOptions {
  visibility: 'public' | 'private';
  playerName: string;
  playerId: string;
  registry: ServerRegistry;
  id?: string;
  code?: string;
}

interface ReconnectRecord {
  playerId: string;
  token: string;
  timer: ReturnType<typeof setTimeout>;
}

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const RECONNECT_WINDOW_MS = 120_000;

function makeCode(): string {
  let code = '';
  for (let i = 0; i < 5; i++) {
    code += CODE_CHARS.charAt(Math.floor(Math.random() * CODE_CHARS.length));
  }
  return code;
}

function makeId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

function makeToken(): string {
  return `rt_${Math.random().toString(36).slice(2)}_${Date.now().toString(36)}`;
}

function defaultConfig(): MatchConfigState {
  const cfg = new MatchConfigState();
  cfg.worldId = 'park';
  cfg.mapId = 'battle-hill';
  cfg.battleType = 'deathmatch';
  cfg.recipeSetId = 'park-area';
  cfg.padSize = 2;
  cfg.matchLimit = new MatchLimitState();
  cfg.matchLimit.kind = 'time';
  cfg.matchLimit.value = 300;
  cfg.computerTeams = 1;
  cfg.computerDifficulty = 'normal';
  cfg.radarVisible = true;
  cfg.statsVisible = true;
  return cfg;
}

function configToProtocol(cfg: MatchConfigState): MatchConfig {
  return {
    worldId: cfg.worldId,
    mapId: cfg.mapId,
    battleType: cfg.battleType as MatchConfig['battleType'],
    recipeSetId: cfg.recipeSetId,
    padSize: cfg.padSize as MatchConfig['padSize'],
    matchLimit: { kind: cfg.matchLimit.kind as MatchConfig['matchLimit']['kind'], value: cfg.matchLimit.value },
    computerTeams: cfg.computerTeams,
    computerDifficulty: cfg.computerDifficulty as MatchConfig['computerDifficulty'],
    radarVisible: cfg.radarVisible,
    statsVisible: cfg.statsVisible,
  };
}

/**
 * Colyseus room that owns a single session's lobby lifecycle.
 *
 * Implements the OPEN → CONFIGURING → READY → IN_PROGRESS → FINISHED
 * lifecycle, host-only actions, ready-state invalidation, host migration,
 * reconnect tokens, and match spawning.
 */
export class LobbyRoom extends Room<LobbyState> {
  private registry!: ServerRegistry;
  private clientPlayerMap = new Map<string, string>(); // sessionId -> playerId
  private reconnectRecords = new Map<string, ReconnectRecord>(); // playerId -> record

  async onCreate(options: LobbyRoomOptions) {
    this.registry = options.registry;
    this.roomId = options.id ?? makeId('session');
    const code = options.code ?? makeCode();

    const state = new LobbyState();
    state.id = this.roomId;
    state.code = code;
    state.visibility = options.visibility;
    state.lifecycle = 'OPEN';
    state.hostPlayerId = options.playerId;
    state.config = defaultConfig();
    state.match = null as unknown as MatchRefState;

    this.setState(state);
    await this.setMetadata({ visibility: options.visibility, code });
    registerLobby(code, this.roomId, this);
    this.registerMessages();
  }

  private registerMessages() {
    this.onMessage('create_session', (client: Client) => {
      client.send('error', { type: 'error', code: 'already_in_session', message: 'Session already created' });
    });

    this.onMessage('join_session', (client: Client) => {
      client.send('error', { type: 'error', code: 'already_in_session', message: 'Already in this session' });
    });

    this.onMessage('leave_session', (client: Client) => {
      const playerId = this.clientPlayerMap.get(client.sessionId);
      if (playerId) {
        this.removePlayer(playerId, true);
      }
    });

    this.onMessage('update_config', (client: Client, msg: UpdateConfig) => {
      if (!this.assertHost(client)) return;
      if (this.state.lifecycle === 'IN_PROGRESS') {
        return client.send('error', {
          type: 'error',
          code: 'match_in_progress',
          message: 'Cannot change config during a match',
        });
      }

      const nextConfig = configToProtocol(this.state.config);
      Object.assign(nextConfig, msg.patch);
      const validation = validateMatchConfig(nextConfig, this.registry);
      if (!validation.valid) {
        return client.send('error', {
          type: 'error',
          code: 'invalid_config',
          message: validation.errors.join('; '),
        });
      }

      applyConfigPatch(this.state.config, msg.patch);
      this.clearReadiness();
      this.transitionLifecycle('CONFIGURING');

      const broadcast: ConfigUpdated = {
        type: 'config_updated',
        patch: msg.patch,
        invalidatedReady: true,
      };
      this.broadcast('config_updated', broadcast);
    });

    this.onMessage('assign_team', (client: Client, msg: AssignTeam) => {
      if (this.state.lifecycle === 'IN_PROGRESS') {
        return client.send('error', { type: 'error', code: 'match_in_progress', message: 'Cannot change teams during a match' });
      }
      const playerId = this.clientPlayerMap.get(client.sessionId);
      const player = playerId ? this.state.players.find((p) => p.id === playerId) : undefined;
      if (!player) return;

      player.teamId = msg.teamId as number;
      this.state.teams.forEach((team) => {
        if (team.id === msg.teamId) team.playerId = player.id;
        else if (team.playerId === player.id) team.playerId = null as unknown as string;
      });
      this.clearReadiness();

      const broadcast: TeamAssigned = {
        type: 'team_assigned',
        playerId: player.id,
        teamId: msg.teamId,
      };
      this.broadcast('team_assigned', broadcast);
    });

    this.onMessage('set_ready', (client: Client, msg: SetReady) => {
      const playerId = this.clientPlayerMap.get(client.sessionId);
      const player = playerId ? this.state.players.find((p) => p.id === playerId) : undefined;
      if (!player || player.status !== 'connected') return;

      const idx = this.state.readyPlayerIds.indexOf(player.id);
      if (msg.ready && idx === -1) {
        this.state.readyPlayerIds.push(player.id);
      } else if (!msg.ready && idx !== -1) {
        this.state.readyPlayerIds.splice(idx, 1);
      }

      const broadcast: ReadyChanged = {
        type: 'ready_changed',
        playerId: player.id,
        ready: msg.ready,
      };
      this.broadcast('ready_changed', broadcast);

      this.evaluateReadyState();
    });

    this.onMessage('start_match', async (client: Client) => {
      if (!this.assertHost(client)) return;
      const validation = canStartMatch(this.toSessionState(), this.registry);
      if (!validation.valid) {
        return client.send('error', { type: 'error', code: 'cannot_start', message: validation.errors.join('; ') });
      }

      const lockedConfig = configToProtocol(this.state.config);
      const matchRef = new MatchRefState();
      matchRef.matchId = makeId('match');
      matchRef.status = 'loading';
      this.state.match = matchRef;
      this.transitionLifecycle('IN_PROGRESS');
      this.clearReadiness();

      // Create the authoritative match room. Include all roster players so
      // disconnected slots are reserved for reconnect.
      await matchMaker.createRoom('match', {
        id: matchRef.matchId,
        lobbyRoomId: this.roomId,
        lockedConfig,
        players: this.toSessionState().players,
        teams: this.toSessionState().teams,
        seed: Date.now(),
      });

      this.broadcast('match_starting', {
        type: 'match_starting',
        matchId: this.state.match.matchId,
        lockedConfig,
      });

      // Once the match room reports running, notify clients.
      setTimeout(() => {
        if (!this.state.match || this.state.match.status !== 'loading') return;
        this.state.match.status = 'running';
        this.broadcast('match_started', {
          type: 'match_started',
          matchId: this.state.match.matchId,
          startTick: 0,
        });
      }, 100);
    });

    this.onMessage('close_session', (client: Client) => {
      if (!this.assertHost(client)) return;
      this.transitionLifecycle('CLOSED');
      this.disconnect().catch(() => undefined);
    });

    this.onMessage('rematch_request', (client: Client, msg: RematchRequest) => {
      if (!this.assertHost(client)) return;
      if (this.state.lifecycle !== 'FINISHED') {
        return client.send('error', { type: 'error', code: 'not_finished', message: 'Match is not finished' });
      }
      this.state.match = null as unknown as MatchRefState;
      this.clearReadiness();

      // Players who disconnected mid-match and never reconnected are removed
      // so they do not block the next start.
      const disconnected = this.state.players.filter((p) => p.status === 'disconnected');
      for (const player of disconnected) {
        this.removePlayer(player.id, true);
      }

      this.transitionLifecycle('CONFIGURING');

      // Broadcast the chosen action so the UI can label it.
      this.broadcast('rematch_requested', {
        type: 'rematch_requested',
        action: msg.action,
      });
    });

    this.onMessage('chat', (client: Client, msg: Chat) => {
      const playerId = this.clientPlayerMap.get(client.sessionId);
      const player = playerId ? this.state.players.find((p) => p.id === playerId) : undefined;
      if (!player) return;
      this.broadcast('chat', { type: 'chat', playerId: player.id, text: msg.text });
    });

    this.onMessage('player_input', (client: Client) => {
      client.send('error', { type: 'error', code: 'not_in_match', message: 'Inputs are only accepted in MatchRoom' });
    });
  }

  onJoin(client: Client, options: { playerName: string; reconnectToken?: string }) {
    if (this.state.lifecycle === 'CLOSED') {
      throw new Error('Session is closed');
    }

    // Attempt reconnect first.
    if (options.reconnectToken) {
      const record = Array.from(this.reconnectRecords.values()).find((r) => r.token === options.reconnectToken);
      if (record) {
        const player = this.state.players.find((p) => p.id === record.playerId);
        if (player) {
          clearTimeout(record.timer);
          this.reconnectRecords.delete(record.playerId);
          player.status = 'connected';
          this.clientPlayerMap.set(client.sessionId, player.id);
          this.broadcast('player_reconnected', { type: 'player_reconnected', playerId: player.id });
          setTimeout(() => {
            client.send('reconnect_token', { type: 'reconnect_token', playerId: player.id, token: record.token });
          }, 50);
          this.evaluateReadyState();
          return;
        }
      }
    }

    if (this.state.lifecycle === 'IN_PROGRESS') {
      throw new Error('Session is in progress; reconnects only');
    }

    const isHost = this.state.players.length === 0;
    const nextTeamId = this.state.teams.length < 4 ? (this.state.teams.length as TeamId) : null;
    const playerId = client.sessionId;
    const player = new PlayerState();
    player.id = playerId;
    player.name = options.playerName;
    player.isHost = isHost;
    player.teamId = nextTeamId as number;
    player.status = 'connected';
    player.latencyMs = 0;

    if (isHost) {
      this.state.hostPlayerId = player.id;
    }

    if (nextTeamId !== null) {
      const team = new TeamState();
      team.id = nextTeamId;
      team.name = `Team ${nextTeamId + 1}`;
      team.color = (['red', 'blue', 'green', 'yellow'] as const)[nextTeamId];
      team.playerId = player.id;
      team.isComputer = false;
      team.aiDifficulty = null as unknown as string;
      this.state.teams.push(team);
    }

    this.state.players.push(player);
    this.clientPlayerMap.set(client.sessionId, playerId);
    this.clearReadiness();

    // First player starts in OPEN; subsequent players move to CONFIGURING.
    if (this.state.players.length > 1) {
      this.transitionLifecycle('CONFIGURING');
    }

    // Issue a reconnect token.
    const token = makeToken();
    const timer = setTimeout(() => this.removePlayer(playerId, false), RECONNECT_WINDOW_MS);
    this.reconnectRecords.set(playerId, { playerId, token, timer });
    setTimeout(() => {
      client.send('reconnect_token', { type: 'reconnect_token', playerId, token });
    }, 50);

    this.broadcast('player_joined', { type: 'player_joined', player });
  }

  onLeave(client: Client, _consented: boolean) {
    const playerId = this.clientPlayerMap.get(client.sessionId);
    this.clientPlayerMap.delete(client.sessionId);
    if (!playerId) return;

    const player = this.state.players.find((p) => p.id === playerId);
    if (!player) return;

    if (player.status === 'disconnected') return; // already handled
    player.status = 'disconnected';
    this.clearReadiness();

    if (player.isHost) {
      this.migrateHost(playerId);
    }

    // Start reconnect window if not already tracked.
    if (!this.reconnectRecords.has(playerId)) {
      const token = makeToken();
      const timer = setTimeout(() => this.removePlayer(playerId, false), RECONNECT_WINDOW_MS);
      this.reconnectRecords.set(playerId, { playerId, token, timer });
      // Re-broadcast the token so the client has a chance to reconnect.
      setTimeout(() => {
        client.send('reconnect_token', { type: 'reconnect_token', playerId, token });
      }, 50);
    }

    this.broadcast('player_disconnected', { type: 'player_disconnected', playerId });
  }

  onDispose() {
    unregisterLobby(this.state.code, this.roomId);
    for (const record of this.reconnectRecords.values()) {
      clearTimeout(record.timer);
    }
    this.reconnectRecords.clear();
    this.transitionLifecycle('CLOSED');
  }

  /** Called by MatchRoom when the match ends. */
  onMatchEnded(results: MatchResultsData) {
    if (!this.state.match) return;
    this.state.match.status = 'completed';
    this.transitionLifecycle('FINISHED');
    this.broadcast('match_results', { type: 'match_results', results });

    // If the host left during the match, promote the next connected human.
    const host = this.state.players.find((p) => p.id === this.state.hostPlayerId);
    if (!host || host.status !== 'connected') {
      this.migrateHost(this.state.hostPlayerId);
    }
  }

  /** Called by MatchRoom when a disconnected player did not reconnect. */
  onMatchPlayerRemoved(playerId: string) {
    const player = this.state.players.find((p) => p.id === playerId);
    if (!player) return;
    player.status = 'disconnected';
    this.clearReadiness();
  }

  /** Called by MatchRoom when a player's connection status changes mid-match. */
  onMatchPlayerStatusChanged(playerId: string, status: 'connected' | 'disconnected') {
    const player = this.state.players.find((p) => p.id === playerId);
    if (!player) return;
    player.status = status;
    // Do NOT delete the lobby reconnect record while the player is in the match.
    // The record must remain valid so a mid-match disconnect can be recovered
    // with the original token. Deletion happens on successful lobby reconnect,
    // consented leave, and room dispose.
  }

  private toSessionState(): SessionState {
    return {
      id: this.state.id,
      code: this.state.code,
      visibility: this.state.visibility as SessionState['visibility'],
      lifecycle: this.state.lifecycle as SessionState['lifecycle'],
      hostPlayerId: this.state.hostPlayerId,
      players: this.state.players.map((p) => ({
        id: p.id,
        name: p.name,
        isHost: p.isHost,
        teamId: p.teamId as TeamId | null,
        status: p.status as SessionState['players'][number]['status'],
        latencyMs: p.latencyMs,
      })),
      teams: this.state.teams.map((t) => ({
        id: t.id as TeamId,
        name: t.name,
        color: t.color as Team['color'],
        playerId: t.playerId,
        isComputer: t.isComputer,
        aiDifficulty: t.aiDifficulty as Team['aiDifficulty'],
      })),
      config: configToProtocol(this.state.config),
      readyPlayerIds: [...this.state.readyPlayerIds],
      match: this.state.match
        ? { matchId: this.state.match.matchId, status: this.state.match.status as MatchRef['status'] }
        : null,
    };
  }

  private assertHost(client: Client): boolean {
    const playerId = this.clientPlayerMap.get(client.sessionId);
    if (playerId !== this.state.hostPlayerId) {
      client.send('error', { type: 'error', code: 'not_host', message: 'Only the host can do that' });
      return false;
    }
    return true;
  }

  private migrateHost(departingHostId: string) {
    const nextHost = this.state.players.find(
      (p) => p.id !== departingHostId && p.status === 'connected'
    );
    if (!nextHost) return;

    const oldHost = this.state.players.find((p) => p.id === departingHostId);
    if (oldHost) oldHost.isHost = false;
    nextHost.isHost = true;
    this.state.hostPlayerId = nextHost.id;
    this.clearReadiness();

    this.broadcast('host_migrated', { type: 'host_migrated', newHostPlayerId: nextHost.id });
  }

  private removePlayer(playerId: string, consented: boolean) {
    const idx = this.state.players.findIndex((p) => p.id === playerId);
    if (idx === -1) return;

    const wasHost = this.state.players[idx].isHost;
    this.state.players.splice(idx, 1);

    const team = this.state.teams.find((t) => t.playerId === playerId);
    if (team) {
      team.playerId = null as unknown as string;
    }

    if (wasHost) {
      this.migrateHost(playerId);
    }

    this.clearReadiness();
    this.broadcast('player_left', { type: 'player_left', playerId });

    if (consented) {
      const record = this.reconnectRecords.get(playerId);
      if (record) {
        clearTimeout(record.timer);
        this.reconnectRecords.delete(playerId);
      }
    }

    if (this.state.players.length === 0) {
      this.transitionLifecycle('CLOSED');
      this.disconnect().catch(() => undefined);
    }
  }

  private clearReadiness() {
    if (this.state.readyPlayerIds.length > 0) {
      this.state.readyPlayerIds.length = 0;
      this.broadcast('ready_cleared', { type: 'ready_cleared' });
    }
  }

  private evaluateReadyState() {
    const humans = this.state.players.filter((p) => p.status === 'connected');
    const allReady = humans.length > 0 && humans.every((p) => this.state.readyPlayerIds.includes(p.id));
    if (allReady && this.state.lifecycle !== 'IN_PROGRESS' && this.state.lifecycle !== 'FINISHED') {
      this.transitionLifecycle('READY');
    } else if (!allReady && this.state.lifecycle === 'READY') {
      this.transitionLifecycle('CONFIGURING');
    }
  }

  private transitionLifecycle(next: LifecycleState) {
    if (this.state.lifecycle === next) return;
    this.state.lifecycle = next;
    // Keep all clients synchronised on lifecycle transitions.
    const snapshot: SessionSnapshot = {
      type: 'session_snapshot',
      session: this.toSessionState(),
    };
    this.broadcast('session_snapshot', snapshot);
  }
}

function applyConfigPatch(state: MatchConfigState, patch: Partial<MatchConfig>): void {
  if (patch.worldId !== undefined) state.worldId = patch.worldId;
  if (patch.mapId !== undefined) state.mapId = patch.mapId;
  if (patch.battleType !== undefined) state.battleType = patch.battleType;
  if (patch.recipeSetId !== undefined) state.recipeSetId = patch.recipeSetId;
  if (patch.padSize !== undefined) state.padSize = patch.padSize;
  if (patch.computerTeams !== undefined) state.computerTeams = patch.computerTeams;
  if (patch.computerDifficulty !== undefined) state.computerDifficulty = patch.computerDifficulty;
  if (patch.radarVisible !== undefined) state.radarVisible = patch.radarVisible;
  if (patch.statsVisible !== undefined) state.statsVisible = patch.statsVisible;
  if (patch.matchLimit) {
    state.matchLimit.kind = patch.matchLimit.kind;
    state.matchLimit.value = patch.matchLimit.value;
  }
}
