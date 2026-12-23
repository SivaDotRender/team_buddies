import type { Vec2, Vec3 } from '../math.js';
import { normalizeVec2 } from '../math.js';

export function horizontalDistance(a: Vec3, b: Vec3): number {
  const dx = a.x - b.x;
  const dz = a.z - b.z;
  return Math.sqrt(dx * dx + dz * dz);
}

export function moveToward(from: Vec3, to: Vec3): Vec2 {
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  const len = Math.sqrt(dx * dx + dz * dz);
  if (len < 0.01) return { x: 0, y: 0 };
  return normalizeVec2({ x: dx, y: dz });
}

export function moveAway(from: Vec3, to: Vec3): Vec2 {
  const move = moveToward(from, to);
  return { x: -move.x, y: -move.y };
}

export function aimAt(target: Vec3): Vec3 {
  return { x: target.x, y: target.y, z: target.z };
}

/**
 * Clamp a value to [0, 1].
 */
export function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

/**
 * Convert a distance into a 0-1 desirability score, where 0 distance = 1.
 */
export function distanceScore(distance: number, maxDistance: number): number {
  if (maxDistance <= 0) return 0;
  return clamp01(1 - distance / maxDistance);
}
