import { describe, expect, it, beforeAll, afterAll } from 'vitest';
import { Client, Room } from 'colyseus.js';
import { createServerApp } from './server.js';
import type { ConfigUpdated, ProtocolError } from '@team-buddies/game-protocol';
import {
  MatchSimulation,
  getMap,
  resetEntityIdCounter,
  isBuddy,
  type MatchConfig,
  type PlayerCommand,
  type InputActions,
  type BuddyEntity,
} from '@team-buddies/game-core';

const TEST_PORT = 19999;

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

function onceMessage<T>(room: Room<unknown>, type: string, timeoutMs = 5000): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`onceMessage ${type} timed out`)), timeoutMs);
    room.onMessage(type, (msg: T) => {
      clearTimeout(timer);
      resolve(msg);
    });
  });
}

function playerCount(state: { players?: { length: number } }): number {
  return state.players?.length ?? 0;
}

async function getReconnectToken(room: Room<unknown>, timeoutMs = 2000): Promise<{ playerId: string; token: string }> {
  return onceMessage(room, 'reconnect_token', timeoutMs) as Promise<{ playerId: string; token: string }>;
}

function emptyActions(): InputActions {
  return {
    move: { x: 0, y: 0 },
    aim: { x: 0, y: 0, z: 0 },
    fire: false,
    jump: false,
    interact: false,
    breakUse: false,
    switchBuddy: false,
  };
}

