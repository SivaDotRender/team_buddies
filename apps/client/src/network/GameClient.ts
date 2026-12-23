import { Client, Room } from 'colyseus.js';
import type {
  C2SAction,
  ClientToServer,
  ServerToClient,
  SessionState,
  PlayerInput,
  MatchConfig,
  MatchSnapshot,
  MatchEventMsg,
  MatchEnded,
  MatchServerToClient,
} from '@team-buddies/game-protocol';

type MessagePayload<T extends C2SAction> = Omit<
  Extract<ClientToServer, { type: T }>,
  'seq' | 'type'
>;

const RECONNECT_STORAGE_KEY = 'tb:reconnect';

interface ReconnectInfo {
  code: string;
  roomId: string;
  token: string;
  playerName?: string;
}

function readReconnectInfo(code: string): ReconnectInfo | null {
  try {
    const raw = sessionStorage.getItem(RECONNECT_STORAGE_KEY);
    if (!raw) return null;
    const info = JSON.parse(raw) as ReconnectInfo;
    return info.code === code ? info : null;
  } catch {
    return null;
  }
}

function writeReconnectInfo(info: ReconnectInfo): void {
  try {
    sessionStorage.setItem(RECONNECT_STORAGE_KEY, JSON.stringify(info));
  } catch {
    // Ignore storage errors (e.g. private mode).
  }
}

function clearReconnectInfo(): void {
  try {
    sessionStorage.removeItem(RECONNECT_STORAGE_KEY);
  } catch {
    // Ignore.
  }
}

export type GameClientEventMap = {
  session: CustomEvent<SessionState>;
  matchStarting: CustomEvent<{ matchId: string; lockedConfig: unknown }>;
  matchStarted: CustomEvent<{ matchId: string; startTick: number }>;
  matchSnapshot: CustomEvent<MatchSnapshot>;
  matchEvent: CustomEvent<MatchEventMsg['event']>;
  matchEnded: CustomEvent<MatchEnded>;
  error: CustomEvent<{ code: string; message: string }>;
  disconnected: CustomEvent<{ code: number; reason?: string }>;
};

/**
 * Thin wrapper around the Colyseus client that speaks the
 * `@team-buddies/game-protocol` message shapes.
 *
 * Session creation and joining use the server's HTTP matchmaking endpoints so
 * the server can assign invite codes, validate parameters, and reserve seats.
 * Once in the lobby room, all further communication uses Colyseus messages.
 *
 * When the match starts, the client joins the separate `MatchRoom` while
 * remaining in the `LobbyRoom` for lifecycle events and rematch handling.
 */
export class GameClient extends EventTarget {
  readonly endpoint: string;

  private client: Client | null = null;
  private room: Room | null = null;
  private matchRoom: Room | null = null;
  private _session: SessionState | null = null;
  private _playerId: string | null = null;
  private _seq = 0;
  private _lastJoinCode: string | null = null;
  private _lastCreatedId: string | null = null;
  private _reconnectToken: string | null = null;

  constructor(endpoint?: string) {
    super();
    this.endpoint =
      endpoint ??
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (import.meta as any).env?.VITE_SERVER_URL ??
      'ws://localhost:2567';
  }

  get connected(): boolean {
    return this.room !== null;
  }

  get matchConnected(): boolean {
    return this.matchRoom !== null;
  }

  get session(): SessionState | null {
    return this._session;
  }

  get playerId(): string | null {
    return this._playerId;
  }

  get lastJoinCode(): string | null {
    return this._lastJoinCode;
  }

  get lastCreatedId(): string | null {
    return this._lastCreatedId;
  }

  get reconnectToken(): string | null {
    return this._reconnectToken;
  }

  private get httpUrl(): string {
    return this.endpoint.replace(/^ws:/, 'http:').replace(/^wss:/, 'https:');
  }

  private http(path: string): string {
    return `${this.httpUrl}${path}`;
  }

  /**
   * Create the underlying Colyseus Client.  Rooms are joined via
   * `createSession()` / `joinSession()`.
   */
  connect(): void {
    if (this.client) return;
    this.client = new Client(this.endpoint);
  }

