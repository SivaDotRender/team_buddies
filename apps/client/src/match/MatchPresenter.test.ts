import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import type { MatchSnapshot } from '@team-buddies/game-protocol';
import { MatchScene } from './MatchScene.js';
import { MatchPresenter } from './MatchPresenter.js';

function snapshot(overrides: Partial<MatchSnapshot> = {}): MatchSnapshot {
  return {
    type: 'match_snapshot',
    tick: 1,
    elapsedMs: 16,
    teams: {
      '0': { id: 0, score: 0, kills: 0, deaths: 0, eliminated: false },
    },
    entities: [],
    ...overrides,
  };
}

describe('MatchPresenter', () => {
  let scene: MatchScene;
  let presenter: MatchPresenter;

  beforeEach(() => {
    scene = new MatchScene(document.createElement('div'), { headless: true });
    presenter = new MatchPresenter(scene);
  });

  afterEach(() => {
    scene.destroy();
  });

  it('interpolates remote entities between two snapshots', () => {
    presenter.applySnapshot(
      snapshot({
        tick: 1,
        elapsedMs: 0,
        entities: [
          {
            id: 'crate-1',
            kind: 'crate',
            position: { x: 0, y: 0, z: 0 },
            velocity: { x: 0, y: 0, z: 0 },
            health: 10,
          },
        ],
      })
    );

    presenter.applySnapshot(
      snapshot({
        tick: 2,
        elapsedMs: 50,
        entities: [
          {
            id: 'crate-1',
            kind: 'crate',
            position: { x: 10, y: 0, z: 0 },
            velocity: { x: 0, y: 0, z: 0 },
            health: 10,
          },
        ],
      })
    );

    presenter.update(25); // half-way between elapsed 0 and 50
    const pos = scene.getLocalTargetPosition();
    expect(pos).toBeNull(); // crate is not local target

    const crateMesh = scene['entityMeshes'].get('crate-1');
    expect(crateMesh).toBeDefined();
    expect(crateMesh!.position.x).toBeCloseTo(5, 0);
  });

  it('predicts local buddy movement from input', () => {
    presenter.setControlledUnit('buddy-1');

    presenter.applySnapshot(
      snapshot({
        tick: 1,
        elapsedMs: 0,
        entities: [
          {
            id: 'buddy-1',
            kind: 'buddy',
            teamId: 0,
            position: { x: 0, y: 0, z: 0 },
            velocity: { x: 0, y: 0, z: 0 },
            health: 100,
          },
        ],
      })
    );

    presenter.applyLocalInput({
      frame: 2,
      timeMs: 16,
      actions: {
        moveX: 1,
        moveZ: 0,
        aimX: 0,
        aimY: 0,
        aimZ: 0,
        fire: false,
        jump: false,
        interact: false,
        breakUse: false,
        switchBuddy: false,
      },
    });

    presenter.update(16);
    const pos = scene.getLocalTargetPosition();
    expect(pos).not.toBeNull();
    expect(pos!.x).toBeGreaterThan(0);
  });

  it('reconciles local prediction when the server snapshot diverges', () => {
    presenter.setControlledUnit('buddy-1');

    presenter.applySnapshot(
      snapshot({
        tick: 1,
        elapsedMs: 0,
        entities: [
          {
            id: 'buddy-1',
            kind: 'buddy',
            teamId: 0,
            position: { x: 0, y: 0, z: 0 },
            velocity: { x: 0, y: 0, z: 0 },
            health: 100,
          },
        ],
      })
    );

    // Apply a few local inputs before the next snapshot.
    for (let i = 0; i < 5; i++) {
      presenter.applyLocalInput({
        frame: 2 + i,
        timeMs: 16 + i * 16,
        actions: {
          moveX: 1,
          moveZ: 0,
          aimX: 0,
          aimY: 0,
          aimZ: 0,
          fire: false,
          jump: false,
          interact: false,
          breakUse: false,
          switchBuddy: false,
        },
      });
    }

    // Server says the buddy is actually at x=10 (large divergence).
    // The snapshot tick is later than all generated inputs, so there are no
    // unprocessed inputs to replay after snapping back.
    presenter.applySnapshot(
      snapshot({
        tick: 10,
        elapsedMs: 160,
        entities: [
          {
            id: 'buddy-1',
            kind: 'buddy',
            teamId: 0,
            position: { x: 10, y: 0, z: 0 },
            velocity: { x: 0, y: 0, z: 0 },
            health: 100,
          },
        ],
      })
    );

    presenter.update(60);
    const pos = scene.getLocalTargetPosition();
    expect(pos).not.toBeNull();
    expect(pos!.x).toBeCloseTo(10, 0);
  });

  it('tracks predicted health and cooldown via helpers', () => {
    presenter.setControlledUnit('buddy-1');
    presenter.applySnapshot(
      snapshot({
        entities: [
          {
            id: 'buddy-1',
            kind: 'buddy',
            teamId: 0,
            position: { x: 0, y: 0, z: 0 },
            velocity: { x: 0, y: 0, z: 0 },
            health: 80,
          },
        ],
      })
    );

    expect(presenter.getPredictedHealth()).toBe(80);
    expect(presenter.getPredictedFireCooldown()).toBe(0);
  });
});
