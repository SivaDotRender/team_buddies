import type { Vec3 } from '../math.js';
import type { WorldId, MapId, BattleType, TeamId, CrateKind } from '../types.js';

export interface SpawnPoint {
  teamId: TeamId;
  position: Vec3;
}

export interface BaseZone {
  teamId: TeamId;
  position: Vec3;
  radius: number;
}

export interface CrateZone {
  id: string;
  position: Vec3;
  radius: number;
  /** Max crates waiting in the zone at one time. */
  maxCrates: number;
  /** Interval between drops in seconds. Placeholder. */
  interval: number;
  /** Crate kind mix: red/blue probability. */
  kind: CrateKind;
}

export interface LevelData {
  id: MapId;
  worldId: WorldId;
  name: string;
  bounds: { min: Vec3; max: Vec3 };
  spawnPoints: SpawnPoint[];
  baseZones: BaseZone[];
  crateZones: CrateZone[];
  supportedBattleTypes: BattleType[];
  maxTeams: number;
  /** Ground plane Y for this map. */
  groundY: number;
  /** Scene asset path for client rendering. */
  scenePath: string;
  /** Collision source path (may be null until CL2 format is solved). */
  collisionPath: string | null;
}

export interface WorldDef {
  id: WorldId;
  name: string;
  maps: Record<MapId, LevelData>;
}

function v3(x: number, y: number, z: number): Vec3 {
  return { x, y, z };
}

/**
 * Hand-authored placeholder level for the vertical slice.
 *
 * This is a stand-in for the original `Battle Hill` map while the asset
 * pipeline is being developed. All coordinates are in tiles.
 */
export const ParkBattleHill: LevelData = {
  id: 'battle-hill',
  worldId: 'park',
  name: 'Battle Hill',
  bounds: { min: v3(-64, 0, -64), max: v3(64, 32, 64) },
  spawnPoints: [
    { teamId: 0, position: v3(-40, 0, -40) },
    { teamId: 1, position: v3(40, 0, -40) },
    { teamId: 2, position: v3(-40, 0, 40) },
    { teamId: 3, position: v3(40, 0, 40) },
  ],
  baseZones: [
    { teamId: 0, position: v3(-40, 0, -40), radius: 8 },
    { teamId: 1, position: v3(40, 0, -40), radius: 8 },
    { teamId: 2, position: v3(-40, 0, 40), radius: 8 },
    { teamId: 3, position: v3(40, 0, 40), radius: 8 },
  ],
  crateZones: [
    { id: 'center', position: v3(0, 16, 0), radius: 6, maxCrates: 6, interval: 4, kind: 'red' },
    { id: 'blue-mega', position: v3(0, 20, 0), radius: 4, maxCrates: 2, interval: 12, kind: 'blue' },
  ],
  supportedBattleTypes: ['deathmatch'],
  maxTeams: 4,
  groundY: 0,
  scenePath: 'assets/converted/gltf/battle-hill.glb',
  collisionPath: null,
};

export const WorldRegistry: Record<WorldId, WorldDef> = {
  park: {
    id: 'park',
    name: 'Park',
    maps: {
      'battle-hill': ParkBattleHill,
    },
  },
};

export function getWorld(id: WorldId): WorldDef | undefined {
  return WorldRegistry[id];
}

export function getMap(worldId: WorldId, mapId: MapId): LevelData | undefined {
  return WorldRegistry[worldId]?.maps[mapId];
}

export function listWorldIds(): string[] {
  return Object.keys(WorldRegistry);
}
