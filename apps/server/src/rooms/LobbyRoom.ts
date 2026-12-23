import { Room, Client, matchMaker } from 'colyseus';
import { registerLobby, unregisterLobby } from '../sessionRegistry.js';
import type {
  AssignTeam,
  Chat,
  CloseSession,
  ConfigUpdated,
  CreateSession,
  JoinSession,
  LeaveSession,
  LifecycleState,
  MatchConfig,
  MatchRef,
  ReadyChanged,
  RematchRequest,
  ServerRegistry,
  SessionState,
  SetReady,
  StartMatch,
  Team,
  TeamAssigned,
  UpdateConfig,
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

export interface LobbyRoomOptions {
  visibility: 'public' | 'private';
  playerName: string;
  playerId: string;
  registry: ServerRegistry;
  id?: string;
  code?: string;
}

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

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
  cfg.computerTeams = 0;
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
 * This is a skeleton implementation for Milestones 1 and 3: it validates
 * permissions, drives the OPEN → CONFIGURING → READY → IN_PROGRESS → FINISHED
 * lifecycle, and stubs out the real simulation start.
 */
export class LobbyRoom extends Room<LobbyState> {
  private registry!: ServerRegistry;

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
    registerLobby(code, this.roomId);
    this.registerMessages();
  }

  private registerMessages() {
    this.onMessage('create_session', (client: Client, _msg: CreateSession) => {
      client.send('error', { type: 'error', code: 'already_in_session', message: 'Session already created' });
    });

    this.onMessage('join_session', (client: Client, _msg: JoinSession) => {
      client.send('error', { type: 'error', code: 'already_in_session', message: 'Already in this session' });
    });

    this.onMessage('leave_session', (client: Client, _msg: LeaveSession) => {
      this.removePlayer(client.sessionId);
    });

    this.onMessage('update_config', (client: Client, msg: UpdateConfig) => {
      if (!this.assertHost(client)) return;
      if (this.state.lifecycle === 'IN_PROGRESS') {
        return client.send('error', { type: 'error', code: 'match_in_progress', message: 'Cannot change config during a match' });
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
      const player = this.state.players.find((p) => p.id === client.sessionId);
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
      const player = this.state.players.find((p) => p.id === client.sessionId);
      if (!player) return;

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

    this.onMessage('start_match', async (client: Client, _msg: StartMatch) => {
      if (!this.assertHost(client)) return;
      const validation = canStartMatch(this.toSessionState(), this.registry);
      if (!validation.valid) {
        return client.send('error', { type: 'error', code: 'cannot_start', message: validation.errors.join('; ') });
      }

      // Milestone 3 stub: spawn a MatchRoom with the locked config and a
      // snapshot of the player roster. A full implementation migrates clients.
      const matchRef = new MatchRefState();
      matchRef.matchId = makeId('match');
      matchRef.status = 'loading';
      this.state.match = matchRef;
      this.transitionLifecycle('IN_PROGRESS');

      const lockedConfig = configToProtocol(this.state.config);
      await matchMaker.createRoom('match', {
        id: matchRef.matchId,
        lockedConfig,
        players: this.toSessionState().players,
        teams: this.toSessionState().teams,
      });

      this.broadcast('match_starting', {
        type: 'match_starting',
        matchId: this.state.match.matchId,
        lockedConfig,
      });

      // Simulate the "all clients loaded" confirmation after a short tick.
      setTimeout(() => {
        if (!this.state.match) return;
        this.state.match.status = 'running';
        this.broadcast('match_started', {
          type: 'match_started',
          matchId: this.state.match.matchId,
          startTick: 0,
        });
      }, 50);
    });

    this.onMessage('close_session', (client: Client, _msg: CloseSession) => {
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
      this.transitionLifecycle('CONFIGURING');
      // The action label differs only in UI; the server transition is the same.
      void msg.action;
    });

    this.onMessage('chat', (client: Client, msg: Chat) => {
      const player = this.state.players.find((p) => p.id === client.sessionId);
      if (!player) return;
      this.broadcast('chat', { type: 'chat', playerId: player.id, text: msg.text });
    });

    this.onMessage('player_input', (client: Client) => {
      client.send('error', { type: 'error', code: 'not_in_match', message: 'Inputs are only accepted in MatchRoom' });
    });
  }

  onJoin(client: Client, options: { playerName: string }) {
    if (this.state.lifecycle === 'IN_PROGRESS' || this.state.lifecycle === 'CLOSED') {
      throw new Error('Session is not accepting new players');
    }

    const isHost = this.state.players.length === 0;
    const nextTeamId = this.state.teams.length < 4 ? (this.state.teams.length as TeamId) : null;
    const player = new PlayerState();
    player.id = client.sessionId;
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
    this.clearReadiness();

    // First player starts in OPEN; subsequent players move to CONFIGURING.
    if (this.state.players.length > 1) {
      this.transitionLifecycle('CONFIGURING');
    }

    this.broadcast('player_joined', { type: 'player_joined', player });
  }

  onLeave(client: Client, _consented: boolean) {
    const player = this.state.players.find((p) => p.id === client.sessionId);
    if (!player) return;

    if (player.isHost) {
      this.migrateHost(client.sessionId);
    }
    this.removePlayer(client.sessionId);
  }

  onDispose() {
    unregisterLobby(this.state.code);
    this.transitionLifecycle('CLOSED');
  }

  private toSessionState() {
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
    if (client.sessionId !== this.state.hostPlayerId) {
      client.send('error', { type: 'error', code: 'not_host', message: 'Only the host can do that' });
      return false;
    }
    return true;
  }

  private migrateHost(departingHostId: string) {
    const nextHost = this.state.players.find((p) => p.id !== departingHostId && p.status === 'connected');
    if (!nextHost) return;

    const oldHost = this.state.players.find((p) => p.id === departingHostId);
    if (oldHost) oldHost.isHost = false;
    nextHost.isHost = true;
    this.state.hostPlayerId = nextHost.id;
    this.clearReadiness();

    this.broadcast('host_migrated', { type: 'host_migrated', newHostPlayerId: nextHost.id });
  }

  private removePlayer(playerId: string) {
    const idx = this.state.players.findIndex((p) => p.id === playerId);
    if (idx === -1) return;
    this.state.players.splice(idx, 1);

    this.state.teams.forEach((team) => {
      if (team.playerId === playerId) team.playerId = null as unknown as string;
    });

    this.clearReadiness();
    this.broadcast('player_left', { type: 'player_left', playerId });

    if (this.state.players.length === 0) {
      this.disconnect().catch(() => undefined);
    }
  }

  private clearReadiness() {
    this.state.readyPlayerIds.length = 0;
  }

  private evaluateReadyState() {
    const humans = this.state.players;
    const allReady = humans.length > 0 && humans.every((p) => this.state.readyPlayerIds.includes(p.id));
    if (allReady && this.state.lifecycle !== 'IN_PROGRESS') {
      this.transitionLifecycle('READY');
    } else if (!allReady && this.state.lifecycle === 'READY') {
      this.transitionLifecycle('CONFIGURING');
    }
  }

  private transitionLifecycle(next: LifecycleState) {
    if (this.state.lifecycle === next) return;
    this.state.lifecycle = next;
  }
}

function applyConfigPatch(cfg: MatchConfigState, patch: Partial<MatchConfig>) {
  if (patch.worldId !== undefined) cfg.worldId = patch.worldId;
  if (patch.mapId !== undefined) cfg.mapId = patch.mapId;
  if (patch.battleType !== undefined) cfg.battleType = patch.battleType;
  if (patch.recipeSetId !== undefined) cfg.recipeSetId = patch.recipeSetId;
  if (patch.padSize !== undefined) cfg.padSize = patch.padSize;
  if (patch.matchLimit !== undefined) {
    cfg.matchLimit.kind = patch.matchLimit.kind;
    cfg.matchLimit.value = patch.matchLimit.value;
  }
  if (patch.computerTeams !== undefined) cfg.computerTeams = patch.computerTeams;
  if (patch.computerDifficulty !== undefined) cfg.computerDifficulty = patch.computerDifficulty;
  if (patch.radarVisible !== undefined) cfg.radarVisible = patch.radarVisible;
  if (patch.statsVisible !== undefined) cfg.statsVisible = patch.statsVisible;
}

export { validateMatchConfig };
