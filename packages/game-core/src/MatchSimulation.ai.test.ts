import { describe, it, expect, beforeEach } from 'vitest';
import {
  MatchSimulation,
  getMap,
  isBuddy,
  createCrate,
  resetEntityIdCounter,
  emptyInputActions,
} from './index.js';
import type { MatchConfig, BuddyEntity } from './index.js';

const baseConfig: MatchConfig = {
  worldId: 'park',
  mapId: 'battle-hill',
  battleType: 'deathmatch',
  recipeSetId: 'park-area',
  padSize: 2,
  matchLimit: { kind: 'time', value: 120 },
  computerTeams: 1,
  computerDifficulty: 'normal',
  radarVisible: true,
  statsVisible: true,
};

function makeConfig(patch: Partial<MatchConfig> = {}): MatchConfig {
  return { ...baseConfig, ...patch };
}

describe('MatchSimulation AI integration', () => {
  beforeEach(() => {
    resetEntityIdCounter();
  });

  it('AI teammates perform a crate-pickup-and-return cycle within 30s', () => {
    // One human with one AI teammate. Place a crate right next to the
    // non-active buddy so it can collect and return it quickly.
    const sim = new MatchSimulation({
      config: makeConfig({ computerTeams: 1 }),
      level: getMap('park', 'battle-hill')!,
      seed: 42,
      humanPlayerIds: ['p1'],
    });

    const playerBuddy = Object.values(sim.state.entities).find(
      (e): e is BuddyEntity => isBuddy(e) && e.playerId === 'p1' && e.id === sim.getActiveUnitForPlayer('p1')
    )!;
    const aiTeammate = Object.values(sim.state.entities).find(
      (e): e is BuddyEntity =>
        isBuddy(e) && e.teamId === playerBuddy.teamId && e.id !== playerBuddy.id
    )!;

    // Create a crate within sensor radius of the AI teammate but far enough
    // from the team pad that it does not auto-stack immediately.
    const crate = createCrate('red', {
      x: aiTeammate.position.x + 8,
      y: aiTeammate.position.y,
      z: aiTeammate.position.z,
    });
    crate.state = 'landed';
    crate.velocity.y = 0;
    sim.state.entities[crate.id] = crate;

    // Move the human player away so the AI teammate is not blocked/bumped.
    playerBuddy.position.x = aiTeammate.position.x - 10;

    let pickedUp = false;
    let stacked = false;
    for (let i = 0; i < 1800 && !(pickedUp && stacked); i++) {
      const output = sim.tick(16, [
        {
          frame: i,
          playerId: 'p1',
          unitId: playerBuddy.id,
          actions: emptyInputActions(),
        },
      ]);
      for (const event of output.events) {
        if (event.type === 'crate_picked_up' && event.unitId === aiTeammate.id) {
          pickedUp = true;
        }
        if (event.type === 'crate_stacked' && event.crateId === crate.id) {
          stacked = true;
        }
      }
    }

    expect(pickedUp).toBe(true);
    expect(stacked).toBe(true);
  });

  it('AI opponents engage in combat', () => {
    // Two full AI teams placed near each other so they find each other quickly.
    const sim = new MatchSimulation({
      config: makeConfig({ computerTeams: 2 }),
      level: getMap('park', 'battle-hill')!,
      seed: 77,
      humanPlayerIds: [],
    });

    // Move teams closer together to guarantee engagement.
    const team0Buddies = Object.values(sim.state.entities).filter(
      (e): e is BuddyEntity => isBuddy(e) && e.teamId === 0
    );
    const team1Buddies = Object.values(sim.state.entities).filter(
      (e): e is BuddyEntity => isBuddy(e) && e.teamId === 1
    );
    for (const b of team0Buddies) b.position.x = -10;
    for (const b of team1Buddies) b.position.x = 10;

    let damageEvent = false;
    for (let i = 0; i < 600 && !damageEvent; i++) {
      const output = sim.tick(16, []);
      damageEvent = output.events.some((e) => e.type === 'damage_dealt');
    }

    expect(damageEvent).toBe(true);
  });

  it('AI-only matches are deterministic for the same seed', () => {
    const level = getMap('park', 'battle-hill')!;
    const config = makeConfig({ computerTeams: 2 });

    resetEntityIdCounter();
    const simA = new MatchSimulation({
      config,
      level,
      seed: 31415,
      humanPlayerIds: [],
    });
    resetEntityIdCounter();
    const simB = new MatchSimulation({
      config,
      level,
      seed: 31415,
      humanPlayerIds: [],
    });

    simA.tick(2000, []);
    simB.tick(2000, []);

    expect(simA.computeStateHash()).toBe(simB.computeStateHash());
  });

  it('disconnected human teams are automatically controlled by AI', () => {
    const sim = new MatchSimulation({
      config: makeConfig({ computerTeams: 0 }),
      level: getMap('park', 'battle-hill')!,
      seed: 123,
      humanPlayerIds: ['p1', 'p2'],
    });

    // Disconnect p2 before any commands arrive.
    sim.markPlayerDisconnected('p2');

    const p2TeamId = 1;
    const p2Buddies = Object.values(sim.state.entities).filter(
      (e): e is BuddyEntity => isBuddy(e) && e.teamId === p2TeamId
    );
    const p1Buddies = Object.values(sim.state.entities).filter(
      (e): e is BuddyEntity => isBuddy(e) && e.teamId === 0
    );

    // Move team 0 closer so team 1 AI opponents can see and react to them.
    for (const b of p1Buddies) {
      b.position.x = p2Buddies[0].position.x + 15;
      b.position.z = p2Buddies[0].position.z;
    }

    // Record starting positions.
    const startPositions = p2Buddies.map((b) => ({ x: b.position.x, z: b.position.z }));

    // Run a few seconds with only p1 providing a no-op command.
    const p1Buddy = Object.values(sim.state.entities).find(
      (e): e is BuddyEntity => isBuddy(e) && e.playerId === 'p1'
    )!;
    for (let i = 0; i < 120; i++) {
      sim.tick(16, [
        {
          frame: i,
          playerId: 'p1',
          unitId: p1Buddy.id,
          actions: emptyInputActions(),
        },
      ]);
    }

    // Buddies should have moved (AI is steering them).
    const moved = p2Buddies.some(
      (b, idx) =>
        Math.abs(b.position.x - startPositions[idx].x) > 0.01 ||
        Math.abs(b.position.z - startPositions[idx].z) > 0.01
    );
    expect(moved).toBe(true);
  });
});