  /**
   * Create a new lobby session via the HTTP endpoint and join the Colyseus
   * room reserved for it.
   */
  async createSession(
    playerName: string,
    visibility: 'public' | 'private' = 'private'
  ): Promise<void> {
    this.connect();

    const res = await fetch(this.http('/sessions'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ playerName, visibility }),
    });

    if (!res.ok) {
      throw new Error(`Failed to create session: ${res.status} ${res.statusText}`);
    }

    const { sessionId, code } = (await res.json()) as {
      sessionId: string;
      code: string;
    };
    this._lastJoinCode = code;
    this._lastCreatedId = sessionId;

    const room = await this.client!.joinById<unknown>(sessionId, {
      playerName,
    });
    this.attachRoom(room);
  }

  /**
   * Join an existing lobby session by its invite code.
   *
   * If a reconnect token for this code has been persisted (for example after a
   * page reload during a match), it is used to rejoin the Colyseus room
   * directly, bypassing the HTTP reservation endpoint which rejects joins to
   * in-progress sessions.
   */
  async joinSession(
    code: string,
    playerName: string,
    reconnectToken?: string
  ): Promise<void> {
    this.connect();

    const normalized = code.trim().toUpperCase();
    this._lastJoinCode = normalized;

    const stored = reconnectToken
      ? { token: reconnectToken, roomId: '' }
      : readReconnectInfo(normalized);
    const token = reconnectToken ?? stored?.token;

    // Reconnect path: we already know the room id and have a valid reconnect
    // token, so join the Colyseus room directly.
    if (stored?.roomId && token) {
      const room = await this.client!.joinById<unknown>(stored.roomId, {
        playerName,
        reconnectToken: token,
      });
      this.attachRoom(room);
      return;
    }

    const res = await fetch(this.http(`/sessions/${normalized}/join`), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ playerName, reconnectToken: token }),
    });

    if (!res.ok) {
      throw new Error(`Failed to join session: ${res.status} ${res.statusText}`);
    }

    const { roomId } = (await res.json()) as { roomId: string };

    const room = await this.client!.joinById<unknown>(roomId, {
      playerName,
      reconnectToken: token,
    });
    this.attachRoom(room);
  }

  /**
   * List publicly discoverable sessions from the HTTP endpoint.
   */
  async listPublicSessions(): Promise<
    Array<{ id: string; code: string | undefined; players: number; maxPlayers: number }>
  > {
    const res = await fetch(this.http('/sessions/public'));
    if (!res.ok) {
      throw new Error(`Failed to list public sessions: ${res.status} ${res.statusText}`);
    }
    const body = (await res.json()) as {
      sessions: Array<{ id: string; code?: string; players: number; maxPlayers: number }>;
    };
    return body.sessions.map((s) => ({
      id: s.id,
      code: s.code,
      players: s.players,
      maxPlayers: s.maxPlayers,
    }));
  }

  /**
   * Join the authoritative MatchRoom for the active match.
   *
   * If already connected to the same match room this is a no-op, which avoids
   * duplicate connections when the match screen is mounted after the lobby has
   * already initiated the join (for example during a reconnect).
   */
  async joinMatchRoom(matchId: string, reconnectToken?: string): Promise<void> {
    this.connect();
    if (!this.client) return;
    if (this.matchRoom && this.matchRoom.roomId === matchId) return;

    const room = await this.client.joinById<unknown>(matchId, {
      playerId: this._playerId,
      reconnectToken,
    });
    this.attachMatchRoom(room);
  }

  /**
   * Leave the current session gracefully.
   */
  async leave(consented = true): Promise<void> {
    if (!this.room) return;
    this.send('leave_session', {});
    await this.room.leave(consented);
    this.detachRoom();
    clearReconnectInfo();
  }

  /**
   * Leave the match room (for example on rematch teardown).
   */
  async leaveMatchRoom(consented = true): Promise<void> {
    if (!this.matchRoom) return;
    await this.matchRoom.leave(consented);
    this.detachMatchRoom();
  }

  /**
   * Send a protocol message to the server.
   */
  send<T extends C2SAction>(type: T, payload: MessagePayload<T>): void {
    if (!this.room) return;
    const full: ClientToServer = { type, seq: this.nextSeq(), ...payload } as ClientToServer;
    this.room.send(type, full);
  }

  /**
   * Send a player input to the MatchRoom.  Inputs sent while not in a match
   * are silently dropped.
   */
  sendInput(input: Omit<PlayerInput, 'seq' | 'type'>): void {
    if (!this.matchRoom) return;
    const full: ClientToServer = {
      type: 'player_input',
      seq: this.nextSeq(),
      frame: input.frame,
      unitId: input.unitId,
      actions: input.actions,
    } as ClientToServer;
    this.matchRoom.send('player_input', full);
  }

  updateConfig(patch: Partial<MatchConfig>): void {
    this.send('update_config', { patch });
  }

  assignTeam(teamId: number): void {
    this.send('assign_team', { teamId: teamId as 0 | 1 | 2 | 3 });
  }

  setReady(ready: boolean): void {
    this.send('set_ready', { ready });
  }

  startMatch(): void {
    this.send('start_match', {});
  }

  closeSession(): void {
    this.send('close_session', {});
  }

  requestRematch(action: 'rematch' | 'return_to_lobby'): void {
    this.send('rematch_request', { action });
  }

  sendChat(text: string): void {
    type ChatText = MessagePayload<'chat'>['text'];
    this.send('chat', { text: text as ChatText });
  }

  private nextSeq(): number {
    return ++this._seq;
  }

  private attachRoom(room: Room<unknown>): void {
    this.detachRoom();
    this.room = room;
    this._playerId = room.sessionId ?? null;

    room.onStateChange.once(() => {
      this._session = schemaStateToSessionState(this.room!.state);
      this.dispatchEvent(new CustomEvent('session', { detail: this._session }));
    });

    this.room.onMessage('*', (_type, raw) => {
      this.handleServerMessage(raw as ServerToClient);
    });

    this.room.onError((code, message) => {
      this.dispatchEvent(
        new CustomEvent('error', {
          detail: { code: String(code), message: message ?? 'Room error' },
        })
      );
    });

    this.room.onLeave((code, reason) => {
      this.dispatchEvent(
        new CustomEvent('disconnected', {
          detail: { code, reason },
        })
      );
      this.detachRoom();
    });
  }

  private detachRoom(): void {
    this.room = null;
    this._session = null;
    this._playerId = null;
    this._reconnectToken = null;
  }

  private attachMatchRoom(room: Room<unknown>): void {
    this.detachMatchRoom();
    this.matchRoom = room;

    this.matchRoom.onMessage('*', (_type, raw) => {
      this.handleMatchMessage(raw as MatchServerToClient);
    });

    this.matchRoom.onError((code, message) => {
      this.dispatchEvent(
        new CustomEvent('error', {
          detail: { code: String(code), message: message ?? 'MatchRoom error' },
        })
      );
    });

    this.matchRoom.onLeave((code, reason) => {
      // Only the lobby connection represents a real session disconnect.
      // Match-room teardown is handled by returning to the lobby lifecycle.
      void code;
      void reason;
      this.detachMatchRoom();
    });
  }

  private detachMatchRoom(): void {
    this.matchRoom = null;
  }

  private handleServerMessage(message: ServerToClient): void {
    if (!message || typeof message !== 'object' || !('type' in message)) {
      return;
    }

    // Reconnect token is issued by both the lobby and the match room.  Keep
    // the latest one so reconnect flows can hand it back to the server, and
    // persist it against the session code so a page reload can recover it.
    if ((message as unknown as { type: string }).type === 'reconnect_token') {
      const rt = message as unknown as { playerId?: string; token?: string };
      if (rt.token) {
        this._reconnectToken = rt.token;
        if (this._session && this.room) {
          writeReconnectInfo({
            code: this._session.code,
            roomId: this.room.roomId,
            token: rt.token,
          });
        }
      }
      return;
    }

    switch (message.type) {
      case 'session_snapshot':
        this._session = message.session;
        this.dispatchEvent(
          new CustomEvent('session', { detail: message.session })
        );
        break;
      case 'config_updated':
        if (this._session) {
          this._session = {
            ...this._session,
            config: { ...this._session.config, ...message.patch },
          };
          if (message.invalidatedReady) {
            this._session.readyPlayerIds = [];
          }
          this.dispatchEvent(
            new CustomEvent('session', { detail: this._session })
          );
        }
        break;
      case 'player_joined': {
        const session = this._session;
        if (!session) break;
        if (!session.players.some((p) => p.id === message.player.id)) {
          session.players = [...session.players, message.player];
        }
        this.dispatchEvent(new CustomEvent('session', { detail: session }));
        break;
      }
      case 'player_left': {
        const session = this._session;
        if (!session) break;
        session.players = session.players.filter(
          (p) => p.id !== message.playerId
        );
        this.dispatchEvent(new CustomEvent('session', { detail: session }));
        break;
      }
      case 'team_assigned': {
        const session = this._session;
        if (!session) break;
        session.players = session.players.map((p) =>
          p.id === message.playerId ? { ...p, teamId: message.teamId } : p
        );
        this.dispatchEvent(new CustomEvent('session', { detail: session }));
        break;
      }
      case 'ready_changed': {
        const session = this._session;
        if (!session) break;
        const ready = new Set(session.readyPlayerIds);
        if (message.ready) {
          ready.add(message.playerId);
        } else {
          ready.delete(message.playerId);
        }
        session.readyPlayerIds = Array.from(ready);
        this.dispatchEvent(new CustomEvent('session', { detail: session }));
        break;
      }
      case 'host_migrated': {
        const session = this._session;
        if (!session) break;
        session.hostPlayerId = message.newHostPlayerId;
        session.players = session.players.map((p) => ({
          ...p,
          isHost: p.id === message.newHostPlayerId,
        }));
        session.readyPlayerIds = [];
        this.dispatchEvent(new CustomEvent('session', { detail: session }));
        break;
      }
      case 'match_starting':
        this.dispatchEvent(
          new CustomEvent('matchStarting', {
            detail: {
              matchId: message.matchId,
              lockedConfig: message.lockedConfig,
            },
          })
        );
        break;
      case 'match_started':
        this.dispatchEvent(
          new CustomEvent('matchStarted', {
            detail: {
              matchId: message.matchId,
              startTick: message.startTick,
            },
          })
        );
        break;
      case 'error':
        this.dispatchEvent(
          new CustomEvent('error', {
            detail: { code: message.code, message: message.message },
          })
        );
        break;
      default:
        // Unknown or match-room messages routed through the match room handler.
        break;
    }
  }

  private handleMatchMessage(message: MatchServerToClient): void {
    if (!message || typeof message !== 'object' || !('type' in message)) {
      return;
    }

    // The match room issues its own reconnect token on join; keep it so a
    // later match-room reconnect can use it.
    if ((message as unknown as { type: string }).type === 'reconnect_token') {
      const rt = message as unknown as { playerId?: string; token?: string };
      if (rt.token) {
        this._reconnectToken = rt.token;
      }
      return;
    }

    switch (message.type) {
      case 'match_snapshot':
        this.dispatchEvent(
          new CustomEvent('matchSnapshot', { detail: message })
        );
        break;
      case 'match_event':
        this.dispatchEvent(
          new CustomEvent('matchEvent', { detail: message.event })
        );
        break;
      case 'match_ended':
        this.dispatchEvent(new CustomEvent('matchEnded', { detail: message }));
        break;
      default:
        break;
    }
  }
}

