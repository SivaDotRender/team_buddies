/**
 * Shared value types used across game-core and re-exported for protocol use.
 */

export type EntityId = string;
export type PlayerId = string;
export type TeamId = 0 | 1 | 2 | 3;
export type TeamColor = 'red' | 'blue' | 'green' | 'yellow';
export type ToyId = string;
export type RecipeSetId = string;
export type WorldId = string;
export type MapId = string;
export type BattleType = 'deathmatch' | 'domination' | 'capture' | 'bombball';

/**
 * The six standard pile shapes on a 2×2 pad.
 */
export type PileShape =
  | 'one' // 1 crate
  | 'two_side' // 2 side by side
  | 'two_stack' // 2 stacked
  | 'four_flat' // 4 flat
  | 'four_wall' // 4 as a wall
  | 'eight_cube'; // 8 cube

export const PILE_SHAPES: PileShape[] = [
  'one',
  'two_side',
  'two_stack',
  'four_flat',
  'four_wall',
  'eight_cube',
];

/**
 * Crate kind. Red crates build the normal toy; one blue crate in a pile
 * upgrades the whole pile to the mega toy.
 */
export type CrateKind = 'red' | 'blue';

export type CrateState = 'falling' | 'landed' | 'carried' | 'stacked';

export type BuddyState = 'idle' | 'walking' | 'carrying' | 'aiming' | 'dead';

export type AiDifficulty = 'easy' | 'normal';

export interface MatchConfig {
  worldId: WorldId;
  mapId: MapId;
  battleType: BattleType;
  recipeSetId: RecipeSetId;
  padSize: 2 | 3;
  matchLimit: { kind: 'time' | 'score'; value: number };
  computerTeams: number;
  computerDifficulty: AiDifficulty;
  radarVisible: boolean;
  statsVisible: boolean;
}