const baseConfig: MatchConfig = {
  worldId: 'park',
  mapId: 'battle-hill',
  battleType: 'deathmatch',
  recipeSetId: 'park-area',
  padSize: 2,
  matchLimit: { kind: 'time', value: 5 },
  computerTeams: 1,
  computerDifficulty: 'normal',
  radarVisible: true,
  statsVisible: true,
};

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
    const createRes = await fetch(`${baseUrl}/sessions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ visibility: 'private', playerName: 'Host' }),
    });
    const { sessionId, code } = (await createRes.json()) as { sessionId: string; code: string };

    const hostRoom = await hostClient.joinById(sessionId, { playerName: 'Host' });
    await waitForState(hostRoom, (state) => playerCount(state) >= 1);
    expect(hostRoom.state.lifecycle).toBe('OPEN');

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

    const guestErrorPromise = onceMessage<ProtocolError>(guestRoom, 'error');
    guestRoom.send('update_config', {
      seq: 1,
      type: 'update_config',
      patch: { computerTeams: 1 },
    });
    const guestError = await guestErrorPromise;
    expect(guestError.code).toBe('not_host');

    const hostConfigPromise = onceMessage<ConfigUpdated>(hostRoom, 'config_updated');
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

    const startingPromise = onceMessage<{ matchId: string }>(hostRoom, 'match_starting');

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

  it('ready state is invalidated on config change', async () => {
    const createRes = await fetch(`${baseUrl}/sessions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ visibility: 'private', playerName: 'Host' }),
    });
    const { sessionId } = (await createRes.json()) as { sessionId: string };

    const hostRoom = await hostClient.joinById(sessionId, { playerName: 'Host' });
    await waitForState(hostRoom, (state) => playerCount(state) >= 1);

    hostRoom.send('set_ready', { seq: 1, type: 'set_ready', ready: true });
    await waitForState(hostRoom, (state) => state.lifecycle === 'READY');

    hostRoom.send('update_config', {
      seq: 2,
      type: 'update_config',
      patch: { computerTeams: 2 },
    });
    await waitForState(hostRoom, (state) => state.lifecycle === 'CONFIGURING');
    expect(hostRoom.state.readyPlayerIds).toHaveLength(0);

    await hostRoom.leave();
  });

  it('migrates host when the host disconnects unexpectedly in the lobby', async () => {
    const createRes = await fetch(`${baseUrl}/sessions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ visibility: 'private', playerName: 'Host' }),
    });
    const { sessionId } = (await createRes.json()) as { sessionId: string };

    const hostRoom = await hostClient.joinById(sessionId, { playerName: 'Host' });
    await waitForState(hostRoom, (state) => playerCount(state) >= 1);
    const guestRoom = await guestClient.joinById(sessionId, { playerName: 'Guest' });
    await waitForState(guestRoom, (state) => playerCount(state) === 2);

    const migratedPromise = onceMessage<{ newHostPlayerId: string }>(guestRoom, 'host_migrated');

    // Simulate an unexpected disconnect by closing the underlying connection.
    (hostRoom as unknown as { connection: { close: () => void } }).connection.close();

    const migrated = await migratedPromise;
    expect(migrated.newHostPlayerId).toBe(guestRoom.sessionId);
    await waitForState(guestRoom, (state) => state.hostPlayerId === guestRoom.sessionId);

    await guestRoom.leave();
  });

  it('reconnect token restores player control after a lobby disconnect', async () => {
    const createRes = await fetch(`${baseUrl}/sessions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ visibility: 'private', playerName: 'Host' }),
    });
    const { sessionId } = (await createRes.json()) as { sessionId: string };

    const hostRoom = await hostClient.joinById(sessionId, { playerName: 'Host' });
    await waitForState(hostRoom, (state) => playerCount(state) >= 1);
    const guestRoom = await guestClient.joinById(sessionId, { playerName: 'Guest' });
    await waitForState(guestRoom, (state) => playerCount(state) === 2);

    const guestToken = await getReconnectToken(guestRoom);
    expect(guestToken.token).toBeDefined();
    expect(guestToken.playerId).toBe(guestRoom.sessionId);

    const disconnectedPromise = onceMessage<{ playerId: string }>(hostRoom, 'player_disconnected');
    (guestRoom as unknown as { connection: { close: () => void } }).connection.close();
    const disconnected = await disconnectedPromise;
    expect(disconnected.playerId).toBe(guestRoom.sessionId);

    await waitForState(hostRoom, (state) =>
      state.players.some((p: { id: string; status: string }) => p.id === guestRoom.sessionId && p.status === 'disconnected')
    );

    const reconnectedPromise = onceMessage<{ playerId: string }>(hostRoom, 'player_reconnected');
    const rejoinClient = new Client(`ws://127.0.0.1:${TEST_PORT}`);
    const rejoinedRoom = await rejoinClient.joinById(sessionId, {
      playerName: 'Guest',
      reconnectToken: guestToken.token,
    });
    const reconnected = await reconnectedPromise;
    expect(reconnected.playerId).toBe(guestRoom.sessionId);

    await waitForState(hostRoom, (state) =>
      state.players.some((p: { id: string; status: string }) => p.id === guestRoom.sessionId && p.status === 'connected')
    );

    await hostRoom.leave();
    await rejoinedRoom.leave();
  });

  it('runs a full create → join → ready → start → match end → results lifecycle', async () => {
    const createRes = await fetch(`${baseUrl}/sessions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ visibility: 'private', playerName: 'Host' }),
    });
    const { sessionId } = (await createRes.json()) as { sessionId: string };

    const hostRoom = await hostClient.joinById(sessionId, { playerName: 'Host' });
    await waitForState(hostRoom, (state) => playerCount(state) >= 1);

    // Use a very short time limit so the match ends quickly.
    hostRoom.send('update_config', {
      seq: 1,
      type: 'update_config',
      patch: {
        matchLimit: { kind: 'time', value: 3 },
        computerTeams: 1,
      },
    });
    await waitForState(hostRoom, (state) => state.config.matchLimit.value === 3);

    hostRoom.send('set_ready', { seq: 2, type: 'set_ready', ready: true });
    await waitForState(hostRoom, (state) => state.lifecycle === 'READY');

    const startingPromise = onceMessage<{ matchId: string }>(hostRoom, 'match_starting');
    const startedPromise = onceMessage<{ matchId: string; startTick: number }>(hostRoom, 'match_started');
    const endedPromise = onceMessage<{ results: { winningTeamId: number | null } }>(hostRoom, 'match_results', 15000);

    hostRoom.send('start_match', { seq: 3, type: 'start_match' });
    const starting = await startingPromise;
    expect(starting.matchId).toBeDefined();

    await waitForState(hostRoom, (state) => state.lifecycle === 'IN_PROGRESS');
    const started = await startedPromise;
    expect(started.matchId).toBe(starting.matchId);

    await new Promise((r) => setTimeout(r, 150));
    const matchRoom = await hostClient.joinById(hostRoom.state.match!.matchId, {
      playerName: 'Host',
      playerId: hostRoom.sessionId,
    });
    await waitForState(matchRoom, (state) => state.phase === 'running');

    // Feed inputs at roughly the simulation tick rate so the timeout does
    // not slow the match down. Control the host's first buddy.
    let frame = 0;
    const unitId =
      matchRoom.state.entities.find((e: { kind: string; id: string }) => e.kind === 'buddy')?.id ?? 'buddy_1';
    const inputInterval = setInterval(() => {
      frame++;
      matchRoom.send('player_input', {
        seq: frame,
        type: 'player_input',
        frame,
        unitId,
        actions: {
          moveX: 0,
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
    }, 16);

    try {
      const ended = await endedPromise;
      expect(ended.results).toBeDefined();
      await waitForState(hostRoom, (state) => state.lifecycle === 'FINISHED');
      expect(hostRoom.state.match?.status).toBe('completed');
    } finally {
      clearInterval(inputInterval);
      await matchRoom.leave().catch(() => undefined);
      await hostRoom.leave().catch(() => undefined);
    }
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

    const startedPromise = onceMessage<{ matchId: string; startTick: number }>(hostRoom, 'match_started');

    hostRoom.send('set_ready', { seq: 1, type: 'set_ready', ready: true });
    await waitForState(hostRoom, (state) => state.lifecycle === 'READY');
    hostRoom.send('start_match', { seq: 2, type: 'start_match' });
    await startedPromise;
    await waitForState(hostRoom, (state) => state.lifecycle === 'IN_PROGRESS');

    await new Promise((r) => setTimeout(r, 100));
    const matchRoom = await hostClient.joinById(hostRoom.state.match!.matchId, {
      playerName: 'Host',
      playerId: hostRoom.sessionId,
    });
    await waitForState(matchRoom, (state) => state.phase === 'running');

    const snapshotPromise = onceMessage<{ tick: number; entities: unknown[] }>(matchRoom, 'match_snapshot');

    const unitId =
      matchRoom.state.entities.find((e: { kind: string; id: string }) => e.kind === 'buddy')?.id ?? 'buddy_1';
    for (let i = 0; i < 10; i++) {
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
      await new Promise((r) => setTimeout(r, 16));
    }

    const snapshot = await snapshotPromise;
    expect(snapshot.tick).toBeGreaterThanOrEqual(0);
    expect(snapshot.entities.length).toBeGreaterThan(0);

    await matchRoom.leave();
    await hostRoom.leave();
  });

  it('produces identical match results from a recorded command stream (determinism)', () => {
    const level = getMap('park', 'battle-hill')!;

    function run(seed: number): string {
      resetEntityIdCounter();
      const sim = new MatchSimulation({
        config: baseConfig,
        level,
        seed,
        humanPlayerIds: ['p1'],
      });

      const playerBuddy = Object.values(sim.state.entities).find(
        (e): e is BuddyEntity => isBuddy(e) && e.playerId === 'p1'
      )!;

      const commands: PlayerCommand[] = [];
      for (let frame = 1; frame <= 60; frame++) {
        commands.push({
          frame,
          playerId: 'p1',
          unitId: playerBuddy.id,
          actions: { ...emptyActions(), move: { x: 1, y: 0 } },
        });
      }

      sim.tick(1000 * 2, commands);
      return sim.computeStateHash();
    }

    const hashA = run(12345);
    const hashB = run(12345);
    expect(hashA).toBe(hashB);
  });
});
