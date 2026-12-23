import type { SessionState, MatchSnapshot, MatchEvent, MatchConfig } from '@team-buddies/game-protocol';
import type { GameClient } from '../network/GameClient.js';
import { InputSampler } from '../input/InputSampler.js';
import { MatchScene } from './MatchScene.js';
import { CameraController } from './CameraController.js';
import { MatchPresenter } from './MatchPresenter.js';
import { HudScreen } from './HudScreen.js';
import { ResultsScreen } from './ResultsScreen.js';
import type { PendingInput } from './types.js';
import * as THREE from 'three';

export interface MatchScreenOptions {
  matchId: string;
  lockedConfig: MatchConfig;
  session: SessionState;
}

interface ChatEntry {
  playerId: string;
  text: string;
  timestamp: number;
}

/**
 * Top-level match screen that wires rendering, camera, input, prediction,
 * HUD, and match events together.
 */
export class MatchScreen {
  private container: HTMLElement;
  private client: GameClient;
  private session: SessionState;
  private scene: MatchScene;
  private cameraController: CameraController;
  private presenter: MatchPresenter;
  private hud: HudScreen;
  private input: InputSampler;
  private results: ResultsScreen | null = null;
  private lastResults: import('@team-buddies/game-protocol').MatchResultsData | null = null;
  private chat: ChatEntry[] = [];

  private localUnitId: string | null = null;
  private predictedFrame = 0;
  private rafId: number | null = null;
  private eventListeners: Array<{ type: string; handler: EventListener }> = [];
  private focusHandler: () => void;
  private disposed = false;

  constructor(
    container: HTMLElement,
    client: GameClient,
    options: MatchScreenOptions
  ) {
    this.container = container;
    this.client = client;
    this.session = options.session;

    // Ensure the match container can receive keyboard focus.
    this.container.tabIndex = 0;
    this.container.dataset.testid = 'match-screen';
    this.container.style.outline = 'none';
    this.container.style.maxWidth = '100vw';
    this.container.style.width = '100%';
    this.container.style.height = '100vh';
    this.container.style.margin = '0';
    this.container.style.padding = '0';
    this.container.focus();
    this.focusHandler = () => this.container.focus();
    this.container.addEventListener('click', this.focusHandler);

    this.scene = new MatchScene(container, { headless: false });
    this.scene.loadMap(options.lockedConfig);

    this.cameraController = new CameraController(this.scene.camera, {
      distance: 9,
      height: 6,
      smoothing: 0.12,
    });

    this.presenter = new MatchPresenter(this.scene);
    this.hud = new HudScreen(container);
    this.input = new InputSampler({ target: container });

    this.attachListeners();

    void client.joinMatchRoom(options.matchId).catch((err: unknown) => {
      console.error('Failed to join match room:', err);
      this.hud.showEvent('Failed to join match');
    });

    this.scheduleFrame();
  }

  destroy(): void {
    this.disposed = true;
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    for (const { type, handler } of this.eventListeners) {
      this.client.removeEventListener(type, handler);
    }
    this.results?.destroy();
    this.hud.destroy();
    this.input.destroy();
    this.scene.destroy();
    this.container.removeEventListener('click', this.focusHandler);
  }

  private attachListeners(): void {
    const snapshotHandler = (e: Event) => {
      const snapshot = (e as CustomEvent<MatchSnapshot>).detail;
      this.presenter.applySnapshot(snapshot);
      this.resolveLocalUnit(snapshot);
      this.updateHud(snapshot);
    };

    const eventHandler = (e: Event) => {
      const event = (e as CustomEvent<MatchEvent>).detail;
      this.handleMatchEvent(event);
    };

    const endedHandler = (e: Event) => {
      const ended = (e as CustomEvent<
        import('@team-buddies/game-protocol').MatchEnded
      >).detail;
      this.showResults(ended.results);
    };

    const disconnectedHandler = () => {
      this.hud.showEvent('Disconnected from match');
    };

    const sessionHandler = () => {
      const session = this.client.session;
      if (!session) return;
      this.session = session;
      this.updateResultsHostState();
    };

    this.client.addEventListener('matchSnapshot', snapshotHandler);
    this.client.addEventListener('matchEvent', eventHandler);
    this.client.addEventListener('matchEnded', endedHandler);
    this.client.addEventListener('disconnected', disconnectedHandler);
    this.client.addEventListener('session', sessionHandler);

    this.eventListeners.push(
      { type: 'matchSnapshot', handler: snapshotHandler },
      { type: 'matchEvent', handler: eventHandler },
      { type: 'matchEnded', handler: endedHandler },
      { type: 'disconnected', handler: disconnectedHandler },
      { type: 'session', handler: sessionHandler }
    );
  }

