import type { Vec3 } from './math.js';
import type {
  EntityId,
  TeamId,
  PlayerId,
  ToyId,
  CrateKind,
  PileShape,
} from './types.js';
import type {
  AnyEntity,
  BuddyEntity,
  CrateEntity,
  ProjectileEntity,
  BaseEntity,
  PadEntity,
  PowerUpEntity,
} from './state.js';

let nextEntityId = 1;

export function resetEntityIdCounter(): void {
  nextEntityId = 1;
}

export function createEntityId(prefix: string): EntityId {
  return `${prefix}_${nextEntityId++}`;
}

export function createBuddy(
  teamId: TeamId,
  playerId: PlayerId | null,
  position: Vec3,
  options?: { health?: number; speed?: number }
): BuddyEntity {
  const health = options?.health ?? 100;
  return {
    id: createEntityId('buddy'),
    kind: 'buddy',
    teamId,
    playerId,
    position: { ...position },
    velocity: { x: 0, y: 0, z: 0 },
    radius: 0.5,
    height: 1.5,
    health,
    maxHealth: health,
    active: true,
    state: 'idle',
    carriedCrateId: null,
    heldToyId: null,
    fireCooldown: 0,
    respawnTimer: 0,
  };
}

export function createCrate(
  kind: CrateKind,
  position: Vec3
): CrateEntity {
  return {
    id: createEntityId('crate'),
    kind: 'crate',
    position: { ...position },
    velocity: { x: 0, y: 0, z: 0 },
    radius: 0.45,
    height: 0.9,
    health: 10,
    maxHealth: 10,
    active: true,
    kindColor: kind,
    state: 'falling',
    holderId: null,
    padId: null,
    fallVelocity: 0,
    stackOrder: 0,
  };
}

export function createProjectile(
  ownerId: EntityId,
  teamId: TeamId,
  position: Vec3,
  direction: Vec3,
  speed: number,
  damage: number,
  maxLifeTime: number
): ProjectileEntity {
  const len = Math.sqrt(
    direction.x * direction.x +
      direction.y * direction.y +
      direction.z * direction.z
  );
  const scale = len === 0 ? 0 : speed / len;
  return {
    id: createEntityId('proj'),
    kind: 'projectile',
    teamId,
    ownerId,
    position: { ...position },
    velocity: {
      x: direction.x * scale,
      y: direction.y * scale,
      z: direction.z * scale,
    },
    radius: 0.15,
    height: 0.15,
    health: 1,
    maxHealth: 1,
    active: true,
    damage,
    lifeTime: 0,
    maxLifeTime,
  };
}

export function createBase(teamId: TeamId, position: Vec3): BaseEntity {
  return {
    id: createEntityId('base'),
    kind: 'base',
    teamId,
    position: { ...position },
    velocity: { x: 0, y: 0, z: 0 },
    radius: 2.5,
    height: 4,
    health: 500,
    maxHealth: 500,
    active: true,
  };
}

export function createPad(teamId: TeamId, position: Vec3): PadEntity {
  return {
    id: createEntityId('pad'),
    kind: 'pad',
    teamId,
    position: { ...position },
    velocity: { x: 0, y: 0, z: 0 },
    radius: 1.5,
    height: 0.1,
    health: 100,
    maxHealth: 100,
    active: true,
    stack: [],
  };
}

export function createPowerUp(toyId: ToyId, position: Vec3): PowerUpEntity {
  return {
    id: createEntityId('powerup'),
    kind: 'powerup',
    position: { ...position },
    velocity: { x: 0, y: 0, z: 0 },
    radius: 0.4,
    height: 0.4,
    health: 1,
    maxHealth: 1,
    active: true,
    toyId,
  };
}

export function isBuddy(entity: AnyEntity): entity is BuddyEntity {
  return entity.kind === 'buddy';
}

export function isCrate(entity: AnyEntity): entity is CrateEntity {
  return entity.kind === 'crate';
}

export function isProjectile(entity: AnyEntity): entity is ProjectileEntity {
  return entity.kind === 'projectile';
}

export function isBase(entity: AnyEntity): entity is BaseEntity {
  return entity.kind === 'base';
}

export function isPad(entity: AnyEntity): entity is PadEntity {
  return entity.kind === 'pad';
}

export function isPowerUp(entity: AnyEntity): entity is PowerUpEntity {
  return entity.kind === 'powerup';
}

export function pileShapeFromStack(stack: CrateEntity[]): PileShape | null {
  const red = stack.filter((c) => c.kindColor === 'red').length;
  const blue = stack.filter((c) => c.kindColor === 'blue').length;
  const total = red + blue;
  const hasMega = blue > 0;
  // Pile shape is determined by crate count; a single blue crate anywhere
  // upgrades the output to the mega toy. Mixed piles resolve by count only.
  if (total === 1) return 'one';
  if (total === 2) return hasMega ? 'two_stack' : 'two_side';
  if (total === 4) return hasMega ? 'four_wall' : 'four_flat';
  if (total === 8) return 'eight_cube';
  return null;
}
