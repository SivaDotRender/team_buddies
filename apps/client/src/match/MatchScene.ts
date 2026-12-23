import * as THREE from 'three';
import { getMap } from '@team-buddies/game-core';
import type { MatchConfig } from '@team-buddies/game-protocol';
import type { RenderEntity } from './types.js';

export interface MatchSceneOptions {
  /**
   * When true, no WebGL renderer is created.  Useful for unit tests and
   * headless environments.
   */
  headless?: boolean;
}

const TEAM_COLORS: Record<string, number> = {
  red: 0xef4444,
  blue: 0x3b82f6,
  green: 0x22c55e,
  yellow: 0xeab308,
};

const NEUTRAL_CRATE_COLOR = 0x8b5cf6;

function teamColorName(teamId?: number): string {
  return (['red', 'blue', 'green', 'yellow'][teamId ?? 0] ?? 'red') as string;
}

/**
 * Manages the Three.js scene, camera, renderer, and lighting for the
 * match.  All geometry is placeholder/hand-authored for the vertical slice,
 * since the asset pipeline does not yet provide converted map models.
 */
export class MatchScene {
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  renderer: THREE.WebGLRenderer | null = null;

  private entityMeshes = new Map<string, THREE.Object3D>();
  private container: HTMLElement;
  private resizeHandler: () => void;
  private localTargetId: string | null = null;
  private headless: boolean;

  constructor(container: HTMLElement, options: MatchSceneOptions = {}) {
    this.container = container;
    this.headless = options.headless ?? false;

    this.camera = new THREE.PerspectiveCamera(
      60,
      this.width / this.height,
      0.1,
      500
    );
    this.camera.position.set(0, 10, -15);
    this.camera.lookAt(0, 0, 0);

    if (!this.headless) {
      this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
      this.renderer.setSize(this.width, this.height);
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      this.renderer.shadowMap.enabled = true;
      this.container.appendChild(this.renderer.domElement);
    }

    this.resizeHandler = () => this.onResize();
    window.addEventListener('resize', this.resizeHandler);
  }

  /**
   * Add map geometry for the configured world/map.  Because converted assets are
   * not yet available, we build a minimal placeholder scene from the level data
   * in `@team-buddies/game-core`.
   */
  loadMap(config: MatchConfig): void {
    const level = getMap(config.worldId, config.mapId);
    if (!level) return;

    // Sky / clear color.
    this.scene.background = new THREE.Color(0x87ceeb);

    // Lighting.
    const ambient = new THREE.AmbientLight(0xffffff, 0.55);
    this.scene.add(ambient);

    const sun = new THREE.DirectionalLight(0xffffff, 0.9);
    sun.position.set(50, 80, -30);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    this.scene.add(sun);

    // Ground plane covering the level bounds.
    const boundSize = Math.max(
      Math.abs(level.bounds.max.x - level.bounds.min.x),
      Math.abs(level.bounds.max.z - level.bounds.min.z)
    );
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(boundSize, boundSize),
      new THREE.MeshStandardMaterial({ color: 0x4ade80, roughness: 0.9 })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = level.groundY;
    ground.receiveShadow = true;
    this.scene.add(ground);

    // Team bases and pads.
    for (const zone of level.baseZones) {
      const base = new THREE.Mesh(
        new THREE.CylinderGeometry(zone.radius, zone.radius, 4, 24),
        new THREE.MeshStandardMaterial({
          color: TEAM_COLORS[teamColorName(zone.teamId)],
          roughness: 0.6,
        })
      );
      base.position.set(zone.position.x, level.groundY + 2, zone.position.z);
      base.castShadow = true;
      base.receiveShadow = true;
      this.scene.add(base);
    }

    // Crate zones drawn as subtle rings.
    for (const zone of level.crateZones) {
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(zone.radius - 0.3, zone.radius, 32),
        new THREE.MeshBasicMaterial({ color: 0xffa500, side: THREE.DoubleSide, transparent: true, opacity: 0.35 })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(zone.position.x, level.groundY + 0.05, zone.position.z);
      this.scene.add(ring);
    }
  }

  /**
   * Create or update a rendered mesh for an authoritative entity.
   */
  updateEntity(entity: RenderEntity): void {
    let mesh = this.entityMeshes.get(entity.id);
    if (!mesh) {
      mesh = this.createMesh(entity);
      this.entityMeshes.set(entity.id, mesh);
      this.scene.add(mesh);
    }

    mesh.position.set(entity.position.x, entity.position.y, entity.position.z);

    // Face movement direction when moving.
    const speed = Math.hypot(entity.velocity.x, entity.velocity.z);
    if (speed > 0.05) {
      const targetRotation = Math.atan2(entity.velocity.x, entity.velocity.z);
      // Simple smooth rotation; exact interpolation is handled by the presenter.
      const current = mesh.rotation.y;
      let delta = targetRotation - current;
      while (delta > Math.PI) delta -= Math.PI * 2;
      while (delta < -Math.PI) delta += Math.PI * 2;
      mesh.rotation.y = current + delta * 0.2;
    }
  }

