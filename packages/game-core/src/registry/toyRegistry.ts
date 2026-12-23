import type { ToyId } from '../types.js';

export type ToyClass = 'weapon' | 'buddy' | 'vehicle' | 'turret' | 'powerup';

export interface ToyDef {
  id: ToyId;
  name: string;
  class: ToyClass;
  /** Starting/max health if the toy spawns a unit. */
  health?: number;
  /** Weapon damage per shot. Placeholder until original stats are researched. */
  damage?: number;
  /** Weapon cooldown in seconds. Placeholder. */
  cooldown?: number;
  /** Projectile speed in tiles/second. Placeholder. */
  projectileSpeed?: number;
  /** Maximum ammo; -1 for infinite. Placeholder. */
  ammo?: number;
  /** Range in tiles. Placeholder. */
  range?: number;
  /** For buddies: movement speed in tiles/second. Placeholder. */
  speed?: number;
  /** Display/model id for client lookup. */
  modelId?: string;
}

/**
 * Placeholder toy definitions for the vertical slice.
 *
 * These values are tuned for a 60 Hz simulation and are explicitly
 * documented as placeholders until original weapon/class stats are extracted
 * from the PlayStation data (see `research/open-questions.md`).
 */
export const ToyRegistry: Record<ToyId, ToyDef> = {
  // Weapons
  'w_pistol': {
    id: 'w_pistol',
    name: 'Pistol',
    class: 'weapon',
    damage: 12,
    cooldown: 0.35,
    projectileSpeed: 24,
    ammo: -1,
    range: 18,
    modelId: 'pistol',
  },
  'w_rifle': {
    id: 'w_rifle',
    name: 'Rifle',
    class: 'weapon',
    damage: 8,
    cooldown: 0.12,
    projectileSpeed: 32,
    ammo: 60,
    range: 24,
    modelId: 'rifle',
  },
  'w_rocket': {
    id: 'w_rocket',
    name: 'Rocket Launcher',
    class: 'weapon',
    damage: 40,
    cooldown: 1.2,
    projectileSpeed: 14,
    ammo: 8,
    range: 20,
    modelId: 'rocket',
  },
  // Buddies
  'b_trooper': {
    id: 'b_trooper',
    name: 'Trooper',
    class: 'buddy',
    health: 100,
    speed: 7,
    modelId: 'buddy',
  },
  // Powerups / pickups
  'p_health': {
    id: 'p_health',
    name: 'Health',
    class: 'powerup',
    modelId: 'health',
  },
  'p_ammo': {
    id: 'p_ammo',
    name: 'Ammo',
    class: 'powerup',
    modelId: 'ammo',
  },
};

export function getToy(id: ToyId): ToyDef | undefined {
  return ToyRegistry[id];
}

export function getDefaultWeapon(): ToyDef {
  return ToyRegistry['w_pistol'];
}
