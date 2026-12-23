import type { BuddyEntity, MatchState, PadEntity } from '../../state.js';
import { isPad } from '../../entities.js';
import { emptyInputActions } from '../../commands.js';
import type { InputActions } from '../../commands.js';
import type { AiBehaviour, AiThinkContext } from '../types.js';
import { horizontalDistance, moveToward } from '../helpers.js';

const DROP_RADIUS = 1.0;

export class ReturnToPadBehaviour implements AiBehaviour {
  readonly name = 'return_to_pad';

  evaluate(
    buddy: BuddyEntity,
    _state: MatchState,
    _level: unknown,
    _ctx: AiThinkContext
  ): number {
    return buddy.carriedCrateId ? 100 : 0;
  }

  execute(
    buddy: BuddyEntity,
    state: MatchState,
    _level: unknown,
    _ctx: AiThinkContext
  ): InputActions {
    const actions = emptyInputActions();
    const pad = this.findOwnPad(state, buddy.teamId);
    if (!pad) return actions;

    actions.move = moveToward(buddy.position, pad.position);
    if (horizontalDistance(buddy.position, pad.position) < DROP_RADIUS) {
      actions.breakUse = true;
    }
    return actions;
  }

  private findOwnPad(state: MatchState, teamId: number): PadEntity | null {
    for (const entity of Object.values(state.entities)) {
      if (isPad(entity) && entity.teamId === teamId) {
        return entity;
      }
    }
    return null;
  }
}
