import type { MatchSnapshot, EntitySnapshot } from '@team-buddies/game-protocol';
import type { Vec3 } from '@team-buddies/game-core';
import { MatchScene } from './MatchScene.js';
import type { PredictedState, PendingInput, RenderEntity } from './types.js';

const TICK_MS = 1000 / 60;
const MAX_SNAPSHOT_AGE_MS = 500;
const RECONCILE_DISTANCE = 1.5;
const BUDDY_SPEED_TILES_PER_SEC = 7;

/**
 * Bridges authoritative server snapshots with the Three.js scene.
 *
 * Responsibilities:
 * - Keep the last two snapshots for remote entity interpolation.
 * - Predict movement for the local player's controlled buddy.
 * - Reconcile predicted state against the server snapshot when it diverges.
 * - Drive the MatchScene with interpolated/predicted entity poses.
 */
export class MatchPresenter {
  readonly scene: MatchScene;

  private localUnitId: string | null = null;
  private prevSnapshot: MatchSnapshot | null = null;
  private nextSnapshot: MatchSnapshot | null = null;
  private predictedState: PredictedState | null = null;
  private inputHistory: PendingInput[] = [];
  private lastProcessedTick = -1;
  private renderTimeMs = 0;

  constructor(scene: MatchScene) {
    this.scene = scene;
  }

  /**
   * Assign the entity the local player controls.
   */
  setControlledUnit(unitId: string): void {
    this.localUnitId = unitId;
    this.scene.setLocalTarget(unitId);
  }

  /**
   * Process an authoritative server snapshot.  Snapshots are buffered for
   * interpolation and used to reconcile local prediction.
   */
  applySnapshot(snapshot: MatchSnapshot): void {
    if (snapshot.tick <= this.lastProcessedTick) return;

    this.prevSnapshot = this.nextSnapshot;
    this.nextSnapshot = snapshot;
    this.lastProcessedTick = snapshot.tick;

    if (this.localUnitId) {
      this.reconcile(snapshot);
    }
  }

  /**
   * Apply local input to the predicted buddy and store it for later replay.
   * Call this every frame (60 Hz) for the controlled unit.
   */
  applyLocalInput(input: PendingInput): void {
    if (!this.localUnitId) return;

    this.inputHistory.push(input);

    if (!this.predictedState) {
      // First local input: initialise predicted state from the latest snapshot
      // if available, otherwise from the scene target position.
      const pos = this.latestAuthoritativePosition(this.localUnitId) ?? { x: 0, y: 0, z: 0 };
      this.predictedState = {
        unitId: this.localUnitId,
        position: { ...pos },
        velocity: { x: 0, y: 0, z: 0 },
        fireCooldown: 0,
        health: 100,
      };
    }

    this.stepPrediction(this.predictedState, input.actions, TICK_MS / 1000);
  }

  /**
   * Render one frame.  Remote entities are interpolated between the last two
   * snapshots; the local entity is drawn from prediction.
   */
  update(renderTimeMs: number): void {
    this.renderTimeMs = renderTimeMs;

    const snapshot = this.nextSnapshot;
    if (!snapshot) return;

    // Discard snapshots that are too old to be useful.
    if (this.prevSnapshot && renderTimeMs - this.prevSnapshot.elapsedMs > MAX_SNAPSHOT_AGE_MS) {
      this.prevSnapshot = null;
    }

    const renderEntities: Array<{
      id: string;
      kind: RenderEntity['kind'];
      position: Vec3;
      velocity: Vec3;
      health: number;
      teamId?: number;
    }> = [];

    for (const entity of snapshot.entities) {
      let position = entity.position;
      let velocity = entity.velocity;

      // Local predicted entity is rendered from prediction, not interpolation.
      if (this.localUnitId && entity.id === this.localUnitId && this.predictedState) {
        position = { ...this.predictedState.position };
        velocity = { ...this.predictedState.velocity };
      } else if (this.prevSnapshot && this.nextSnapshot) {
        const prevEntity = this.findEntity(this.prevSnapshot, entity.id);
        const nextEntity = this.findEntity(this.nextSnapshot, entity.id);
        if (prevEntity && nextEntity) {
          const t = this.computeInterpolator(this.prevSnapshot.elapsedMs, this.nextSnapshot.elapsedMs);
          position = lerpVec3(prevEntity.position, nextEntity.position, t);
          velocity = lerpVec3(prevEntity.velocity, nextEntity.velocity, t);
        }
      }

      renderEntities.push({
        id: entity.id,
        kind: entity.kind as RenderEntity['kind'],
        position,
        velocity,
        health: entity.health,
        teamId: entity.teamId,
      });
    }

    // Add any entities present in the previous snapshot that may have been
    // removed in the latest snapshot (dying animation placeholder).
    if (this.prevSnapshot) {
      for (const entity of this.prevSnapshot.entities) {
        if (!snapshot.entities.some((e) => e.id === entity.id)) {
          // No longer authoritative; remove mesh next frame.
          this.scene.removeEntity(entity.id);
        }
      }
    }

    for (const entity of renderEntities) {
      this.scene.updateEntity(entity);
    }

    this.scene.render();
  }

