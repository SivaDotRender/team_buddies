import { distanceVec3, normalizeVec2, type Vec3 } from '../math.js';
import type { TeamId, AiDifficulty } from '../types.js';
import type { MatchState, BuddyEntity, CrateEntity } from '../state.js';
import { isBuddy, isCrate, isPad } from '../entities.js';
import type { InputActions } from '../commands.js';
import type { LevelData } from '../registry/worldRegistry.js';

const AI_SENSOR_RADIUS = 24;

export class AiController {
  private teamId: TeamId;

  constructor(teamId: TeamId, _difficulty: AiDifficulty) {
    this.teamId = teamId;
  }

  think(
    buddy: BuddyEntity,
    state: MatchState,
    level: LevelData
  ): InputActions {
    const actions: InputActions = {
      move: { x: 0, y: 0 },
      aim: { x: 0, y: 0, z: 0 },
      fire: false,
      jump: false,
      interact: false,
      breakUse: false,
      switchBuddy: false,
    };

    if (buddy.state === 'dead') return actions;

    // If carrying a crate, return to own pad.
    if (buddy.carriedCrateId) {
      const pad = this.findOwnPad(state);
      if (pad) {
        actions.move = this.moveToward(buddy.position, pad.position);
        if (distanceVec3(buddy.position, pad.position) < 2.5) {
          actions.interact = true; // drop crate onto pad
        }
      }
      return actions;
    }

    // Attack nearest visible enemy.
    const enemy = this.findNearestEnemy(buddy, state);
    if (enemy && distanceVec3(buddy.position, enemy.position) < 14) {
      actions.aim = { ...enemy.position };
      actions.move = this.moveToward(buddy.position, enemy.position);
      actions.fire = true;
      return actions;
    }

    // Seek nearest crate.
    const crate = this.findNearestCrate(buddy, state);
    if (crate) {
      actions.move = this.moveToward(buddy.position, crate.position);
      if (distanceVec3(buddy.position, crate.position) < 1.8) {
        actions.interact = true;
      }
      return actions;
    }

    // Patrol toward nearest base zone centre.
    const baseZone = level.baseZones.find((b) => b.teamId === this.teamId);
    if (baseZone) {
      actions.move = this.moveToward(buddy.position, baseZone.position);
    }

    return actions;
  }

  private findOwnPad(state: MatchState) {
    for (const entity of Object.values(state.entities)) {
      if (isPad(entity) && entity.teamId === this.teamId) {
        return entity;
      }
    }
    return null;
  }

  private findNearestEnemy(
    buddy: BuddyEntity,
    state: MatchState
  ): BuddyEntity | null {
    let nearest: BuddyEntity | null = null;
    let nearestDist = AI_SENSOR_RADIUS;
    for (const entity of Object.values(state.entities)) {
      if (
        isBuddy(entity) &&
        entity.active &&
        entity.state !== 'dead' &&
        entity.teamId !== this.teamId
      ) {
        const d = distanceVec3(buddy.position, entity.position);
        if (d < nearestDist) {
          nearest = entity;
          nearestDist = d;
        }
      }
    }
    return nearest;
  }

  private findNearestCrate(
    buddy: BuddyEntity,
    state: MatchState
  ): CrateEntity | null {
    let nearest: CrateEntity | null = null;
    let nearestDist = AI_SENSOR_RADIUS;
    for (const entity of Object.values(state.entities)) {
      if (
        isCrate(entity) &&
        entity.active &&
        (entity.state === 'landed' || entity.state === 'falling') &&
        !entity.holderId
      ) {
        const d = distanceVec3(buddy.position, entity.position);
        if (d < nearestDist) {
          nearest = entity;
          nearestDist = d;
        }
      }
    }
    return nearest;
  }

  private moveToward(from: Vec3, to: Vec3) {
    const dx = to.x - from.x;
    const dz = to.z - from.z;
    const len = Math.sqrt(dx * dx + dz * dz);
    if (len < 0.01) return { x: 0, y: 0 };
    return normalizeVec2({ x: dx, y: dz });
  }
}
