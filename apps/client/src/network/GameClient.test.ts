import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { SessionState, MatchSnapshot, MatchEventMsg, MatchEnded } from '@team-buddies/game-protocol';
import { GameClient } from './GameClient.js';

const mockSession = (overrides?: Partial<SessionState>): SessionState => ({
  id: 'session-1',
  code: 'ABCDE',
  visibility: 'private',
  lifecycle: 'CONFIGURING',
  hostPlayerId: 'sess-1',
  players: [
    { id: 'sess-1', name: 'Host', isHost: true, teamId: null, status: 'connected', latencyMs: 0 },
  ],
  teams: [
    { id: 0, name: 'Red', color: 'red', playerId: null, isComputer: false, aiDifficulty: null },
  ],
  config: {
    worldId: 'park',
    mapId: 'battle-hill',
    battleType: 'deathmatch',
    recipeSetId: 'demo-set',
    padSize: 2,
    matchLimit: { kind: 'time', value: 300 },
    computerTeams: 0,
    computerDifficulty: 'normal',
    radarVisible: true,
    statsVisible: true,
  },
  readyPlayerIds: [],
  match: null,
  ...overrides,
});

class FakeRoom {
  static instances: FakeRoom[] = [];

  static create(): FakeRoom {
    const room = new FakeRoom();
    FakeRoom.instances.push(room);
    return room;
  }

  static reset(): void {
    FakeRoom.instances = [];
  }

  static current(): FakeRoom {
    if (FakeRoom.instances.length === 0) {
      throw new Error('No FakeRoom has been created');
    }
    return FakeRoom.instances[FakeRoom.instances.length - 1];
  }

  sessionId = 'sess-1';
  reconnectionToken = 'token-123';
  name = 'lobby';
  leave = vi.fn().mockResolvedValue(1000);
  sent: Array<{ type: string; payload: unknown }> = [];
  private handlers: { [type: string]: Array<(...args: unknown[]) => void> } = {};
  private stateOnce: Array<(state: unknown) => void> = [];

  onStateChange = {
    once: (cb: (state: unknown) => void) => {
      this.stateOnce.push(cb);
    },
    remove: vi.fn(),
    invoke: vi.fn(),
    invokeAsync: vi.fn(),
    clear: () => {
      this.stateOnce = [];
    },
  };

  onMessage(type: string | number, cb: (...args: unknown[]) => void): void {
    if (!this.handlers[type]) this.handlers[type] = [];
    this.handlers[type].push(cb);
  }

  send(type: string | number, payload?: unknown): void {
    this.sent.push({ type: String(type), payload });
  }

  onError(cb: (code: number, message?: string) => void): void {
    this.handlers['__error__'] = [cb as (...args: unknown[]) => void];
  }

  onLeave(cb: (code: number, reason?: string) => void): void {
    this.handlers['__leave__'] = [cb as (...args: unknown[]) => void];
  }

  triggerMessage(message: unknown): void {
    (this.handlers['*'] ?? []).forEach((cb) => cb((message as { type: string }).type, message));
  }

  triggerError(code: number, message?: string): void {
    (this.handlers['__error__'] ?? []).forEach((cb) => cb(code, message));
  }

  triggerLeave(code: number, reason?: string): void {
    (this.handlers['__leave__'] ?? []).forEach((cb) => cb(code, reason));
  }

  triggerStateChange(state: unknown): void {
    const cbs = this.stateOnce;
    this.stateOnce = [];
    cbs.forEach((cb) => cb(state));
  }
}

function mockFetch(createId = 'session-123', code = 'ABCDE'): ReturnType<typeof vi.fn> {
  return vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
    void init;
    const url = _url.toString();
    if (url.endsWith('/sessions')) {
      return {
        ok: true,
        status: 201,
        json: async () => ({ sessionId: createId, code }),
      } as Response;
    }
    if (url.includes('/sessions/')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({ roomId: createId }),
      } as Response;
    }
    return { ok: false, status: 404, json: async () => ({}) } as Response;
  });
}

vi.mock('colyseus.js', () => {
  return {
    Client: vi.fn(() => ({
      joinById: vi.fn(async () => FakeRoom.create()),
    })),
    Room: vi.fn(),
  };
});