function schemaStateToSessionState(state: unknown): SessionState {
  const s = state as {
    id: string;
    code: string;
    visibility: 'public' | 'private';
    lifecycle: SessionState['lifecycle'];
    hostPlayerId: string;
    players: Array<{
      id: string;
      name: string;
      isHost: boolean;
      teamId: number | null;
      status: 'connected' | 'disconnected';
      latencyMs: number;
    }>;
    teams: Array<{
      id: number;
      name: string;
      color: string;
      playerId: string | null;
      isComputer: boolean;
      aiDifficulty: 'easy' | 'normal' | null | string;
    }>;
    config: {
      worldId: string;
      mapId: string;
      battleType: MatchConfig['battleType'];
      recipeSetId: string;
      padSize: 2 | 3;
      matchLimit: { kind: 'time' | 'score'; value: number };
      computerTeams: number;
      computerDifficulty: 'easy' | 'normal';
      radarVisible: boolean;
      statsVisible: boolean;
    };
    readyPlayerIds: string[];
    match: { matchId: string; status: 'loading' | 'running' | 'completed' } | null;
  };

  return {
    id: s.id,
    code: s.code,
    visibility: s.visibility,
    lifecycle: s.lifecycle,
    hostPlayerId: s.hostPlayerId,
    players: s.players.map((p) => ({
      id: p.id,
      name: p.name,
      isHost: p.isHost,
      teamId: (p.teamId as 0 | 1 | 2 | 3 | null) ?? null,
      status: p.status,
      latencyMs: p.latencyMs,
    })),
    teams: s.teams.map((t) => ({
      id: t.id as 0 | 1 | 2 | 3,
      name: t.name,
      color: t.color as SessionState['teams'][number]['color'],
      playerId: t.playerId,
      isComputer: t.isComputer,
      aiDifficulty:
        t.aiDifficulty === 'easy' || t.aiDifficulty === 'normal'
          ? t.aiDifficulty
          : null,
    })),
    config: s.config,
    readyPlayerIds: Array.from(s.readyPlayerIds),
    match: s.match
      ? { matchId: s.match.matchId, status: s.match.status }
      : null,
  };
}
