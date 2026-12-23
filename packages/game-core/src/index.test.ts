import { describe, it, expect, beforeEach } from 'vitest';
import {
  Rng,
  FixedTimestep,
  MatchSimulation,
  validateMatchConfig,
  getMap,
  resolveRecipe,
  getRecipeSet,
  getToy,
  createBuddy,
  createCrate,
  resetEntityIdCounter,
  isBuddy,
  isCrate,
  pileShapeFromStack,
  type MatchConfig,
  type PlayerCommand,
  type InputActions,
  type BuddyEntity,
  type CrateEntity,
  type DamageDealtEvent,
  type MatchEvent,
} from './index.js';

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

describe('math', () => {
  it('Rng is deterministic for the same seed', () => {
    const a = new Rng(12345);
    const b = new Rng(12345);
    for (let i = 0; i < 10; i++) {
      expect(a.nextUint32()).toBe(b.nextUint32());
    }
  });

  it('FixedTimestep accumulates ticks', () => {
    const ft = new FixedTimestep(60);
    expect(ft.add(16)).toBe(0);
    expect(ft.add(20)).toBe(2);
    expect(ft.add(50)).toBe(3);
    expect(ft.add(1000 / 60)).toBe(1);
  });
});

describe('registries', () => {
  it('resolves recipes', () => {
    const set = getRecipeSet('park-area')!;
    expect(resolveRecipe(set, 'one', false)).toBe('w_pistol');
    expect(resolveRecipe(set, 'one', true)).toBe('w_rifle');
  });

  it('has multiple distinct recipe sets', () => {
    const park = getRecipeSet('park-area')!;
    const flame = getRecipeSet('all-flame-weapons')!;
    expect(packAtLeastOneDifference(park.piles, flame.piles)).toBe(true);
  });

  it('toy registry defines weapon, buddy and power-up classes', () => {
    expect(getToy('w_pistol')?.class).toBe('weapon');
    expect(getToy('b_trooper')?.class).toBe('buddy');
    expect(getToy('p_health')?.class).toBe('powerup');
  });

  it('loads placeholder map', () => {
    const level = getMap('park', 'battle-hill');
    expect(level).toBeDefined();
    expect(level!.maxTeams).toBe(4);
    expect(level!.supportedBattleTypes).toContain('deathmatch');
  });
});

describe('validateMatchConfig', () => {
  it('accepts valid config', () => {
    const result = validateMatchConfig(baseConfig, { humanPlayerCount: 1 });
    expect(result.valid).toBe(true);
    expect(result.errors).toHaveLength(0);
  });

  it('rejects unknown map', () => {
    const result = validateMatchConfig(
      { ...baseConfig, worldId: 'missing', mapId: 'missing' },
      { humanPlayerCount: 1 }
    );
    expect(result.valid).toBe(false);
    expect(result.errors.join()).toContain('Unknown world/map');
  });

  it('rejects unsupported battle type', () => {
    const result = validateMatchConfig(
      { ...baseConfig, battleType: 'domination' },
      { humanPlayerCount: 1 }
    );
    expect(result.valid).toBe(false);
    expect(result.errors.join()).toContain('Battle type');
  });

  it('rejects unknown recipe set', () => {
    const result = validateMatchConfig(
      { ...baseConfig, recipeSetId: 'no-such-set' },
      { humanPlayerCount: 1 }
    );
    expect(result.valid).toBe(false);
    expect(result.errors.join()).toContain('Unknown recipe set');
  });

  it('rejects too many teams', () => {
    const result = validateMatchConfig(
      { ...baseConfig, computerTeams: 4 },
      { humanPlayerCount: 2 }
    );
    expect(result.valid).toBe(false);
  });

  it('rejects negative computer teams', () => {
    const result = validateMatchConfig(
      { ...baseConfig, computerTeams: -1 },
      { humanPlayerCount: 1 }
    );
    expect(result.valid).toBe(false);
  });

  it('rejects zero match limit', () => {
    const result = validateMatchConfig(
      { ...baseConfig, matchLimit: { kind: 'time', value: 0 } },
      { humanPlayerCount: 1 }
    );
    expect(result.valid).toBe(false);
  });

  it('rejects fewer than two teams', () => {
    const result = validateMatchConfig(
      { ...baseConfig, computerTeams: 0 },
      { humanPlayerCount: 1 }
    );
    expect(result.valid).toBe(false);
  });
});

