import { describe, it, expect } from 'vitest';
import { DefendBaseBehaviour } from './DefendBaseBehaviour.js';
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

const behaviour = new DefendBaseBehaviour();

function makeCtx(teamId: TeamId = 0 as TeamId) {
  return {
    teamId,
    isComputerTeam: true,
    personality: OPPONENT_PERSONALITY,
    activeUnitId: undefined,
    disconnected: false,
  };
}

describe('DefendBaseBehaviour', () => {
  it('ignores when no enemies are near the base', () => {
    const state = makeEmptyState();
    state.teams[0] = makeTeam(0);
    const buddy = addBuddy(state, 0, null, { x: 0, y: 0, z: 0 });
    addPad(state, 0, { x: 0, y: 0, z: 0 });

    const score = behaviour.evaluate(buddy, state, makeLevel(), makeCtx());
    expect(score).toBe(0);
  });

  it('fires at enemies approaching the pad', () => {
    const state = makeEmptyState();
    state.teams[0] = makeTeam(0);
    state.teams[1] = makeTeam(1, { isComputer: true, playerId: null });
    const defender = addBuddy(state, 0, null, { x: 0, y: 0, z: 0 });
    defender.heldToyId = 'w_pistol';
    defender.fireCooldown = 0;
    addPad(state, 0, { x: 0, y: 0, z: 0 });
    addBuddy(state, 1, null, { x: 5, y: 0, z: 0 });

    const ctx = makeCtx(0);
    ctx.personality.defendBaseBias = 80;
    const actions = behaviour.execute(defender, state, makeLevel(), ctx);
    expect(actions.fire).toBe(true);
    expect(actions.aim.x).toBeCloseTo(5, 1);
  });

  it('does not trigger while carrying a crate', () => {
    const state = makeEmptyState();
    state.teams[0] = makeTeam(0);
    state.teams[1] = makeTeam(1, { isComputer: true, playerId: null });
    const defender = addBuddy(state, 0, null, { x: 0, y: 0, z: 0 });
    const crate = addCrate(state, { x: 0, y: 0, z: 0 });
    defender.carriedCrateId = crate.id;
    addPad(state, 0, { x: 0, y: 0, z: 0 });
    addBuddy(state, 1, null, { x: 5, y: 0, z: 0 });

    const score = behaviour.evaluate(defender, state, makeLevel(), makeCtx());
    expect(score).toBe(0);
  });
});
