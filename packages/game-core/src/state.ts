import type { Vec3 } from './math.js';
import type { EntityId, TeamId, PlayerId, ToyId, BattleType } from './types.js';
import type { MatchEvent } from './events.js';

export type EntityKind =
  | 'buddy'
  | 'crate'
  | 'projectile'
  | 'base'
  | 'pad'
  | 'powerup';

export interface Entity {
  id: EntityId;
  kind: EntityKind;
  teamId?: TeamId;
  position: Vec3;
  velocity: Vec3;
  radius: number;
  height: number;
  health: number;
  maxHealth: number;
  active: boolean;
}

export interface BuddyEntity extends Entity {
  kind: 'buddy';
  teamId: TeamId;
  playerId: PlayerId | null;
  state: 'idle' | 'walking' | 'carrying' | 'aiming' | 'dead';
  carriedCrateId: EntityId | null;
  heldToyId: ToyId | null;
  /** Seconds until the weapon can fire again. */
  fireCooldown: number;
  /** Seconds until respawn (only used in respawn modes). */
  respawnTimer: number;
}

export interface CrateEntity extends Entity {
  kind: 'crate';
  kindColor: 'red' | 'blue';
  state: 'falling' | 'landed' | 'carried' | 'stacked';
  holderId: EntityId | null;
  padId: EntityId | null;
  fallVelocity: number;
  stackOrder: number;
}

export interface ProjectileEntity extends Entity {
  kind: 'projectile';
  ownerId: EntityId;
  teamId: TeamId;
  damage: number;
  lifeTime: number;
  maxLifeTime: number;
}

export interface BaseEntity extends Entity {
  kind: 'base';
  teamId: TeamId;
}

export interface PadEntity extends Entity {
  kind: 'pad';
  teamId: TeamId;
  /** Ordered list of stacked crate entity IDs. */
  stack: EntityId[];
}

export interface PowerUpEntity extends Entity {
  kind: 'powerup';
  toyId: ToyId;
}

export type AnyEntity =
  | BuddyEntity
  | CrateEntity
  | ProjectileEntity
  | BaseEntity
  | PadEntity
  | PowerUpEntity;

export interface TeamState {
  id: TeamId;
  name: string;
  color: string;
  score: number;
  kills: number;
  deaths: number;
  isComputer: boolean;
  playerId: PlayerId | null;
  active: boolean;
}

export interface MatchPhase {
  kind: 'loading' | 'running' | 'completed';
}

export interface MatchState {
  tick: number;
  phase: MatchPhase;
  elapsedMs: number;
  timeLimitMs: number;
  battleType: BattleType;
  entities: Record<EntityId, AnyEntity>;
  teams: Record<TeamId, TeamState>;
  events: MatchEvent[];
  winnerTeamId: TeamId | null;
  seed: number;
}

export interface SimulationOutput {
  state: MatchState;
  events: MatchEvent[];
}
