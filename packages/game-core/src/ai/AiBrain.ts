import type { BuddyEntity, MatchState } from '../state.js';
import type { LevelData } from '../registry/worldRegistry.js';
import type { InputActions } from '../commands.js';
import { emptyInputActions } from '../commands.js';
import type { AiBehaviour, AiMemory, AiPersonality, AiThinkContext } from './types.js';
import {
  SeekCrateBehaviour,
  ReturnToPadBehaviour,
  AttackNearestEnemyBehaviour,
  DefendBaseBehaviour,
  FollowPlayerBehaviour,
} from './behaviours/index.js';

const BEHAVIOUR_SWITCH_HYSTERESIS = 10;

export class AiBrain {
  private behaviours: AiBehaviour[];
  private memories = new Map<string, AiMemory>();

  constructor(_difficulty: unknown, personality: AiPersonality) {
    void _difficulty;
    void personality; // currently unused; reserved for future tuning
    this.behaviours = [
      new ReturnToPadBehaviour(),
      new AttackNearestEnemyBehaviour(),
      new SeekCrateBehaviour(),
      new DefendBaseBehaviour(),
      new FollowPlayerBehaviour(),
    ];
  }

  think(
    buddy: BuddyEntity,
    state: MatchState,
    level: LevelData,
    ctx: AiThinkContext
  ): InputActions {
    const memory = this.getMemory(buddy.id);

    // Evaluate every behaviour and pick the highest-scoring one.
    let best: { behaviour: AiBehaviour; score: number } | null = null;
    for (const behaviour of this.behaviours) {
      const score = behaviour.evaluate(buddy, state, level, ctx);
      if (!best || score > best.score) {
        best = { behaviour, score };
      }
    }

    // Hysteresis: keep the current behaviour unless another is meaningfully
    // better. This reduces rapid flickering between similar choices.
    if (memory.currentBehaviour && best) {
      const current = this.behaviours.find((b) => b.name === memory.currentBehaviour);
      if (current) {
        const currentScore = current.evaluate(buddy, state, level, ctx);
        if (
          currentScore >= best.score - BEHAVIOUR_SWITCH_HYSTERESIS &&
          current.name !== best.behaviour.name
        ) {
          best = { behaviour: current, score: currentScore };
        }
      }
    }

    if (!best || best.score <= 0) {
      memory.currentBehaviour = null;
      return emptyInputActions();
    }

    memory.currentBehaviour = best.behaviour.name;
    return best.behaviour.execute(buddy, state, level, ctx);
  }

  private getMemory(unitId: string): AiMemory {
    let memory = this.memories.get(unitId);
    if (!memory) {
      memory = { currentBehaviour: null, currentTargetId: null };
      this.memories.set(unitId, memory);
    }
    return memory;
  }
}
