import type { Vec2, Vec3 } from './math.js';
import type { PileShape, EntityId, PlayerId } from './types.js';

/**
 * Player intent sent from a client (or AI controller) to the simulation.
 *
 * Commands are authoritative only in the sense that they express intent;
 * the server decides whether and how the intent is executed.
 */
export interface PlayerCommand {
  frame: number;
  playerId: PlayerId;
  unitId: EntityId;
  actions: InputActions;
}

export interface InputActions {
  /** Movement input in the X/Z plane. Should be normalized by the client. */
  move: Vec2;
  /** Aim point in world space or a target direction. */
  aim: Vec3;
  /** Fire the current weapon or throw a held crate. */
  fire: boolean;
  /** Jump. */
  jump: boolean;
  /** Pick up / drop / throw / enter vehicle. */
  interact: boolean;
  /** Break crate / exit vehicle. */
  breakUse: boolean;
  /** Switch to the next buddy in the team. */
  switchBuddy: boolean;
  /** If set while standing on the pad, request building a specific pile shape. */
  buildShape?: PileShape;
}

export function emptyInputActions(): InputActions {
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
