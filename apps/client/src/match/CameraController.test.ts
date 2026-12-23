import { describe, it, expect, beforeEach } from 'vitest';
import * as THREE from 'three';
import { CameraController } from './CameraController.js';

describe('CameraController', () => {
  let camera: THREE.PerspectiveCamera;
  let controller: CameraController;

  beforeEach(() => {
    camera = new THREE.PerspectiveCamera(60, 1, 0.1, 100);
    controller = new CameraController(camera, { distance: 8, height: 5 });
  });

  it('starts at the default camera position', () => {
    expect(camera.position.length()).toBeGreaterThan(0);
  });

  it('positions the camera behind and above the target', () => {
    const position = new THREE.Vector3(10, 0, 10);
    const forward = new THREE.Vector3(0, 0, 1);
    controller.setTarget({ position, forward });

    // Should be near the desired initial position (target - distance * forward + height).
    expect(camera.position.x).toBeCloseTo(10, 0);
    expect(camera.position.z).toBeCloseTo(2, 0);
    expect(camera.position.y).toBeCloseTo(5, 0);
  });

  it('smoothly tracks a moving target', () => {
    const position = new THREE.Vector3(0, 0, 0);
    const forward = new THREE.Vector3(0, 0, 1);
    controller.setTarget({ position, forward });

    const newPosition = new THREE.Vector3(10, 0, 0);
    controller.update({ position: newPosition, forward });

    // After one frame with smoothing the camera should have moved toward the
    // new target but not snapped exactly to it.
    expect(camera.position.x).toBeGreaterThan(0);
    expect(camera.position.x).toBeLessThan(10);
  });

  it('switches target without snapping the camera', () => {
    const p1 = new THREE.Vector3(0, 0, 0);
    const p2 = new THREE.Vector3(20, 0, 0);
    const forward = new THREE.Vector3(0, 0, 1);

    controller.setTarget({ position: p1, forward });
    const before = camera.position.clone();

    controller.setTarget({ position: p2, forward });
    controller.update();

    expect(camera.position.x).toBeGreaterThan(before.x);
    expect(camera.position.x).toBeLessThan(20);
  });
});
