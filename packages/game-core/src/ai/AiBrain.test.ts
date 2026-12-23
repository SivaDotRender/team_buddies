import { describe, it, expect } from 'vitest';
import { AiBrain } from './AiBrain.js';
import {
  makeEmptyState,
  makeTeam,
  addBuddy,
  addCrate,
  addPad,
  makeLevel,
} from './test-helpers.js';
import { OPPONENT_PERSONALITY, TEAM_MATE_PERSONALITY } from './types.js';
import type { TeamId } from '../types.js';

function makeCtx(teamId: TeamId = 0 as TeamId, activeUnitId?: string) {
  return {
    teamId,
    isComputerTeam: true,
    personality: OPPONENT_PERSONALITY,
    activeUnitId,
    disconnected: false,
  };
}

describe('AiBrain', () => {
  it('returns empty actions when there is nothing to do', () => {
    const state = makeEmptyState();
    state.teams[0] = makeTeam(0);
    const buddy = addBuddy(state, 0, null, { x: 0, y: 0, z: 0 });
    const brain = new AiBrain('normal', OPPONENT_PERSONALITY);

    const actions = brain.think(buddy, state, makeLevel(), makeCtx());
    expect(actions.move.x).toBe(0);
    expect(actions.move.y).toBe(0);
    expect(actions.fire).toBe(false);
    expect(actions.interact).toBe(false);
  });

  it('prioritises returning to pad over other behaviours', () => {
    const state = makeEmptyState();
    state.teams[0] = makeTeam(0);
    const buddy = addBuddy(state, 0, null, { x: 0, y: 0, z: 0 });
    const crate = addCrate(state, { x: 0, y: 0, z: 0 });
    buddy.carriedCrateId = crate.id;
    addPad(state, 0, { x: 5, y: 0, z: 0 });
    // Enemy nearby would normally trigger combat.
    addBuddy(state, 1, null, { x: 2, y: 0, z: 0 });

    const brain = new AiBrain('normal', OPPONENT_PERSONALITY);
    const actions = brain.think(buddy, state, makeLevel(), makeCtx());
    expect(actions.move.x).toBeGreaterThan(0);
  });

  it('lets AI teammates follow the human leader', () => {
    const state = makeEmptyState();
    state.teams[0] = makeTeam(0);
    const leader = addBuddy(state, 0, 'p1', { x: 20, y: 0, z: 0 });
    const follower = addBuddy(state, 0, 'p1', { x: 0, y: 0, z: 0 });

    const brain = new AiBrain('normal', TEAM_MATE_PERSONALITY);
    const ctx = {
      teamId: 0 as TeamId,
      isComputerTeam: false,
      personality: TEAM_MATE_PERSONALITY,
      activeUnitId: leader.id,
      disconnected: false,
    };
    const actions = brain.think(follower, state, makeLevel(), ctx);
    expect(actions.move.x).toBeGreaterThan(0);
  });

  it('returns to combat when a crate is nearby but no enemy is close', () => {
    const state = makeEmptyState();
    state.teams[0] = makeTeam(0);
    const buddy = addBuddy(state, 0, null, { x: 0, y: 0, z: 0 });
    addCrate(state, { x: 8, y: 0, z: 0 });

    const brain = new AiBrain('normal', OPPONENT_PERSONALITY);
    const actions = brain.think(buddy, state, makeLevel(), makeCtx());
    expect(actions.move.x).toBeGreaterThan(0);
  });
});
