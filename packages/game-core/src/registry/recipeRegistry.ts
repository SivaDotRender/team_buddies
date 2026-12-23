import type { RecipeSetId, PileShape, ToyId } from '../types.js';

export interface RecipeEntry {
  normal: ToyId;
  mega: ToyId;
}

export interface RecipeSet {
  id: RecipeSetId;
  name: string;
  piles: Record<PileShape, RecipeEntry>;
}

/**
 * Placeholder recipe sets for the vertical slice.
 *
 * In the original game these are stored in `N_BT_*.BIN` files on the disc.
 * The mapping here is hand-authored for the slice and labelled as a remake
 * decision (see `research/decisions.md`).
 */
export const RecipeRegistry: Record<RecipeSetId, RecipeSet> = {
  'park-area': {
    id: 'park-area',
    name: 'Park Area',
    piles: {
      one: { normal: 'w_pistol', mega: 'w_rifle' },
      two_side: { normal: 'w_rifle', mega: 'w_rocket' },
      two_stack: { normal: 'b_trooper', mega: 'b_trooper' },
      four_flat: { normal: 'w_rocket', mega: 'w_rocket' },
      four_wall: { normal: 'b_trooper', mega: 'b_trooper' },
      eight_cube: { normal: 'w_rocket', mega: 'w_rocket' },
    },
  },
  'all-flame-weapons': {
    id: 'all-flame-weapons',
    name: 'All Flame Weapons',
    piles: {
      one: { normal: 'w_rifle', mega: 'w_rocket' },
      two_side: { normal: 'w_rocket', mega: 'w_rocket' },
      two_stack: { normal: 'b_trooper', mega: 'b_trooper' },
      four_flat: { normal: 'w_rocket', mega: 'w_rocket' },
      four_wall: { normal: 'b_trooper', mega: 'b_trooper' },
      eight_cube: { normal: 'w_rocket', mega: 'w_rocket' },
    },
  },
};

export function getRecipeSet(id: RecipeSetId): RecipeSet | undefined {
  return RecipeRegistry[id];
}

export function resolveRecipe(
  recipeSet: RecipeSet,
  pileShape: PileShape,
  hasMega: boolean
): ToyId {
  const entry = recipeSet.piles[pileShape];
  return hasMega ? entry.mega : entry.normal;
}