describe('entities', () => {
  beforeEach(() => {
    resetEntityIdCounter();
  });

  it('creates a buddy', () => {
    const buddy = createBuddy(0, 'p1', { x: 0, y: 0, z: 0 });
    expect(buddy.kind).toBe('buddy');
    expect(buddy.teamId).toBe(0);
    expect(buddy.health).toBe(100);
  });

  it('creates a crate', () => {
    const crate = createCrate('red', { x: 0, y: 10, z: 0 });
    expect(crate.kind).toBe('crate');
    expect(crate.state).toBe('falling');
  });
});

describe('MatchSimulation', () => {
  beforeEach(() => {
    resetEntityIdCounter();
  });

  it('initialises with teams and buddies', () => {
    const sim = new MatchSimulation({
      config: baseConfig,
      level: getMap('park', 'battle-hill')!,
      seed: 42,
      humanPlayerIds: ['p1'],
    });

    const buddies = Object.values(sim.state.entities).filter(isBuddy);
    expect(buddies.length).toBeGreaterThanOrEqual(2);
    expect(sim.state.phase.kind).toBe('running');
  });

  it('is deterministic for the same seed and commands', () => {
    const level = getMap('park', 'battle-hill')!;
    resetEntityIdCounter();
    const simA = new MatchSimulation({
      config: baseConfig,
      level,
      seed: 99,
      humanPlayerIds: ['p1'],
    });
    resetEntityIdCounter();
    const simB = new MatchSimulation({
      config: baseConfig,
      level,
      seed: 99,
      humanPlayerIds: ['p1'],
    });

    const unitIdA = Object.values(simA.state.entities).find(isBuddy)!.id;
    const unitIdB = Object.values(simB.state.entities).find(isBuddy)!.id;

    const commandsA: PlayerCommand[] = [
      {
        frame: 1,
        playerId: 'p1',
        unitId: unitIdA,
        actions: { ...emptyActions(), move: { x: 1, y: 0 } },
      },
    ];
    const commandsB: PlayerCommand[] = [
      {
        frame: 1,
        playerId: 'p1',
        unitId: unitIdB,
        actions: { ...emptyActions(), move: { x: 1, y: 0 } },
      },
    ];

    simA.tick(1000, commandsA);
    simB.tick(1000, commandsB);

    expect(simA.computeStateHash()).toBe(simB.computeStateHash());
  });

  it('moves a buddy', () => {
    const sim = new MatchSimulation({
      config: baseConfig,
      level: getMap('park', 'battle-hill')!,
      seed: 1,
      humanPlayerIds: ['p1'],
    });
    const buddy = Object.values(sim.state.entities).find(
      (e): e is BuddyEntity => isBuddy(e) && e.playerId === 'p1'
    )!;
    const startX = buddy.position.x;

    sim.tick(500, [
      {
        frame: 1,
        playerId: 'p1',
        unitId: buddy.id,
        actions: { ...emptyActions(), move: { x: 1, y: 0 } },
      },
    ]);

    expect(buddy.position.x).toBeGreaterThan(startX);
  });

  it('picks up a crate', () => {
    const sim = buildSimWithLandedCrate();
    const buddy = getPlayerBuddy(sim);
    const crate = getFirstLandedCrate(sim);

    buddy.position.x = crate.position.x;
    buddy.position.z = crate.position.z;

    sim.tick(16, [
      {
        frame: 1000,
        playerId: 'p1',
        unitId: buddy.id,
        actions: { ...emptyActions(), interact: true },
      },
    ]);

    expect(buddy.carriedCrateId).toBe(crate.id);
    expect(crate.state).toBe('carried');
  });

  it('stacks a crate on its team pad', () => {
    const sim = buildSimWithLandedCrate();
    const buddy = getPlayerBuddy(sim);
    const crate = getFirstLandedCrate(sim);
    const pad = getTeamPad(sim, 0);

    buddy.position.x = crate.position.x;
    buddy.position.z = crate.position.z;

    // Pick up crate and carry it directly onto the pad.
    sim.tick(16, [
      {
        frame: 1,
        playerId: 'p1',
        unitId: buddy.id,
        actions: { ...emptyActions(), interact: true },
      },
    ]);

    // Drop the crate onto the pad so it lands within pad radius.
    buddy.position.x = pad.position.x;
    buddy.position.z = pad.position.z;
    sim.tick(16, [
      {
        frame: 2,
        playerId: 'p1',
        unitId: buddy.id,
        actions: { ...emptyActions(), breakUse: true },
      },
    ]);

    expect(pad.stack).toContain(crate.id);
    expect(crate.state).toBe('stacked');
  });

  it('builds a buddy from a stacked crate recipe', () => {
    const sim = buildSimWithLandedCrate(seedTimeUntilStable(2));
    const buddy = getPlayerBuddy(sim);
    const pad = getTeamPad(sim, 0);

    // Create a known 2-stacked buddy recipe on the pad: two blue crates.
    // With the default park-area set, any 2-crate pile containing a blue
    // crate resolves to the mega two_stack entry, which is a buddy.
    const crate1 = placeCrate(sim, pad.position.x - 0.2, pad.position.y, pad.position.z - 0.2, 'blue');
    const crate2 = placeCrate(sim, pad.position.x + 0.2, pad.position.y, pad.position.z + 0.2, 'blue');
    sim.tick(16, []);
    expect(crate1.state).toBe('stacked');
    expect(crate2.state).toBe('stacked');
    expect(pileShapeFromStack([crate1, crate2])).toBe('two_stack');

    const teamSizeBefore = countAliveBuddies(sim, 0);
    buddy.position.x = pad.position.x;
    buddy.position.z = pad.position.z;
    sim.tick(16, [
      {
        frame: 1,
        playerId: 'p1',
        unitId: buddy.id,
        actions: { ...emptyActions(), buildShape: 'two_stack' },
      },
    ]);

    const buddyBuiltEvent = sim.state.events.find(
      (e: MatchEvent) => e.type === 'entity_spawned' && e.kind === 'buddy'
    );
    expect(buddyBuiltEvent).toBeDefined();
    expect(countAliveBuddies(sim, 0)).toBe(teamSizeBefore + 1);
  });

  it('builds a weapon from a stacked crate recipe', () => {
    const sim = buildSimWithLandedCrate(seedTimeUntilStable(2));
    const buddy = getPlayerBuddy(sim);
    const pad = getTeamPad(sim, 0);

    // Create a 2-side red recipe on the pad (weapons: park-area normal).
    const crate1 = placeCrate(sim, pad.position.x - 0.2, pad.position.y, pad.position.z - 0.2, 'red');
    const crate2 = placeCrate(sim, pad.position.x + 0.2, pad.position.y, pad.position.z + 0.2, 'red');
    sim.tick(16, []);
    expect(crate1.state).toBe('stacked');
    expect(crate2.state).toBe('stacked');
    expect(pileShapeFromStack([crate1, crate2])).toBe('two_side');

    buddy.position.x = pad.position.x;
    buddy.position.z = pad.position.z;
    sim.tick(16, [
      {
        frame: 1,
        playerId: 'p1',
        unitId: buddy.id,
        actions: { ...emptyActions(), buildShape: 'two_side' },
      },
    ]);

    const weaponBuiltEvent = sim.state.events.find(
      (e: MatchEvent) =>
        e.type === 'entity_spawned' && e.kind === 'powerup' && e.entityId.startsWith('powerup')
    );
    expect(weaponBuiltEvent).toBeDefined();
  });

  it('damages a buddy with a projectile', () => {
    const sim = new MatchSimulation({
      config: { ...baseConfig, computerTeams: 0 },
      level: getMap('park', 'battle-hill')!,
      seed: 4,
      humanPlayerIds: ['p1', 'p2'],
    });

    const buddies = Object.values(sim.state.entities).filter(isBuddy);
    const shooter = buddies.find((b) => b.teamId === 0)!;
    const target = buddies.find((b) => b.teamId === 1)!;
    const startHealth = target.health;

    shooter.position.x = target.position.x - 5;
    shooter.position.z = target.position.z;

    let damageEvent: DamageDealtEvent | undefined;
    for (let i = 0; i < 120 && !damageEvent; i++) {
      const output = sim.tick(16, [
        {
          frame: i,
          playerId: 'p1',
          unitId: shooter.id,
          actions: {
            ...emptyActions(),
            aim: { x: target.position.x, y: target.position.y + 1.2, z: target.position.z },
            fire: true,
          },
        },
      ]);
      damageEvent = output.events.find(
        (e: MatchEvent): e is DamageDealtEvent => e.type === 'damage_dealt'
      );
    }

    expect(damageEvent).toBeDefined();
    expect(target.health).toBeLessThan(startHealth);
  });

  it('ends a deathmatch when one team remains', () => {
    const sim = new MatchSimulation({
      config: { ...baseConfig, computerTeams: 0 },
      level: getMap('park', 'battle-hill')!,
      seed: 3,
      humanPlayerIds: ['p1', 'p2'],
    });

    const buddies = Object.values(sim.state.entities).filter(isBuddy);
    const shooter = buddies.find((b) => b.teamId === 0)!;
    const target = buddies.find((b) => b.teamId === 1)!;

    shooter.position.x = target.position.x - 5;
    shooter.position.z = target.position.z;

    let ended = false;
    for (let i = 0; i < 1200 && !ended; i++) {
      const liveEnemy = Object.values(sim.state.entities).find(
        (e): e is BuddyEntity =>
          isBuddy(e) && e.teamId === 1 && e.active && e.state !== 'dead'
      ) ?? target;
      const output = sim.tick(16, [
        {
          frame: i,
          playerId: 'p1',
          unitId: shooter.id,
          actions: {
            ...emptyActions(),
            aim: { x: liveEnemy.position.x, y: liveEnemy.position.y + 1.2, z: liveEnemy.position.z },
            fire: true,
          },
        },
      ]);
      ended = output.events.some((e) => e.type === 'match_ended');
    }

    expect(ended).toBe(true);
    expect(sim.state.phase.kind).toBe('completed');
    expect(sim.state.winnerTeamId).toBe(0);
  });

  it('disambiguates time-limit winner by survivor count', () => {
    const sim = new MatchSimulation({
      config: {
        ...baseConfig,
        computerTeams: 0,
        matchLimit: { kind: 'time', value: 1 },
      },
      level: getMap('park', 'battle-hill')!,
      seed: 5,
      humanPlayerIds: ['p1', 'p2'],
    });

    // Kill one buddy on team 1 to give team 0 the survivor advantage.
    const enemy = Object.values(sim.state.entities).find(
      (e): e is BuddyEntity => isBuddy(e) && e.teamId === 1
    )!;
    enemy.health = 0;
    enemy.state = 'dead';
    enemy.active = false;

    let ended = false;
    for (let i = 0; i < 120 && !ended; i++) {
      const output = sim.tick(16, []);
      ended = output.events.some((e) => e.type === 'match_ended');
    }

    expect(ended).toBe(true);
    expect(sim.state.winnerTeamId).toBe(0);
  });
});

