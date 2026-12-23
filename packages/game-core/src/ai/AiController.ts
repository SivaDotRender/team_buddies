import type { TeamId, AiDifficulty } from '../types.js';
import type { BuddyEntity, MatchState } from '../state.js';
import type { LevelData } from '../registry/worldRegistry.js';
import type { InputActions } from '../commands.js';
import { AiBrain } from './AiBrain.js';
import type { AiPersonality, AiThinkContext } from './types.js';
import { OPPONENT_PERSONALITY, TEAM_MATE_PERSONALITY } from './types.js';

export class AiController {
  private teamId: TeamId;
  private brain: AiBrain;

  constructor(
    teamId: TeamId,
    difficulty: AiDifficulty,
    options: { isComputerTeam?: boolean; personality?: AiPersonality } = {}
  ) {
    this.teamId = teamId;
    const fallbackPersonality =
      (options.isComputerTeam ?? true) ? OPPONENT_PERSONALITY : TEAM_MATE_PERSONALITY;
    const personality = options.personality ?? fallbackPersonality;
    this.brain = new AiBrain(difficulty, personality);
  }

  think(
    buddy: BuddyEntity,
    state: MatchState,
    level: LevelData,
    ctx: AiThinkContext
  ): InputActions {
    return this.brain.think(buddy, state, level, ctx);
  }

  getTeamId(): TeamId {
    return this.teamId;
  }
}
