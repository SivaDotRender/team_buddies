import { Client, Room } from 'colyseus.js';
import type {
  C2SAction,
  ClientToServer,
  ServerToClient,
  SessionState,
  PlayerInput,
  MatchConfig,
} from '@team-buddies/game-protocol';

type MessagePayload<T extends C2SAction> = Omit<
  Extract<ClientToServer, { type: T }>,
  'seq' | 'type'
>;

export type GameClientEventMap = {
  session: CustomEvent<SessionState>;
  matchStarting: CustomEvent<{ matchId: string; lockedConfig: unknown }>;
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
 */
export class GameClient extends EventTarget {
  readonly endpoint: string;

  private client: Client | null = null;
  private room: Room | null = null;
  private _session: SessionState | null = null;
  private _playerId: string | null = null;
  private _seq = 0;
  private _lastJoinCode: string | null = null;
  private _lastCreatedId: string | null = null;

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
   */
  async joinSession(code: string, playerName: string): Promise<void> {
    this.connect();

    const normalized = code.trim().toUpperCase();
    this._lastJoinCode = normalized;

    const res = await fetch(this.http(`/sessions/${normalized}/join`), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ playerName }),
    });

    if (!res.ok) {
      throw new Error(`Failed to join session: ${res.status} ${res.statusText}`);
    }

    const { roomId } = (await res.json()) as { roomId: string };

    const room = await this.client!.joinById<unknown>(roomId, {
      playerName,
    });
    this.attachRoom(room);
  }

  /**
   * Leave the current session gracefully.
   */
  async leave(consented = true): Promise<void> {
    if (!this.room) return;
    this.send('leave_session', {});
    await this.room.leave(consented);
    this.detachRoom();
  }

  /**
   * Send a protocol message to the server.
   */
  send<T extends C2SAction>(type: T, payload: MessagePayload<T>): void {
    if (!this.room) return;
    const full: ClientToServer = { type, seq: this.nextSeq(), ...payload } as ClientToServer;
    this.room.send(type, full);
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

  sendInput(input: Omit<PlayerInput, 'seq' | 'type'>): void {
    this.send('player_input', {
      frame: input.frame,
      unitId: input.unitId,
      actions: input.actions,
    });
  }

  private nextSeq(): number {
    return ++this._seq;
  }

  private attachRoom(room: Room<unknown>): void {
    this.detachRoom();
    this.room = room;
    this._playerId = room.sessionId ?? null;

    // Colyseus rooms expose the authoritative lobby state as a Schema.
    // Read it once after the first update so the UI can render immediately,
    // even before any explicit snapshot message arrives.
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
  }

  private handleServerMessage(message: ServerToClient): void {
    if (!message || typeof message !== 'object' || !('type' in message)) {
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
      case 'error':
        this.dispatchEvent(
          new CustomEvent('error', {
            detail: { code: message.code, message: message.message },
          })
        );
        break;
      default:
        // Unknown or match-room messages are ignored by the lobby client.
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
