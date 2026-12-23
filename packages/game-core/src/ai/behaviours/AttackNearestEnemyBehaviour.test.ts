import { describe, it, expect } from 'vitest';
import { AttackNearestEnemyBehaviour } from './AttackNearestEnemyBehaviour.js';
import {
  makeEmptyState,
  makeTeam,
  addBuddy,
  addBase,
  makeLevel,
} from '../test-helpers.js';
import { OPPONENT_PERSONALITY } from '../types.js';
import type { TeamId } from '../../types.js';

const behaviour = new AttackNearestEnemyBehaviour();

function makeCtx(teamId: TeamId = 0 as TeamId) {
  return {
    teamId,
    isComputerTeam: true,
    personality: OPPONENT_PERSONALITY,
    activeUnitId: undefined,
    disconnected: false,
  };
}

describe('AttackNearestEnemyBehaviour', () => {
  it('does nothing when no enemies are visible', () => {
    const state = makeEmptyState();
    state.teams[0] = makeTeam(0);
    const buddy = addBuddy(state, 0, null, { x: 0, y: 0, z: 0 });

    const actions = behaviour.execute(buddy, state, makeLevel(), makeCtx());
    expect(actions.move.x).toBe(0);
    expect(actions.move.y).toBe(0);
    expect(actions.fire).toBe(false);
  });

  it('aims and moves toward a nearby enemy', () => {
    const state = makeEmptyState();
    state.teams[0] = makeTeam(0);
    state.teams[1] = makeTeam(1, { isComputer: true, playerId: null });
    const buddy = addBuddy(state, 0, null, { x: 0, y: 0, z: 0 });
    const enemy = addBuddy(state, 1, null, { x: 10, y: 0, z: 0 });

    const actions = behaviour.execute(buddy, state, makeLevel(), makeCtx());
    expect(actions.aim.x).toBeCloseTo(enemy.position.x, 1);
    expect(actions.move.x).toBeGreaterThan(0);
  });

  it('fires when an enemy is within weapon range and cooldown allows', () => {
    const state = makeEmptyState();
    state.teams[0] = makeTeam(0);
    state.teams[1] = makeTeam(1, { isComputer: true, playerId: null });
    const buddy = addBuddy(state, 0, null, { x: 0, y: 0, z: 0 });
    buddy.heldToyId = 'w_pistol';
    buddy.fireCooldown = 0;
    addBuddy(state, 1, null, { x: 8, y: 0, z: 0 });

    const actions = behaviour.execute(buddy, state, makeLevel(), makeCtx());
    expect(actions.fire).toBe(true);
  });

  it('does not fire while on cooldown', () => {
    const state = makeEmptyState();
    state.teams[0] = makeTeam(0);
    state.teams[1] = makeTeam(1, { isComputer: true, playerId: null });
    const buddy = addBuddy(state, 0, null, { x: 0, y: 0, z: 0 });
    buddy.heldToyId = 'w_pistol';
    buddy.fireCooldown = 1;
    addBuddy(state, 1, null, { x: 8, y: 0, z: 0 });

    const actions = behaviour.execute(buddy, state, makeLevel(), makeCtx());
    expect(actions.fire).toBe(false);
  });

  it('can target enemy bases when heavily armed', () => {
    const state = makeEmptyState();
    state.teams[0] = makeTeam(0);
    state.teams[1] = makeTeam(1, { isComputer: true, playerId: null });
    const buddy = addBuddy(state, 0, null, { x: 0, y: 0, z: 0 });
    buddy.heldToyId = 'w_rocket';
    addBase(state, 1, { x: 15, y: 0, z: 0 });

    const ctx = makeCtx(0);
    ctx.personality.huntBaseBias = 80;
    const actions = behaviour.execute(buddy, state, makeLevel(), ctx);
    expect(actions.aim.x).toBeCloseTo(15, 1);
    expect(actions.move.x).toBeGreaterThan(0);
  });
});
