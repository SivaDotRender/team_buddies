import type { MatchConfig } from './types.js';
import { getMap } from './registry/worldRegistry.js';
import { getRecipeSet } from './registry/recipeRegistry.js';

export interface ValidationContext {
  /** Number of connected human players. */
  humanPlayerCount: number;
}

export interface ConfigValidationResult {
  valid: boolean;
  errors: string[];
}

export function validateMatchConfig(
  cfg: MatchConfig,
  ctx: ValidationContext
): ConfigValidationResult {
  const errors: string[] = [];

  const level = getMap(cfg.worldId, cfg.mapId);
  if (!level) {
    errors.push(`Unknown world/map: ${cfg.worldId}/${cfg.mapId}`);
    // Stop early because subsequent checks depend on the level.
    return { valid: false, errors };
  }

  if (!level.supportedBattleTypes.includes(cfg.battleType)) {
    errors.push(
      `Battle type ${cfg.battleType} is not supported on ${cfg.mapId}`
    );
  }

  const recipeSet = getRecipeSet(cfg.recipeSetId);
  if (!recipeSet) {
    errors.push(`Unknown recipe set: ${cfg.recipeSetId}`);
  }

  const totalTeams = ctx.humanPlayerCount + cfg.computerTeams;
  if (totalTeams < 2) {
    errors.push('At least two teams are required');
  }
  if (totalTeams > level.maxTeams) {
    errors.push(
      `Map ${cfg.mapId} supports at most ${level.maxTeams} teams, but ${totalTeams} were requested`
    );
  }

  if (cfg.padSize !== 2 && cfg.padSize !== 3) {
    errors.push('Pad size must be 2 or 3');
  }

  if (cfg.matchLimit.value <= 0) {
    errors.push('Match limit must be positive');
  }

  if (cfg.computerTeams < 0) {
    errors.push('Computer teams cannot be negative');
  }

  return { valid: errors.length === 0, errors };
}
