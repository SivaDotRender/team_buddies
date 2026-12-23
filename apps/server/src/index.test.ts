import { describe, expect, it, beforeAll, afterAll } from 'vitest';
import { Client } from 'colyseus.js';
import { createServerApp } from './server.js';
import type { ConfigUpdated, ProtocolError } from '@team-buddies/game-protocol';

const TEST_PORT = 19999;

describe('server integration', () => {
  const { gameServer, start } = createServerApp();
  let hostClient: Client;
  let guestClient: Client;
  let baseUrl: string;

  beforeAll(async () => {
    await start(TEST_PORT);
    baseUrl = `http://127.0.0.1:${TEST_PORT}`;
    hostClient = new Client(`ws://127.0.0.1:${TEST_PORT}`);
    guestClient = new Client(`ws://127.0.0.1:${TEST_PORT}`);
  });

  afterAll(async () => {
    await gameServer.gracefullyShutdown(false);
  });

  async function waitForState<T>(
    room: { state?: T; onStateChange: { once: (cb: (state: T) => void) => void } },
    predicate: (state: T) => boolean,
    timeoutMs = 5000
  ): Promise<T> {
    if (room.state && predicate(room.state)) return room.state;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('waitForState timed out')), timeoutMs);
      room.onStateChange.once((state) => {
        clearTimeout(timer);
        if (predicate(state)) resolve(state);
        else reject(new Error('waitForState predicate failed'));
      });
    });
  }

  function playerCount(state: { players?: { length: number } }): number {
    return state.players?.length ?? 0;
  }

  it('responds to /health', async () => {
    const res = await fetch(`${baseUrl}/health`);
    expect(res.status).toBe(200);
    const body = (await res.json()) as { status: string };
    expect(body.status).toBe('ok');
  });

  it('creates a session via HTTP and lists public sessions', async () => {
    const createRes = await fetch(`${baseUrl}/sessions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ visibility: 'public', playerName: 'Host' }),
    });
    expect(createRes.status).toBe(201);
    const createBody = (await createRes.json()) as { sessionId: string; code: string; playerId: string };
    expect(createBody.sessionId).toBeDefined();
    expect(createBody.code).toHaveLength(5);
    expect(createBody.playerId).toBeDefined();

    const listRes = await fetch(`${baseUrl}/sessions/public`);
    expect(listRes.status).toBe(200);
    const listBody = (await listRes.json()) as { sessions: Array<{ id: string }> };
    expect(listBody.sessions.length).toBeGreaterThan(0);
    expect(listBody.sessions.some((s) => s.id === createBody.sessionId)).toBe(true);
  });

  it('rejects joining an unknown session code', async () => {
    const res = await fetch(`${baseUrl}/sessions/XXXXX/join`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ playerName: 'Guest' }),
    });
    expect(res.status).toBe(404);
    const body = (await res.json()) as { error: string };
    expect(body.error).toBe('session_not_found');
  });

  it('host can connect, update config, and non-host cannot', async () => {
    // Create a session via HTTP.
    const createRes = await fetch(`${baseUrl}/sessions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ visibility: 'private', playerName: 'Host' }),
    });
    const { sessionId, code } = (await createRes.json()) as { sessionId: string; code: string };

    // Host joins the lobby room.
    const hostRoom = await hostClient.joinById(sessionId, { playerName: 'Host' });
    await waitForState(hostRoom, (state) => playerCount(state) >= 1);
    expect(hostRoom.state.lifecycle).toBe('OPEN');

    // Guest joins by code.
    const joinRes = await fetch(`${baseUrl}/sessions/${code}/join`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ playerName: 'Guest' }),
    });
    const joinBody = (await joinRes.json()) as { sessionId: string };
    expect(joinRes.status).toBe(200);
    expect(joinBody.sessionId).toBe(sessionId);

    const guestRoom = await guestClient.joinById(sessionId, { playerName: 'Guest' });
    const guestState = await waitForState(guestRoom, (state) => playerCount(state) === 2);
    expect(guestState.players.length).toBe(2);

    // Guest tries to update config and should receive an error.
    const guestErrorPromise = new Promise<ProtocolError>((resolve) => {
      guestRoom.onMessage('error', (msg: ProtocolError) => resolve(msg));
    });
    guestRoom.send('update_config', {
      seq: 1,
      type: 'update_config',
      patch: { computerTeams: 1 },
    });
    const guestError = await guestErrorPromise;
    expect(guestError.code).toBe('not_host');

    // Host updates config successfully.
    const hostConfigPromise = new Promise<ConfigUpdated>((resolve) => {
      hostRoom.onMessage('config_updated', (msg: ConfigUpdated) => resolve(msg));
    });
    hostRoom.send('update_config', {
      seq: 1,
      type: 'update_config',
      patch: { computerTeams: 1 },
    });
    const configUpdate = await hostConfigPromise;
    expect(configUpdate.patch.computerTeams).toBe(1);
    expect(configUpdate.invalidatedReady).toBe(true);
    await waitForState(hostRoom, (state) => state.config.computerTeams === 1);

    await hostRoom.leave();
    await guestRoom.leave();
  });

  it('ready state transitions to READY and host can start match', async () => {
    const createRes = await fetch(`${baseUrl}/sessions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ visibility: 'private', playerName: 'Host' }),
    });
    const { sessionId } = (await createRes.json()) as { sessionId: string };

    const hostRoom = await hostClient.joinById(sessionId, { playerName: 'Host' });
    await waitForState(hostRoom, (state) => playerCount(state) >= 1);

    const startingPromise = new Promise<{ matchId: string }>((resolve) => {
      hostRoom.onMessage('match_starting', (msg: { matchId: string }) => resolve(msg));
    });

    hostRoom.send('set_ready', { seq: 1, type: 'set_ready', ready: true });

    await waitForState(hostRoom, (state) => state.lifecycle === 'READY');
    expect(hostRoom.state.lifecycle).toBe('READY');
    expect(hostRoom.state.readyPlayerIds).toContain(hostRoom.sessionId);

    hostRoom.send('start_match', { seq: 2, type: 'start_match' });
    const starting = await startingPromise;
    expect(starting.matchId).toBeDefined();
    await waitForState(hostRoom, (state) => state.lifecycle === 'IN_PROGRESS');
    expect(hostRoom.state.match).toBeTruthy();

    await hostRoom.leave();
  });

  it('MatchRoom accepts inputs and broadcasts snapshots', async () => {
    const createRes = await fetch(`${baseUrl}/sessions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ visibility: 'private', playerName: 'Host' }),
    });
    const { sessionId } = (await createRes.json()) as { sessionId: string };

    const hostRoom = await hostClient.joinById(sessionId, { playerName: 'Host' });
    await waitForState(hostRoom, (state) => playerCount(state) >= 1);

    const startedPromise = new Promise<{ matchId: string; startTick: number }>((resolve) => {
      hostRoom.onMessage('match_started', (msg: { matchId: string; startTick: number }) => resolve(msg));
    });

    hostRoom.send('set_ready', { seq: 1, type: 'set_ready', ready: true });
    await waitForState(hostRoom, (state) => state.lifecycle === 'READY');
    hostRoom.send('start_match', { seq: 2, type: 'start_match' });
    const started = await startedPromise;
    expect(started.matchId).toBeDefined();
    await waitForState(hostRoom, (state) => state.lifecycle === 'IN_PROGRESS');

    // Join the spawned MatchRoom using the match id from the lobby state.
    // Brief delay to allow the match room to be registered by the matchmaker.
    await new Promise((r) => setTimeout(r, 100));
    const matchRoom = await hostClient.joinById(hostRoom.state.match!.matchId, {
      playerName: 'Host',
    });
    await waitForState(matchRoom, (state) => state.phase === 'running');

    const snapshotPromise = new Promise<{ tick: number; entities: unknown[] }>((resolve, reject) => {
      matchRoom.onMessage('match_snapshot', (msg: { tick: number; entities: unknown[] }) => resolve(msg));
      setTimeout(() => reject(new Error('match_snapshot timeout')), 5000);
    });

    // Send a few inputs for the first entity.
    const unitId = 'buddy_1';
    for (let i = 0; i < 5; i++) {
      matchRoom.send('player_input', {
        seq: i,
        type: 'player_input',
        frame: i,
        unitId,
        actions: {
          moveX: 1,
          moveZ: 0,
          aimX: 1,
          aimY: 0,
          aimZ: 0,
          fire: false,
          jump: false,
          interact: false,
          breakUse: false,
          switchBuddy: false,
        },
      });
    }

    const snapshot = await snapshotPromise;
    expect(snapshot.tick).toBeGreaterThanOrEqual(0);
    expect(snapshot.entities.length).toBeGreaterThan(0);

    await matchRoom.leave();
    await hostRoom.leave();
  });
});