// Helper utilities for tests.

function seedTimeUntilStable(seed: number): number {
  // Run enough ticks for crates to fall below the map floor.
  const sim = new MatchSimulation({
    config: baseConfig,
    level: getMap('park', 'battle-hill')!,
    seed,
    humanPlayerIds: ['p1'],
  });
  for (let i = 0; i < 360; i++) {
    sim.tick(16, []);
  }
  return seed;
}

function buildSimWithLandedCrate(seed = 2): MatchSimulation {
  const sim = new MatchSimulation({
    config: baseConfig,
    level: getMap('park', 'battle-hill')!,
    seed,
    humanPlayerIds: ['p1'],
  });
  for (let i = 0; i < 360; i++) {
    sim.tick(16, []);
  }
  return sim;
}

function getPlayerBuddy(sim: MatchSimulation): BuddyEntity {
  return Object.values(sim.state.entities).find(
    (e): e is BuddyEntity => isBuddy(e) && e.playerId === 'p1'
  )!;
}

function getFirstLandedCrate(sim: MatchSimulation): CrateEntity {
  return Object.values(sim.state.entities).find(
    (e): e is CrateEntity => isCrate(e) && e.state === 'landed' && e.teamId === undefined
  )!;
}

function getTeamPad(sim: MatchSimulation, teamId: number): import('./state.js').PadEntity {
  return Object.values(sim.state.entities).find(
    (e): e is import('./state.js').PadEntity => e.kind === 'pad' && e.teamId === teamId
  )!;
}

function placeCrate(
  sim: MatchSimulation,
  x: number,
  y: number,
  z: number,
  kind: 'red' | 'blue'
): CrateEntity {
  const crate = createCrate(kind, { x, y, z });
  crate.state = 'landed';
  crate.velocity.y = 0;
  sim.state.entities[crate.id] = crate;
  return crate;
}

function countAliveBuddies(sim: MatchSimulation, teamId: number): number {
  return Object.values(sim.state.entities).filter(
    (e): e is BuddyEntity =>
      isBuddy(e) && e.teamId === teamId && e.active && e.state !== 'dead'
  ).length;
}

function packAtLeastOneDifference(
  a: Record<string, { normal: string; mega: string }>,
  b: Record<string, { normal: string; mega: string }>
): boolean {
  for (const key of Object.keys(a)) {
    if (a[key].normal !== b[key].normal || a[key].mega !== b[key].mega) {
      return true;
    }
  }
  return false;
}
