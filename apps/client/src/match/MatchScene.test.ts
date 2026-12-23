import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { MatchScene } from './MatchScene.js';

describe('MatchScene', () => {
  let container: HTMLDivElement;
  let scene: MatchScene;

  beforeEach(() => {
    container = document.createElement('div');
    scene = new MatchScene(container, { headless: true });
  });

  afterEach(() => {
    scene.destroy();
  });

  it('loads a placeholder map without requiring external assets', () => {
    scene.loadMap({
      worldId: 'park',
      mapId: 'battle-hill',
      battleType: 'deathmatch',
      recipeSetId: 'park-area',
      padSize: 2,
      matchLimit: { kind: 'time', value: 300 },
      computerTeams: 1,
      computerDifficulty: 'normal',
      radarVisible: true,
      statsVisible: true,
    });

    // Ground plane + sun + ambient + base zones + crate zones.
    expect(scene.scene.children.length).toBeGreaterThan(0);
  });

  it('creates and updates entity meshes', () => {
    scene.updateEntity({
      id: 'buddy-1',
      kind: 'buddy',
      position: { x: 1, y: 0, z: 2 },
      velocity: { x: 0, y: 0, z: 0 },
      health: 100,
      teamId: 1,
      teamColor: 'blue',
    });

    const mesh = scene.scene.children.find((c) => c.uuid && scene['entityMeshes'].has('buddy-1'));
    expect(mesh).toBeDefined();
  });

  it('removes entity meshes by id', () => {
    scene.updateEntity({
      id: 'crate-1',
      kind: 'crate',
      position: { x: 0, y: 0, z: 0 },
      velocity: { x: 0, y: 0, z: 0 },
      health: 10,
    });
    expect(scene.scene.children.length).toBeGreaterThan(0);

    scene.removeEntity('crate-1');
    expect(scene.scene.children.some((c) => c.uuid && scene['entityMeshes'].has('crate-1'))).toBe(false);
  });

  it('can set and query a local target', () => {
    scene.setLocalTarget('buddy-local');
    scene.updateEntity({
      id: 'buddy-local',
      kind: 'buddy',
      position: { x: 5, y: 0, z: 5 },
      velocity: { x: 0, y: 0, z: 0 },
      health: 100,
      teamId: 0,
    });

    const pos = scene.getLocalTargetPosition();
    expect(pos).not.toBeNull();
    expect(pos!.x).toBe(5);
    expect(pos!.z).toBe(5);
  });
});
