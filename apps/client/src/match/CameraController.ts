import * as THREE from 'three';

export interface CameraTarget {
  position: THREE.Vector3;
  forward: THREE.Vector3;
}

export interface CameraControllerOptions {
  /**
   * Distance behind the target.
   */
  distance?: number;
  /**
   * Vertical offset above the target.
   */
  height?: number;
  /**
   * How quickly the camera catches up to the target position (0-1).
   */
  smoothing?: number;
}

/**
 * Third-person over-the-shoulder camera that follows the local player's
 * active buddy.
 *
 * Remake decision: the vertical slice uses a third-person camera rather than
 * the original split-screen top-down view.  This improves visibility on a
 * single full-screen client while keeping the action readable.
 */
export class CameraController {
  readonly camera: THREE.PerspectiveCamera;

  private distance: number;
  private height: number;
  private smoothing: number;
  private currentPosition = new THREE.Vector3();
  private currentLookAt = new THREE.Vector3();
  private activeTarget: CameraTarget | null = null;
  private initialized = false;

  constructor(camera: THREE.PerspectiveCamera, options: CameraControllerOptions = {}) {
    this.camera = camera;
    this.distance = options.distance ?? 10;
    this.height = options.height ?? 5;
    this.smoothing = options.smoothing ?? 0.12;

    // Place the camera at a sensible default before any target is assigned.
    this.camera.position.set(0, this.height, -this.distance);
    this.camera.lookAt(0, 0, 0);
    this.currentPosition.copy(this.camera.position);
    this.currentLookAt.set(0, 0, 0);
  }

  /**
   * Switch the camera to follow a new target (e.g. after switching buddies).
   */
  setTarget(target: CameraTarget): void {
    this.activeTarget = target;
    if (!this.initialized) {
      const desiredPosition = this.computeDesiredPosition(target);
      this.currentPosition.copy(desiredPosition);
      this.currentLookAt.copy(target.position);
      this.camera.position.copy(this.currentPosition);
      this.camera.lookAt(this.currentLookAt);
      this.initialized = true;
    }
  }

  clearTarget(): void {
    this.activeTarget = null;
  }

  /**
   * Called once per frame to smoothly follow the current target.
   *
   * Optionally pass an updated target for the current frame.
   */
  update(updatedTarget?: CameraTarget): void {
    const target = updatedTarget ?? this.activeTarget;
    if (!target) return;

    const desiredPosition = this.computeDesiredPosition(target);
    const desiredLookAt = target.position.clone().add(target.forward.clone().multiplyScalar(3));

    this.currentPosition.lerp(desiredPosition, this.smoothing);
    this.currentLookAt.lerp(desiredLookAt, this.smoothing);

    this.camera.position.copy(this.currentPosition);
    this.camera.lookAt(this.currentLookAt);
  }

  private computeDesiredPosition(target: CameraTarget): THREE.Vector3 {
    // Place the camera behind and above the target based on its forward vector.
    const flatForward = target.forward.clone();
    flatForward.y = 0;
    if (flatForward.lengthSq() < 0.001) {
      flatForward.set(0, 0, 1);
    }
    flatForward.normalize();

    return target.position
      .clone()
      .sub(flatForward.multiplyScalar(this.distance))
      .add(new THREE.Vector3(0, this.height, 0));
  }
}
