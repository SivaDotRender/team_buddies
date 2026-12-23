import type { EntityId, TeamId, ToyId, PileShape } from './types.js';

/**
 * Authoritative match events emitted by the simulation each tick.
 *
 * Events are reliable and ordered; clients should play effects/sounds in
 * response to events rather than inferring them from state deltas.
 */
export type MatchEvent =
  | EntitySpawnedEvent
  | EntityDestroyedEvent
  | DamageDealtEvent
  | CratePickedUpEvent
  | CrateDroppedEvent
  | CrateStackedEvent
  | RecipeBuiltEvent
  | ScoreChangedEvent
  | MatchEndedEvent;

export interface EntitySpawnedEvent {
  type: 'entity_spawned';
  tick: number;
  entityId: EntityId;
  kind: string;
  teamId?: TeamId;
}

export interface EntityDestroyedEvent {
  type: 'entity_destroyed';
  tick: number;
  entityId: EntityId;
  reason: string;
}

export interface DamageDealtEvent {
  type: 'damage_dealt';
  tick: number;
  sourceId: EntityId;
  targetId: EntityId;
  amount: number;
  remainingHealth: number;
}

export interface CratePickedUpEvent {
  type: 'crate_picked_up';
  tick: number;
  crateId: EntityId;
  unitId: EntityId;
}

export interface CrateDroppedEvent {
  type: 'crate_dropped';
  tick: number;
  crateId: EntityId;
  unitId: EntityId;
}

export interface CrateStackedEvent {
  type: 'crate_stacked';
  tick: number;
  crateId: EntityId;
  padId: EntityId;
}

export interface RecipeBuiltEvent {
  type: 'recipe_built';
  tick: number;
  padId: EntityId;
  pileShape: PileShape;
  toyId: ToyId;
  isMega: boolean;
}

export interface ScoreChangedEvent {
  type: 'score_changed';
  tick: number;
  teamId: TeamId;
  score: number;
  reason: string;
}

export interface MatchEndedEvent {
  type: 'match_ended';
  tick: number;
  reason: 'elimination' | 'time_limit' | 'score_limit';
  winnerTeamId: TeamId | null;
  results: MatchResults;
}

export type MatchEndResult = MatchEndedEvent;

export interface MatchResults {
  durationMs: number;
  teamResults: Array<{
    teamId: TeamId;
    score: number;
    kills: number;
    deaths: number;
    survivors: number;
  }>;
}
