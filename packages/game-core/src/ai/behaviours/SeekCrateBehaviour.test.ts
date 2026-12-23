import { describe, it, expect } from 'vitest';
import { SeekCrateBehaviour } from './SeekCrateBehaviour.js';
import {
  makeEmptyState,
  makeTeam,
  addBuddy,
  addCrate,
  makeLevel,
} from '../test-helpers.js';
import { OPPONENT_PERSONALITY } from '../types.js';
import type { TeamId } from '../../types.js';

const behaviour = new SeekCrateBehaviour();

function makeCtx(teamId: TeamId = 0 as TeamId, isComputerTeam = true) {
  return {
    teamId,
    isComputerTeam,
    personality: OPPONENT_PERSONALITY,
    activeUnitId: undefined,
    disconnected: false,
  };
}

describe('SeekCrateBehaviour', () => {
  it('evaluates to zero when the buddy is carrying a crate', () => {
    const state = makeEmptyState();
    state.teams[0] = makeTeam(0);
    const buddy = addBuddy(state, 0, null, { x: 0, y: 0, z: 0 });
    const crate = addCrate(state, { x: 2, y: 0, z: 0 });
    buddy.carriedCrateId = crate.id;

    const score = behaviour.evaluate(buddy, state, makeLevel(), makeCtx());
    expect(score).toBe(0);
  });

  it('moves toward the nearest crate', () => {
    const state = makeEmptyState();
    state.teams[0] = makeTeam(0);
    const buddy = addBuddy(state, 0, null, { x: 0, y: 0, z: 0 });
    addCrate(state, { x: 10, y: 0, z: 0 });

    const actions = behaviour.execute(buddy, state, makeLevel(), makeCtx());
    expect(actions.move.x).toBeGreaterThan(0.9);
    expect(actions.move.y).toBe(0);
  });

  it('requests interaction when close to a crate', () => {
    const state = makeEmptyState();
    state.teams[0] = makeTeam(0);
    const buddy = addBuddy(state, 0, null, { x: 0, y: 0, z: 0 });
    addCrate(state, { x: 1, y: 0, z: 0 });

    const actions = behaviour.execute(buddy, state, makeLevel(), makeCtx());
    expect(actions.interact).toBe(true);
  });

  it('ignores crates outside sensor radius', () => {
    const state = makeEmptyState();
    state.teams[0] = makeTeam(0);
    const buddy = addBuddy(state, 0, null, { x: 0, y: 0, z: 0 });
    addCrate(state, { x: 100, y: 0, z: 0 });

    const actions = behaviour.execute(buddy, state, makeLevel(), makeCtx());
    expect(actions.move.x).toBe(0);
    expect(actions.move.y).toBe(0);
  });
});
