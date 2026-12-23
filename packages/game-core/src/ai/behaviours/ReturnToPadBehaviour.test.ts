import { describe, it, expect } from 'vitest';
import { ReturnToPadBehaviour } from './ReturnToPadBehaviour.js';
import {
  makeEmptyState,
  makeTeam,
  addBuddy,
  addPad,
  addCrate,
  makeLevel,
} from '../test-helpers.js';
import { OPPONENT_PERSONALITY } from '../types.js';
import type { TeamId } from '../../types.js';

const behaviour = new ReturnToPadBehaviour();

function makeCtx(teamId: TeamId = 0 as TeamId) {
  return {
    teamId,
    isComputerTeam: true,
    personality: OPPONENT_PERSONALITY,
    activeUnitId: undefined,
    disconnected: false,
  };
}

describe('ReturnToPadBehaviour', () => {
  it('has maximum priority when carrying a crate', () => {
    const state = makeEmptyState();
    state.teams[0] = makeTeam(0);
    const buddy = addBuddy(state, 0, null, { x: 0, y: 0, z: 0 });
    const crate = addCrate(state, { x: 0, y: 0, z: 0 });
    buddy.carriedCrateId = crate.id;

    const score = behaviour.evaluate(buddy, state, makeLevel(), makeCtx());
    expect(score).toBe(100);
  });

  it('does nothing when not carrying a crate', () => {
    const state = makeEmptyState();
    state.teams[0] = makeTeam(0);
    const buddy = addBuddy(state, 0, null, { x: 0, y: 0, z: 0 });
    addPad(state, 0, { x: 5, y: 0, z: 0 });

    const score = behaviour.evaluate(buddy, state, makeLevel(), makeCtx());
    expect(score).toBe(0);
  });

  it('moves toward the team pad and drops the crate nearby', () => {
    const state = makeEmptyState();
    state.teams[0] = makeTeam(0);
    const buddy = addBuddy(state, 0, null, { x: 0, y: 0, z: 0 });
    const crate = addCrate(state, { x: 0, y: 0, z: 0 });
    buddy.carriedCrateId = crate.id;
    addPad(state, 0, { x: 5, y: 0, z: 0 });

    const actions = behaviour.execute(buddy, state, makeLevel(), makeCtx());
    expect(actions.move.x).toBeGreaterThan(0);
    expect(actions.breakUse).toBe(false);
  });

  it('requests drop when close to the pad', () => {
    const state = makeEmptyState();
    state.teams[0] = makeTeam(0);
    const buddy = addBuddy(state, 0, null, { x: 0, y: 0, z: 0 });
    const crate = addCrate(state, { x: 0, y: 0, z: 0 });
    buddy.carriedCrateId = crate.id;
    addPad(state, 0, { x: 0.5, y: 0, z: 0 });

    const actions = behaviour.execute(buddy, state, makeLevel(), makeCtx());
    expect(actions.breakUse).toBe(true);
  });
});
