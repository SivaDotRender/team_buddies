import { describe, it, expect } from 'vitest';
import { FollowPlayerBehaviour } from './FollowPlayerBehaviour.js';
import {
  makeEmptyState,
  makeTeam,
  addBuddy,
  addCrate,
  makeLevel,
} from '../test-helpers.js';
import { TEAM_MATE_PERSONALITY } from '../types.js';
import type { TeamId } from '../../types.js';

const behaviour = new FollowPlayerBehaviour();

function makeCtx(teamId: TeamId = 0 as TeamId, activeUnitId: string | undefined = undefined) {
  return {
    teamId,
    isComputerTeam: false,
    personality: TEAM_MATE_PERSONALITY,
    activeUnitId,
    disconnected: false,
  };
}

describe('FollowPlayerBehaviour', () => {
  it('does nothing for computer teams', () => {
    const state = makeEmptyState();
    state.teams[0] = makeTeam(0);
    const buddy = addBuddy(state, 0, null, { x: 0, y: 0, z: 0 });

    const score = behaviour.evaluate(buddy, state, makeLevel(), makeCtx(0 as TeamId, 'leader'));
    expect(score).toBe(0);
  });

  it('follows the human-controlled buddy when far away', () => {
    const state = makeEmptyState();
    const leader = addBuddy(state, 0, 'p1', { x: 20, y: 0, z: 0 });
    const follower = addBuddy(state, 0, 'p1', { x: 0, y: 0, z: 0 });

    const actions = behaviour.execute(
      follower,
      state,
      makeLevel(),
      makeCtx(0 as TeamId, leader.id)
    );
    expect(actions.move.x).toBeGreaterThan(0);
  });

  it('has low priority when already close to the leader', () => {
    const state = makeEmptyState();
    const leader = addBuddy(state, 0, 'p1', { x: 2, y: 0, z: 0 });
    const follower = addBuddy(state, 0, 'p1', { x: 0, y: 0, z: 0 });

    const score = behaviour.evaluate(follower, state, makeLevel(), makeCtx(0 as TeamId, leader.id));
    expect(score).toBeLessThan(20);
  });

  it('does not run while carrying a crate', () => {
    const state = makeEmptyState();
    const leader = addBuddy(state, 0, 'p1', { x: 20, y: 0, z: 0 });
    const follower = addBuddy(state, 0, 'p1', { x: 0, y: 0, z: 0 });
    const crate = addCrate(state, { x: 0, y: 0, z: 0 });
    follower.carriedCrateId = crate.id;

    const score = behaviour.evaluate(follower, state, makeLevel(), makeCtx(0 as TeamId, leader.id));
    expect(score).toBe(0);
  });
});
