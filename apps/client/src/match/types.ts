import type { Vec3 } from '@team-buddies/game-core';
import type { TeamColor } from '@team-buddies/game-protocol';

/**
 * Client-side rendering representation of an authoritative entity.
 */
export interface RenderEntity {
  id: string;
  kind: 'buddy' | 'crate' | 'projectile' | 'base' | 'pad' | 'powerup';
  position: Vec3;
  velocity: Vec3;
  health: number;
  teamId?: number;
  teamColor?: TeamColor;
}

export interface PredictedState {
  /** Entity ID of the buddy the local player is currently controlling. */
  unitId: string;
  /** Last predicted position (authoritative + pending inputs). */
  position: Vec3;
  /** Last predicted velocity (used for reconciliation comparisons). */
  velocity: Vec3;
  /** Seconds remaining until the weapon can fire again. */
  fireCooldown: number;
  /** Health last observed from the server. */
  health: number;
}

export interface PendingInput {
  /** Client simulation frame this input was sent for. */
  frame: number;
  /** Monotonic time of prediction. */
  timeMs: number;
  /** Input actions sampled at that frame. */
  actions: {
    moveX: number;
    moveZ: number;
    aimX: number;
    aimY: number;
    aimZ: number;
    fire: boolean;
    jump: boolean;
    interact: boolean;
    breakUse: boolean;
    switchBuddy: boolean;
    buildShape?: import('@team-buddies/game-protocol').PileShape;
  };
}
