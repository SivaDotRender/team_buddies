import type { BuddyEntity, MatchState, BaseEntity } from '../../state.js';
import { isBuddy, isBase } from '../../entities.js';
import { emptyInputActions } from '../../commands.js';
import type { InputActions } from '../../commands.js';
import type { AiBehaviour, AiThinkContext } from '../types.js';
import { horizontalDistance, moveToward, aimAt } from '../helpers.js';
import { getToy } from '../../registry/toyRegistry.js';

const SENSOR_RADIUS = 28;
const FIRE_RADIUS = 16;
const OPTIMAL_RADIUS = 8;
const AIM_HEIGHT_OFFSET = 1.2;

export class AttackNearestEnemyBehaviour implements AiBehaviour {
  readonly name = 'attack_nearest';

  evaluate(
    buddy: BuddyEntity,
    state: MatchState,
    _level: unknown,
    ctx: AiThinkContext
  ): number {
    const target = this.findBestTarget(buddy, state, ctx);
    if (!target) return 0;

    const dist = horizontalDistance(buddy.position, target.position);
    const baseScore = ctx.personality.combatBias;
    let score = 20 + baseScore * distanceScore(dist, SENSOR_RADIUS);

    // Prefer attacking enemies over bases unless hunt-base bias is high.
    if (isBase(target)) {
      score = 10 + ctx.personality.huntBaseBias * distanceScore(dist, SENSOR_RADIUS);
    }

    // Heavily armed buddies are more confident and hunt bases sooner.
    if (this.isHeavilyArmed(buddy) && isBase(target)) {
      score += 25;
    }

    return score;
  }

  execute(
    buddy: BuddyEntity,
    state: MatchState,
    _level: unknown,
    ctx: AiThinkContext
  ): InputActions {
    const actions = emptyInputActions();
    const target = this.findBestTarget(buddy, state, ctx);
    if (!target) return actions;

    const aimPoint = {
      x: target.position.x,
      y: target.position.y + AIM_HEIGHT_OFFSET,
      z: target.position.z,
    };
    actions.aim = aimAt(aimPoint);

    const dist = horizontalDistance(buddy.position, target.position);
    if (dist > OPTIMAL_RADIUS) {
      actions.move = moveToward(buddy.position, target.position);
    } else if (dist < 2.5) {
      // Back away slightly to avoid bumping the target.
      const dx = buddy.position.x - target.position.x;
      const dz = buddy.position.z - target.position.z;
      const len = Math.sqrt(dx * dx + dz * dz) || 1;
      actions.move = { x: dx / len, y: dz / len };
    } else {
      // Strafe slowly at optimal range.
      const side = { x: -(target.position.z - buddy.position.z), y: target.position.x - buddy.position.x };
      const len = Math.sqrt(side.x * side.x + side.y * side.y) || 1;
      actions.move = { x: side.x / len * 0.5, y: side.y / len * 0.5 };
    }

    if (dist < FIRE_RADIUS && buddy.fireCooldown <= 0) {
      actions.fire = true;
    }

    return actions;
  }

  private findBestTarget(
    buddy: BuddyEntity,
    state: MatchState,
    ctx: AiThinkContext
  ): (BuddyEntity | BaseEntity) | null {
    let best: (BuddyEntity | BaseEntity) | null = null;
    let bestScore = -Infinity;

    for (const entity of Object.values(state.entities)) {
      if (!entity.active) continue;
      if (entity.teamId === undefined) continue;
      if (entity.teamId === ctx.teamId) continue;

      if (isBuddy(entity)) {
        if (entity.state === 'dead') continue;
        const dist = horizontalDistance(buddy.position, entity.position);
        if (dist > SENSOR_RADIUS) continue;
        const score = SENSOR_RADIUS - dist;
        if (score > bestScore) {
          best = entity;
          bestScore = score;
        }
      } else if (isBase(entity)) {
        const dist = horizontalDistance(buddy.position, entity.position);
        if (dist > SENSOR_RADIUS) continue;
        const score = (SENSOR_RADIUS - dist) - 8; // bases are lower priority
        if (score > bestScore) {
          best = entity;
          bestScore = score;
        }
      }
    }

    return best;
  }

  private isHeavilyArmed(buddy: BuddyEntity): boolean {
    if (!buddy.heldToyId) return false;
    const toy = getToy(buddy.heldToyId);
    if (!toy || toy.class !== 'weapon') return false;
    return (toy.damage ?? 0) >= 20 || (toy.cooldown ?? 1) < 0.3;
  }
}

function distanceScore(dist: number, max: number): number {
  if (max <= 0) return 0;
  return Math.max(0, Math.min(1, 1 - dist / max));
}