  private updateResultsHostState(): void {
    if (!this.results || !this.lastResults) return;
    const isHost = this.client.playerId === this.session.hostPlayerId;
    const actions = this.container.querySelector<HTMLElement>('[data-testid="results-actions"]');
    if (!actions) return;

    // If the local player has become host (e.g., original host disconnected
    // mid-match), swap the waiting message for host controls.
    const alreadyHasButtons = actions.querySelector('[data-testid="rematch-button"]') !== null;
    if (isHost && !alreadyHasButtons) {
      this.results.destroy();
      this.results = null;
      this.showResults(this.lastResults);
    }
  }

  private scheduleFrame(): void {
    this.rafId = requestAnimationFrame((t) => this.frame(t));
  }

  private frame(timeMs: number): void {
    if (this.disposed) return;

    if (this.localUnitId) {
      this.predictedFrame++;
      const input = this.input.sample(this.predictedFrame, this.localUnitId);

      if (this.predictedFrame % 3 === 0) {
        this.client.sendInput({
          frame: this.predictedFrame,
          unitId: this.localUnitId,
          actions: input.actions,
        });
      }

      const pending: PendingInput = {
        frame: this.predictedFrame,
        timeMs,
        actions: input.actions,
      };
      this.presenter.applyLocalInput(pending);
    }

    this.presenter.update(timeMs);

    // Update camera to follow the local predicted buddy.
    const targetPos = this.scene.getLocalTargetPosition();
    if (targetPos) {
      const fwd = this.computeForward();
      this.cameraController.update({ position: targetPos, forward: fwd });
    }

    this.scheduleFrame();
  }

  private resolveLocalUnit(snapshot: MatchSnapshot): void {
    if (this.localUnitId) return;

    const localPlayer = this.session.players.find((p) => p.id === this.client.playerId);
    const teamId = localPlayer?.teamId ?? 0;
    const buddy = snapshot.entities.find(
      (e) => e.kind === 'buddy' && e.teamId === teamId
    );
    if (buddy) {
      this.localUnitId = buddy.id;
      this.presenter.setControlledUnit(buddy.id);
      this.cameraController.setTarget({
        position: new THREE.Vector3(buddy.position.x, buddy.position.y, buddy.position.z),
        forward: new THREE.Vector3(0, 0, 1),
      });
    }
  }

  private computeForward(): THREE.Vector3 {
    const pos = this.presenter.getAuthoritativePosition(this.localUnitId ?? '');
    // Use the local buddy's velocity as the facing direction; otherwise look north.
    const velocity = pos
      ? this.scene.getLocalTargetPosition()?.sub(new THREE.Vector3(pos.x, pos.y, pos.z))
      : null;

    if (velocity && velocity.lengthSq() > 0.001) {
      velocity.y = 0;
      velocity.normalize();
    } else {
      velocity?.set(0, 0, 1);
    }
    return velocity ?? new THREE.Vector3(0, 0, 1);
  }

  private updateHud(snapshot: MatchSnapshot): void {
    const localPlayer = this.session.players.find((p) => p.id === this.client.playerId);
    const localTeamId = localPlayer?.teamId ?? 0;

    this.hud.update({
      snapshot,
      localTeamId,
      localUnitId: this.localUnitId,
      health: this.presenter.getPredictedHealth(),
      cooldown: this.presenter.getPredictedFireCooldown(),
      chat: this.chat,
    });
  }

  private handleMatchEvent(event: MatchEvent): void {
    switch (event.type) {
      case 'entity_spawned':
        this.hud.showEvent(`Spawned ${(event.payload as { kind: string }).kind}`);
        break;
      case 'entity_destroyed': {
        const payload = event.payload as { reason?: string; entityId?: string };
        this.hud.showEvent(`Destroyed ${payload.reason ?? 'entity'}`);
        break;
      }
      case 'damage_dealt': {
        const payload = event.payload as { targetId: string; amount: number; lethal?: boolean };
        const lethal = payload.lethal ? ' (lethal)' : '';
        this.hud.showEvent(`Damage: ${payload.targetId.slice(0, 8)} -${payload.amount}${lethal}`);
        break;
      }
      case 'recipe_built': {
        const payload = event.payload as { toyId: string };
        this.hud.showEvent(`Built ${payload.toyId}`);
        break;
      }
      case 'score_changed': {
        const payload = event.payload as { teamId: number; total: number; reason: string };
        this.hud.showEvent(`Score: ${this.teamColorName(payload.teamId)} now ${payload.total}`);
        break;
      }
      default:
        console.log('[match event]', event);
    }
  }

  private showResults(results: import('@team-buddies/game-protocol').MatchResultsData): void {
    if (this.results) return;
    this.lastResults = results;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }

    const isHost = this.client.playerId === this.session.hostPlayerId;
    this.results = new ResultsScreen(this.container, results, isHost, {
      onRematch: () => this.client.requestRematch('rematch'),
      onReturn: () => this.client.requestRematch('return_to_lobby'),
    });
  }

  private teamColorName(teamId: number): string {
    return (['Red', 'Blue', 'Green', 'Yellow'][teamId] ?? 'Team');
  }
}
