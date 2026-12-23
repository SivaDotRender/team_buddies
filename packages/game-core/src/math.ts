/**
 * Deterministic math utilities for the game simulation.
 *
 * All simulation math must live in this file or be derived from these primitives
 * so that `MatchSimulation` stays deterministic across runs for the same seed.
 */

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface Vec2 {
  x: number;
  y: number;
}

export const ZERO_VEC3: Vec3 = { x: 0, y: 0, z: 0 };

export function addVec3(a: Vec3, b: Vec3): Vec3 {
  return { x: a.x + b.x, y: a.y + b.y, z: a.z + b.z };
}

export function subVec3(a: Vec3, b: Vec3): Vec3 {
  return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z };
}

export function scaleVec3(v: Vec3, s: number): Vec3 {
  return { x: v.x * s, y: v.y * s, z: v.z * s };
}

export function lengthVec3(v: Vec3): number {
  return Math.sqrt(v.x * v.x + v.y * v.y + v.z * v.z);
}

export function normalizeVec3(v: Vec3): Vec3 {
  const len = lengthVec3(v);
  if (len === 0) return { ...ZERO_VEC3 };
  return scaleVec3(v, 1 / len);
}

export function distanceVec3(a: Vec3, b: Vec3): number {
  return lengthVec3(subVec3(a, b));
}

export function addVec2(a: Vec2, b: Vec2): Vec2 {
  return { x: a.x + b.x, y: a.y + b.y };
}

export function subVec2(a: Vec2, b: Vec2): Vec2 {
  return { x: a.x - b.x, y: a.y - b.y };
}

export function scaleVec2(v: Vec2, s: number): Vec2 {
  return { x: v.x * s, y: v.y * s };
}

export function lengthVec2(v: Vec2): number {
  return Math.sqrt(v.x * v.x + v.y * v.y);
}

export function normalizeVec2(v: Vec2): Vec2 {
  const len = lengthVec2(v);
  if (len === 0) return { x: 0, y: 0 };
  return scaleVec2(v, 1 / len);
}

export function distanceVec2(a: Vec2, b: Vec2): number {
  return lengthVec2(subVec2(a, b));
}

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

/**
 * Deterministic xoroshiro128+ pseudo-random number generator.
 * Uses 64-bit state split into two 32-bit halves.
 */
export class Rng {
  private s0: number;
  private s1: number;

  constructor(seed: number) {
    // Seed mixing to avoid all-zero state
    let z = seed >>> 0;
    z = (z + 0x9e3779b9) | 0;
    z ^= z >>> 16;
    z = Math.imul(z, 0x21f0aaad);
    z ^= z >>> 15;
    z = Math.imul(z, 0x735a2d97);
    z ^= z >>> 15;
    this.s0 = z >>> 0;

    z = (z + 0x9e3779b9) | 0;
    z ^= z >>> 16;
    z = Math.imul(z, 0x21f0aaad);
    z ^= z >>> 15;
    z = Math.imul(z, 0x735a2d97);
    z ^= z >>> 15;
    this.s1 = z >>> 0;
  }

  /**
   * Returns a 32-bit unsigned integer.
   */
  nextUint32(): number {
    const s0 = this.s0 >>> 0;
    let s1 = this.s1 >>> 0;
    const result = ((s0 + s1) >>> 0);
    s1 ^= s0;
    this.s0 = ((s0 << 26) | (s0 >>> 6)) ^ s1 ^ (s1 << 9);
    this.s1 = (s1 << 13) | (s1 >>> 19);
    return result;
  }

  /**
   * Returns a float in [0, 1).
   */
  nextFloat(): number {
    return this.nextUint32() / 4294967296;
  }

  /**
   * Returns an integer in [min, max).
   */
  nextInt(min: number, max: number): number {
    return Math.floor(min + this.nextFloat() * (max - min));
  }

  /**
   * Returns true with probability `p` in [0, 1].
   */
  nextBool(p = 0.5): boolean {
    return this.nextFloat() < p;
  }
}

/**
 * Fixed timestep accumulator. Returns how many whole ticks should be simulated
 * for a given frame `dtMs`.
 */
export class FixedTimestep {
  private accumulator = 0;
  readonly tickMs: number;

  constructor(tickHz: number) {
    this.tickMs = 1000 / tickHz;
  }

  add(dtMs: number): number {
    this.accumulator += dtMs;
    const ticks = Math.floor(this.accumulator / this.tickMs);
    this.accumulator -= ticks * this.tickMs;
    return ticks;
  }
}

/**
 * Hash a string into a 32-bit unsigned integer. Deterministic.
 */
export function hashString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
