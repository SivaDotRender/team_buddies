import type { Rng } from '../math.js';
import type { TeamId, PlayerId, EntityId } from '../types.js';
import type { BuddyEntity, MatchState } from '../state.js';
import type { LevelData } from '../registry/worldRegistry.js';
import type { InputActions } from '../commands.js';

/**
 * Personality biases tune how aggressively an AI team pursues each goal.
 * Higher values make the behaviour more likely to be picked by the brain.
 */
export interface AiPersonality {
  followHumanBias: number;
  crateBias: number;
  combatBias: number;
  defendBaseBias: number;
  huntBaseBias: number;
}

/**
 * Default personality for computer-controlled teammates of a human player.
 */
export const TEAM_MATE_PERSONALITY: AiPersonality = {
  followHumanBias: 80,
  crateBias: 70,
  combatBias: 60,
  defendBaseBias: 40,
  huntBaseBias: 10,
};

/**
 * Default personality for full computer teams (opponents) or disconnected
 * human teams.
 */
export const OPPONENT_PERSONALITY: AiPersonality = {
  followHumanBias: 0,
  crateBias: 80,
  combatBias: 70,
  defendBaseBias: 30,
  huntBaseBias: 55,
};

export interface AiThinkContext {
  teamId: TeamId;
  /** True when the whole team is driven by AI (computer or disconnected). */
  isComputerTeam: boolean;
  personality: AiPersonality;
  /** The human-player controlled buddy, if any. Other team buddies are AI teammates. */
  activeUnitId: EntityId | undefined;
  /** True if the team's human player is temporarily/permanently disconnected. */
  disconnected: boolean;
}

/**
 * Composable AI behaviour. Each behaviour evaluates how urgently it should
 * run and, when selected, produces the input actions needed to execute it.
 */
export interface AiBehaviour {
  readonly name: string;
  evaluate(
    buddy: BuddyEntity,
    state: MatchState,
    level: LevelData,
    ctx: AiThinkContext
  ): number;
  execute(
    buddy: BuddyEntity,
    state: MatchState,
    level: LevelData,
    ctx: AiThinkContext
  ): InputActions;
}

export interface AiMemory {
  currentBehaviour: string | null;
  currentTargetId: EntityId | null;
}

export interface AiCommand {
  unitId: EntityId;
  playerId: PlayerId;
  actions: InputActions;
}

/**
 * Context passed to helper functions that need randomness.
 * Every AI decision that uses randomness must use the simulation RNG
 * so replays stay deterministic.
 */
export interface AiRngContext {
  rng: Rng;
}
