import { distanceVec3 } from '../../math.js';
import type { BuddyEntity, CrateEntity, MatchState, PowerUpEntity } from '../../state.js';
import { isCrate, isPowerUp } from '../../entities.js';
import type { InputActions } from '../../commands.js';
import { emptyInputActions } from '../../commands.js';
import type { AiBehaviour, AiThinkContext } from '../types.js';
import { horizontalDistance, moveToward } from '../helpers.js';
import { getToy } from '../../registry/toyRegistry.js';

const SENSOR_RADIUS = 24;
const PICKUP_RADIUS = 1.8;

export class SeekCrateBehaviour implements AiBehaviour {
  readonly name = 'seek_crate';

  evaluate(
    buddy: BuddyEntity,
    state: MatchState,
    _level: unknown,
    ctx: AiThinkContext
  ): number {
    if (buddy.carriedCrateId) return 0;

    const target = this.findBestTarget(buddy, state, ctx);
    if (!target) return 0;
    const dist = horizontalDistance(buddy.position, target.position);
    return 20 + ctx.personality.crateBias * distanceScore(dist, SENSOR_RADIUS);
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

    actions.move = moveToward(buddy.position, target.position);
    if (horizontalDistance(buddy.position, target.position) < PICKUP_RADIUS) {
      actions.interact = true;
    }
    return actions;
  }

  private findBestTarget(
    buddy: BuddyEntity,
    state: MatchState,
    ctx: AiThinkContext
  ): (CrateEntity | PowerUpEntity) | null {
    let best: (CrateEntity | PowerUpEntity) | null = null;
    let bestScore = -Infinity;

    for (const entity of Object.values(state.entities)) {
      if (!entity.active) continue;

      if (isCrate(entity)) {
        if (entity.state !== 'landed' && entity.state !== 'falling') continue;
        if (entity.holderId) continue;
        // Ignore crates already stacked on a pad; those need building, not collecting.
        if (entity.padId) continue;
        const dist = distanceVec3(buddy.position, entity.position);
        if (dist > SENSOR_RADIUS) continue;
        const score = this.scoreCrate(entity, dist, buddy, ctx);
        if (score > bestScore) {
          best = entity;
          bestScore = score;
        }
      } else if (isPowerUp(entity)) {
        const dist = distanceVec3(buddy.position, entity.position);
        if (dist > SENSOR_RADIUS) continue;
        const score = this.scorePowerUp(entity, dist, buddy);
        if (score > bestScore) {
          best = entity;
          bestScore = score;
        }
      }
    }

    return best;
  }

  private scoreCrate(
    crate: CrateEntity,
    dist: number,
    buddy: BuddyEntity,
    ctx: AiThinkContext
  ): number {
    // Blue crates are rare and enable mega recipes; prefer them slightly.
    const kindBonus = crate.kindColor === 'blue' ? 8 : 0;
    // If the team has no carried crates, collecting is urgent.
    const teamCarrying = this.countTeamCarryingCrates(buddy.teamId, ctx, crate.id);
    const needBonus = teamCarrying === 0 ? 12 : 0;
    return (SENSOR_RADIUS - dist) + kindBonus + needBonus;
  }

  private scorePowerUp(
    powerUp: PowerUpEntity,
    dist: number,
    buddy: BuddyEntity
  ): number {
    const toy = getToy(powerUp.toyId);
    if (!toy) return (SENSOR_RADIUS - dist) - 5;
    if (toy.class === 'weapon') {
      const current = buddy.heldToyId ? getToy(buddy.heldToyId) : null;
      const currentDamage = current?.damage ?? 10;
      const upgrade = (toy.damage ?? 10) > currentDamage;
      const weaponBonus = upgrade ? 25 : 5;
      return (SENSOR_RADIUS - dist) + weaponBonus;
    }
    return SENSOR_RADIUS - dist;
  }

  private countTeamCarryingCrates(
    _teamId: number,
    _ctx: AiThinkContext,
    _excludeCrateId: string
  ): number {
    return 0; // Simplified; brain state will be used for smarter tracking later.
  }
}

function distanceScore(dist: number, max: number): number {
  if (max <= 0) return 0;
  return Math.max(0, Math.min(1, 1 - dist / max));
}
