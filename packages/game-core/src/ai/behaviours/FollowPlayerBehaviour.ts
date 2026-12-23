import type { BuddyEntity, MatchState } from '../../state.js';
import { emptyInputActions } from '../../commands.js';
import type { InputActions } from '../../commands.js';
import type { AiBehaviour, AiThinkContext } from '../types.js';
import { horizontalDistance, moveToward } from '../helpers.js';

const FOLLOW_RADIUS = 12;
const LOOSE_FOLLOW_RADIUS = 22;

export class FollowPlayerBehaviour implements AiBehaviour {
  readonly name = 'follow_player';

  evaluate(
    buddy: BuddyEntity,
    state: MatchState,
    _level: unknown,
    ctx: AiThinkContext
  ): number {
    if (ctx.isComputerTeam) return 0; // Only AI teammates follow human players.
    if (!ctx.activeUnitId) return 0;
    if (buddy.carriedCrateId) return 0;

    const leader = state.entities[ctx.activeUnitId];
    if (!leader || !leader.active) return 0;

    const dist = horizontalDistance(buddy.position, leader.position);
    if (dist < FOLLOW_RADIUS) return 5; // Already close; low priority.
    return 15 + ctx.personality.followHumanBias * distanceScore(dist, LOOSE_FOLLOW_RADIUS);
  }

  execute(
    buddy: BuddyEntity,
    state: MatchState,
    _level: unknown,
    ctx: AiThinkContext
  ): InputActions {
    const actions = emptyInputActions();
    if (!ctx.activeUnitId) return actions;

    const leader = state.entities[ctx.activeUnitId];
    if (!leader || !leader.active) return actions;

    // Follow slightly behind and to the side of the leader.
    const offset = {
      x: leader.position.x - leader.velocity.x * 0.3 + 2,
      y: leader.position.y,
      z: leader.position.z - leader.velocity.z * 0.3 + 2,
    };

    actions.move = moveToward(buddy.position, offset);
    return actions;
  }
}

function distanceScore(dist: number, max: number): number {
  if (max <= 0) return 0;
  return Math.max(0, Math.min(1, 1 - dist / max));
}