  getPredictedHealth(): number {
    return this.predictedState?.health ?? this.latestAuthoritativeHealth(this.localUnitId ?? '') ?? 100;
  }

  getPredictedFireCooldown(): number {
    return this.predictedState?.fireCooldown ?? 0;
  }

  /**
   * Get the latest authoritative position for a given entity from buffered
   * snapshots.
   */
  getAuthoritativePosition(unitId: string): Vec3 | null {
    return this.latestAuthoritativePosition(unitId);
  }

  private reconcile(snapshot: MatchSnapshot): void {
    const serverEntity = snapshot.entities.find((e) => e.id === this.localUnitId);
    if (!serverEntity || !this.predictedState) return;

    const dx = this.predictedState.position.x - serverEntity.position.x;
    const dy = this.predictedState.position.y - serverEntity.position.y;
    const dz = this.predictedState.position.z - serverEntity.position.z;
    const distance = Math.sqrt(dx * dx + dy * dy + dz * dz);

    if (distance > RECONCILE_DISTANCE) {
      // Snap to the authoritative state and replay unprocessed inputs.
      this.predictedState.position = { ...serverEntity.position };
      this.predictedState.velocity = { ...serverEntity.velocity };
      this.predictedState.health = serverEntity.health;

      // Inputs from before this snapshot are now redundant.
      this.inputHistory = this.inputHistory.filter((i) => i.frame > snapshot.tick);
      for (const input of this.inputHistory) {
        this.stepPrediction(this.predictedState, input.actions, TICK_MS / 1000);
      }
    }
  }

  private stepPrediction(
    state: PredictedState,
    actions: PendingInput['actions'],
    dtSeconds: number
  ): void {
    // Movement.
    const speed = BUDDY_SPEED_TILES_PER_SEC;
    const moveLen = Math.hypot(actions.moveX, actions.moveZ);
    if (moveLen > 0.01) {
      state.velocity.x = (actions.moveX / moveLen) * speed;
      state.velocity.z = (actions.moveZ / moveLen) * speed;
    } else {
      state.velocity.x = 0;
      state.velocity.z = 0;
    }

    // Jump.
    if (actions.jump && state.position.y <= 0.01) {
      state.velocity.y = 8;
    }

    // Gravity.
    state.velocity.y += -9.8 * dtSeconds;

    // Integrate.
    state.position.x += state.velocity.x * dtSeconds;
    state.position.y += state.velocity.y * dtSeconds;
    state.position.z += state.velocity.z * dtSeconds;

    // Ground clamp.
    if (state.position.y <= 0) {
      state.position.y = 0;
      state.velocity.y = Math.max(0, state.velocity.y);
    }

    // Fire cooldown.
    if (actions.fire && state.fireCooldown <= 0) {
      state.fireCooldown = 0.2; // placeholder pistol cooldown
    }
    state.fireCooldown = Math.max(0, state.fireCooldown - dtSeconds);
  }

  private latestAuthoritativePosition(unitId: string): Vec3 | null {
    const snapshot = this.nextSnapshot ?? this.prevSnapshot;
    const entity = snapshot?.entities.find((e) => e.id === unitId);
    return entity ? { ...entity.position } : null;
  }

  private latestAuthoritativeHealth(unitId: string): number | null {
    const snapshot = this.nextSnapshot ?? this.prevSnapshot;
    const entity = snapshot?.entities.find((e) => e.id === unitId);
    return entity?.health ?? null;
  }

  private findEntity(snapshot: MatchSnapshot, id: string): EntitySnapshot | undefined {
    return snapshot.entities.find((e) => e.id === id);
  }

  private computeInterpolator(prevElapsedMs: number, nextElapsedMs: number): number {
    if (nextElapsedMs <= prevElapsedMs) return 1;
    const t = (this.renderTimeMs - prevElapsedMs) / (nextElapsedMs - prevElapsedMs);
    return Math.max(0, Math.min(1, t));
  }
}

function lerpVec3(a: Vec3, b: Vec3, t: number): Vec3 {
  return {
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
    z: a.z + (b.z - a.z) * t,
  };
}