  /**
   * Remove a rendered entity.
   */
  removeEntity(id: string): void {
    const mesh = this.entityMeshes.get(id);
    if (mesh) {
      this.scene.remove(mesh);
      mesh.traverse((child) => {
        if ((child as THREE.Mesh).geometry) {
          (child as THREE.Mesh).geometry.dispose();
        }
      });
    }
    this.entityMeshes.delete(id);
  }

  /**
   * Mark which entity the local player controls, so other systems can ask
   * for its transform.
   */
  setLocalTarget(unitId: string): void {
    this.localTargetId = unitId;
  }

  getLocalTargetPosition(): THREE.Vector3 | null {
    const mesh = this.localTargetId ? this.entityMeshes.get(this.localTargetId) : undefined;
    return mesh ? mesh.position.clone() : null;
  }

  /**
   * Render a single frame.
   */
  render(): void {
    if (this.renderer) {
      this.renderer.render(this.scene, this.camera);
    }
  }

  /**
   * Clean up the Three.js renderer and DOM elements.
   */
  destroy(): void {
    window.removeEventListener('resize', this.resizeHandler);
    if (this.renderer) {
      this.renderer.dispose();
      if (this.renderer.domElement.parentElement === this.container) {
        this.container.removeChild(this.renderer.domElement);
      }
    }
    for (const mesh of this.entityMeshes.values()) {
      mesh.traverse((child) => {
        if ((child as THREE.Mesh).geometry) {
          (child as THREE.Mesh).geometry.dispose();
        }
      });
    }
    this.entityMeshes.clear();
  }

  private get width(): number {
    return this.container.clientWidth || 640;
  }

  private get height(): number {
    return this.container.clientHeight || 480;
  }

  private onResize(): void {
    if (!this.renderer) return;
    this.camera.aspect = this.width / this.height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(this.width, this.height);
  }

  private createMesh(entity: RenderEntity): THREE.Object3D {
    const color = TEAM_COLORS[teamColorName(entity.teamId)] ?? NEUTRAL_CRATE_COLOR;

    switch (entity.kind) {
      case 'buddy': {
        const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.5 });
        const group = new THREE.Group();
        // Body capsule.
        const capsule = new THREE.Mesh(new THREE.CapsuleGeometry(0.4, 0.7, 4, 8), mat);
        capsule.position.y = 0.75;
        capsule.castShadow = true;
        group.add(capsule);
        // Small "weapon" indicator.
        const gun = new THREE.Mesh(
          new THREE.BoxGeometry(0.2, 0.2, 0.6),
          new THREE.MeshStandardMaterial({ color: 0x333333 })
        );
        gun.position.set(0.35, 0.8, 0.3);
        group.add(gun);
        return group;
      }
      case 'crate': {
        const crateColor = entity.teamId !== undefined ? color : NEUTRAL_CRATE_COLOR;
        const mesh = new THREE.Mesh(
          new THREE.BoxGeometry(0.9, 0.9, 0.9),
          new THREE.MeshStandardMaterial({ color: crateColor, roughness: 0.7 })
        );
        mesh.castShadow = true;
        mesh.position.y = 0.45;
        return mesh;
      }
      case 'projectile': {
        const mesh = new THREE.Mesh(
          new THREE.SphereGeometry(0.15, 8, 8),
          new THREE.MeshBasicMaterial({ color: 0xffcc00 })
        );
        return mesh;
      }
      case 'base': {
        const mesh = new THREE.Mesh(
          new THREE.CylinderGeometry(2.2, 2.5, entity.health > 0 ? 4 : 0.5, 24),
          new THREE.MeshStandardMaterial({ color, roughness: 0.6 })
        );
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.position.y = 2;
        return mesh;
      }
      case 'pad': {
        const mesh = new THREE.Mesh(
          new THREE.CylinderGeometry(1.5, 1.5, 0.1, 24),
          new THREE.MeshStandardMaterial({ color, transparent: true, opacity: 0.6 })
        );
        mesh.position.y = 0.05;
        return mesh;
      }
      case 'powerup': {
        const mesh = new THREE.Mesh(
          new THREE.BoxGeometry(0.4, 0.4, 0.4),
          new THREE.MeshStandardMaterial({ color: 0xffd700, emissive: 0xffd700, emissiveIntensity: 0.3 })
        );
        mesh.position.y = 0.2;
        return mesh;
      }
      default: {
        const mesh = new THREE.Mesh(
          new THREE.BoxGeometry(0.5, 0.5, 0.5),
          new THREE.MeshBasicMaterial({ color: 0xffffff })
        );
        return mesh;
      }
    }
  }
}