function makeSnapshot(): MatchSnapshot {
  return {
    type: 'match_snapshot',
    tick: 1,
    elapsedMs: 16,
    teams: {
      '0': { id: 0, score: 0, kills: 0, deaths: 0, eliminated: false },
    },
    entities: [
      {
        id: 'buddy-1',
        kind: 'buddy',
        teamId: 0,
        position: { x: 0, y: 0, z: 0 },
        velocity: { x: 0, y: 0, z: 0 },
        health: 100,
      },
    ],
  };
}

describe('GameClient', () => {
  let client: GameClient;

  beforeEach(() => {
    FakeRoom.reset();
    client = new GameClient('ws://localhost:9999');
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('uses a default endpoint and exposes player/meta state', () => {
    const defaultClient = new GameClient();
    expect(defaultClient.endpoint).toBe('ws://localhost:2567');
    expect(defaultClient.connected).toBe(false);
    expect(defaultClient.matchConnected).toBe(false);
    expect(defaultClient.session).toBeNull();
    expect(defaultClient.playerId).toBeNull();
  });

  it('creates a session via HTTP and joins the Colyseus room', async () => {
    globalThis.fetch = mockFetch('room-xyz', 'XYZ12') as typeof fetch;
    await client.createSession('Alice', 'public');
    expect(client.connected).toBe(true);
    expect(client.playerId).toBe('sess-1');
    expect(client.lastJoinCode).toBe('XYZ12');
    expect(globalThis.fetch).toHaveBeenCalledWith(
      'http://localhost:9999/sessions',
      expect.objectContaining({ method: 'POST' })
    );
  });

  it('joins a session by code via HTTP and joins the Colyseus room', async () => {
    globalThis.fetch = mockFetch('room-xyz') as typeof fetch;
    await client.joinSession(' abcde ', 'Bob');
    expect(client.connected).toBe(true);
    expect(client.playerId).toBe('sess-1');
    expect(client.lastJoinCode).toBe('ABCDE');
    expect(globalThis.fetch).toHaveBeenCalledWith(
      'http://localhost:9999/sessions/ABCDE/join',
      expect.objectContaining({ method: 'POST' })
    );
  });

  it('leaves a session and sends leave_session before leaving', async () => {
    globalThis.fetch = mockFetch() as typeof fetch;
    await client.createSession('Alice');
    const room = FakeRoom.current();
    await client.leave();
    expect(room.leave).toHaveBeenCalled();
    const leaveCall = room.sent.find(
      (s) => s.payload && (s.payload as { type: string }).type === 'leave_session'
    );
    expect(leaveCall).toBeDefined();
  });

  it('dispatches session events when a snapshot is received', async () => {
    globalThis.fetch = mockFetch() as typeof fetch;
    const listener = vi.fn();
    client.addEventListener('session', listener);
    await client.createSession('Alice');
    FakeRoom.current().triggerMessage({ type: 'session_snapshot', session: mockSession() });

    expect(listener).toHaveBeenCalledTimes(1);
    expect(client.session?.code).toBe('ABCDE');
    expect(client.session?.lifecycle).toBe('CONFIGURING');
  });

  it('applies config updates and invalidates ready state', async () => {
    globalThis.fetch = mockFetch() as typeof fetch;
    await client.createSession('Alice');
    FakeRoom.current().triggerMessage({
      type: 'session_snapshot',
      session: mockSession({ readyPlayerIds: ['sess-1'] }),
    });

    expect(client.session?.readyPlayerIds).toContain('sess-1');

    FakeRoom.current().triggerMessage({
      type: 'config_updated',
      patch: { worldId: 'farm' },
      invalidatedReady: true,
    });

    expect(client.session?.config.worldId).toBe('farm');
    expect(client.session?.readyPlayerIds).toHaveLength(0);
  });

  it('sends update_config when requested', async () => {
    globalThis.fetch = mockFetch() as typeof fetch;
    await client.createSession('Alice');
    client.updateConfig({ worldId: 'desert' });
    const msg = FakeRoom.current().sent.find(
      (s) => (s.payload as { type: string }).type === 'update_config'
    );
    expect(msg).toBeDefined();
    expect(
      (msg!.payload as { patch: { worldId: string } }).patch.worldId
    ).toBe('desert');
  });

  it('sends assign_team, set_ready, start_match and chat', async () => {
    globalThis.fetch = mockFetch() as typeof fetch;
    await client.createSession('Alice');
    client.assignTeam(1);
    client.setReady(true);
    client.startMatch();
    client.sendChat('GG');

    const types = FakeRoom.current().sent.map(
      (s) => (s.payload as { type: string }).type
    );
    expect(types).toEqual(['assign_team', 'set_ready', 'start_match', 'chat']);
  });

  it('joins and leaves the match room', async () => {
    globalThis.fetch = mockFetch('session-123', 'ABCDE') as typeof fetch;
    await client.createSession('Alice');
    await client.joinMatchRoom('match-1');
    expect(client.matchConnected).toBe(true);

    const matchRoom = FakeRoom.current();
    await client.leaveMatchRoom();
    expect(matchRoom.leave).toHaveBeenCalled();
    expect(client.matchConnected).toBe(false);
  });

  it('sends player_input through the match room', async () => {
    globalThis.fetch = mockFetch('session-123', 'ABCDE') as typeof fetch;
    await client.createSession('Alice');
    await client.joinMatchRoom('match-1');

    client.sendInput({
      frame: 7,
      unitId: 'buddy-1',
      actions: {
        moveX: 0.5,
        moveZ: -1,
        aimX: 10,
        aimY: 0,
        aimZ: 20,
        fire: true,
        jump: false,
        interact: false,
        breakUse: false,
        switchBuddy: false,
      },
    });

    const room = FakeRoom.current();
    const msg = room.sent.find(
      (s) => (s.payload as { type: string }).type === 'player_input'
    );
    expect(msg).toBeDefined();
    const input = msg!.payload as {
      type: 'player_input';
      frame: number;
      actions: { moveX: number };
    };
    expect(input.frame).toBe(7);
    expect(input.actions.moveX).toBe(0.5);
  });

  it('dispatches match snapshots, events and match end from the match room', async () => {
    globalThis.fetch = mockFetch('session-123', 'ABCDE') as typeof fetch;
    await client.createSession('Alice');
    await client.joinMatchRoom('match-1');

    const snapshotListener = vi.fn();
    const eventListener = vi.fn();
    const endedListener = vi.fn();
    client.addEventListener('matchSnapshot', snapshotListener);
    client.addEventListener('matchEvent', eventListener);
    client.addEventListener('matchEnded', endedListener);

    FakeRoom.current().triggerMessage(makeSnapshot());
    const event: MatchEventMsg = {
      type: 'match_event',
      event: { tick: 1, type: 'entity_spawned', payload: { entityId: 'crate-1', kind: 'crate' } },
    };
    FakeRoom.current().triggerMessage(event);
    const ended: MatchEnded = {
      type: 'match_ended',
      reason: 'victory',
      results: {
        winningTeamId: 0,
        teamResults: [
          { teamId: 0, score: 1, kills: 1, deaths: 0, eliminated: false },
        ],
        durationMs: 1000,
        reason: 'elimination',
      },
    };
    FakeRoom.current().triggerMessage(ended);

    expect(snapshotListener).toHaveBeenCalledTimes(1);
    expect(eventListener).toHaveBeenCalledTimes(1);
    expect(endedListener).toHaveBeenCalledTimes(1);
  });

  it('dispatches error events when the room reports an error', async () => {
    globalThis.fetch = mockFetch() as typeof fetch;
    const listener = vi.fn();
    client.addEventListener('error', listener);
    await client.createSession('Alice');
    FakeRoom.current().triggerError(400, 'bad request');
    expect(listener).toHaveBeenCalled();
    expect(listener.mock.calls[0][0].detail.message).toBe('bad request');
  });

  it('dispatches disconnected and clears state when the room leaves', async () => {
    globalThis.fetch = mockFetch() as typeof fetch;
    const listener = vi.fn();
    client.addEventListener('disconnected', listener);
    await client.createSession('Alice');
    FakeRoom.current().triggerMessage({ type: 'session_snapshot', session: mockSession() });
    expect(client.session).not.toBeNull();

    FakeRoom.current().triggerLeave(1000);
    expect(listener).toHaveBeenCalled();
    expect(client.session).toBeNull();
  });
});
