import type { BuddyEntity, MatchState, PadEntity, BaseEntity } from '../../state.js';
import { isPad, isBuddy, isBase } from '../../entities.js';
import { emptyInputActions } from '../../commands.js';
import type { InputActions } from '../../commands.js';
import type { AiBehaviour, AiThinkContext } from '../types.js';
import { horizontalDistance, moveToward, aimAt } from '../helpers.js';

const DEFENSE_RADIUS = 18;
const ENEMY_BASE_RADIUS = 16;
const AIM_HEIGHT_OFFSET = 1.2;

export class DefendBaseBehaviour implements AiBehaviour {
  readonly name = 'defend_base';

  evaluate(
    buddy: BuddyEntity,
    state: MatchState,
    level: unknown,
    ctx: AiThinkContext
  ): number {
    if (buddy.carriedCrateId) return 0;

    const basePad = this.findOwnBaseOrPad(state, ctx.teamId, level);
    if (!basePad) return 0;

    const baseDist = horizontalDistance(buddy.position, basePad.position);
    if (baseDist > DEFENSE_RADIUS) return 0;

    const nearestEnemy = this.findNearestEnemyNearBase(
      state,
      basePad.position,
      ctx.teamId
    );
    if (!nearestEnemy) return 0;

    const enemyDist = horizontalDistance(basePad.position, nearestEnemy.position);
    const urgency = 25 + ctx.personality.defendBaseBias * distanceScore(enemyDist, ENEMY_BASE_RADIUS);
    return urgency;
  }

  execute(
    buddy: BuddyEntity,
    state: MatchState,
    level: unknown,
    ctx: AiThinkContext
  ): InputActions {
    const actions = emptyInputActions();
    const basePad = this.findOwnBaseOrPad(state, ctx.teamId, level);
    if (!basePad) return actions;

    const nearestEnemy = this.findNearestEnemyNearBase(
      state,
      basePad.position,
      ctx.teamId
    );
    if (!nearestEnemy) {
      // No immediate threat; orbit the base.
      actions.move = moveToward(buddy.position, basePad.position);
      return actions;
    }

    const aimPoint = {
      x: nearestEnemy.position.x,
      y: nearestEnemy.position.y + AIM_HEIGHT_OFFSET,
      z: nearestEnemy.position.z,
    };
    actions.aim = aimAt(aimPoint);

    const dist = horizontalDistance(buddy.position, nearestEnemy.position);
    if (dist > 8) {
      actions.move = moveToward(buddy.position, nearestEnemy.position);
    } else {
      // Hold ground near base.
      actions.move = moveToward(buddy.position, basePad.position);
    }

    if (dist < 16 && buddy.fireCooldown <= 0) {
      actions.fire = true;
    }

    return actions;
  }

  private findOwnBaseOrPad(
    state: MatchState,
    teamId: number,
    _level: unknown
  ): (PadEntity | BaseEntity) | null {
    for (const entity of Object.values(state.entities)) {
      if (isPad(entity) && entity.teamId === teamId) return entity;
    }
    for (const entity of Object.values(state.entities)) {
      if (isBase(entity) && entity.teamId === teamId) return entity;
    }
    return null;
  }

  private findNearestEnemyNearBase(
    state: MatchState,
    basePos: { x: number; y: number; z: number },
    teamId: number
  ): BuddyEntity | null {
    let nearest: BuddyEntity | null = null;
    let nearestDist = ENEMY_BASE_RADIUS;
    for (const entity of Object.values(state.entities)) {
      if (!isBuddy(entity) || entity.teamId === teamId) continue;
      if (entity.state === 'dead' || !entity.active) continue;
      const dist = horizontalDistance(basePos, entity.position);
      if (dist < nearestDist) {
        nearest = entity;
        nearestDist = dist;
      }
    }
    return nearest;
  }
}

function distanceScore(dist: number, max: number): number {
  if (max <= 0) return 0;
  return Math.max(0, Math.min(1, 1 - dist / max));
}
