import { createBuddy, createCrate, createBase, createPad, createPowerUp } from '../entities.js';
import type { MatchState, TeamState } from '../state.js';
import type { TeamId, PlayerId } from '../types.js';
import { getMap } from '../registry/worldRegistry.js';
import type { LevelData } from '../registry/worldRegistry.js';

export function makeLevel(): LevelData {
  return getMap('park', 'battle-hill')!;
}

export function makeEmptyState(): MatchState {
  return {
    tick: 1,
    phase: { kind: 'running' },
    elapsedMs: 0,
    timeLimitMs: 0,
    battleType: 'deathmatch',
    entities: {},
    teams: {} as Record<TeamId, TeamState>,
    events: [],
    winnerTeamId: null,
    seed: 1,
  };
}

export function makeTeam(
  teamId: TeamId,
  options: Partial<TeamState> = {}
): TeamState {
  return {
    id: teamId,
    name: `Team ${teamId + 1}`,
    color: ['red', 'blue', 'green', 'yellow'][teamId],
    score: 0,
    kills: 0,
    deaths: 0,
    isComputer: false,
    playerId: null,
    active: true,
    ...options,
  };
}

export function addBuddy(
  state: MatchState,
  teamId: TeamId,
  playerId: PlayerId | null,
  position: { x: number; y: number; z: number }
) {
  const buddy = createBuddy(teamId, playerId, position);
  state.entities[buddy.id] = buddy;
  return buddy;
}

export function addCrate(
  state: MatchState,
  position: { x: number; y: number; z: number },
  kind: 'red' | 'blue' = 'red'
) {
  const crate = createCrate(kind, position);
  crate.state = 'landed';
  crate.velocity.y = 0;
  state.entities[crate.id] = crate;
  return crate;
}

export function addBase(
  state: MatchState,
  teamId: TeamId,
  position: { x: number; y: number; z: number }
) {
  const base = createBase(teamId, position);
  state.entities[base.id] = base;
  return base;
}

export function addPad(
  state: MatchState,
  teamId: TeamId,
  position: { x: number; y: number; z: number }
) {
  const pad = createPad(teamId, position);
  state.entities[pad.id] = pad;
  return pad;
}

export function addPowerUp(
  state: MatchState,
  toyId: string,
  position: { x: number; y: number; z: number }
) {
  const powerUp = createPowerUp(toyId, position);
  state.entities[powerUp.id] = powerUp;
  return powerUp;
}
