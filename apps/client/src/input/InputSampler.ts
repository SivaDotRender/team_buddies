import type { PlayerInput, PileShape } from '@team-buddies/game-protocol';

export interface InputSamplerOptions {
  /**
   * DOM element that receives keyboard focus.  Defaults to `window`.
   */
  target?: HTMLElement | Window;
}

const PILE_SHAPE_KEYS: Record<string, PileShape | undefined> = {
  Digit1: 'one',
  Digit2: 'two_side',
  Digit3: 'two_stack',
  Digit4: 'four_flat',
  Digit5: 'four_wall',
  Digit6: 'eight_cube',
};

/**
 * Samples keyboard and mouse events and produces a protocol-shaped
 * `PlayerInput` packet each time `sample()` is called.
 *
 * This class intentionally does not own the game loop.  The renderer or
 * network layer calls `sample(frame, unitId)` when it needs the latest input
 * packet.
 *
 * Remake input mapping:
 * - WASD / arrows: move
 * - Mouse: aim (screen-space pointer used as a world target approximation)
 * - Left mouse button (LMB) or `F`: fire
 * - Right mouse button (RMB) or `F`: interact (pick up / drop / throw)
 * - `Space`: jump
 * - `Shift`: break / use (drop carried crate or clear pad stack)
 * - `Q`: switch active buddy
 * - `B` + number key (1-6): request a build shape for the current pad pile
 *
 * `F` doubles as interact because some players prefer keyboard-only control;
 * LMB is provided for mouse-driven shooting.
 */
export class InputSampler {
  private keys = new Set<string>();
  private mouse = { x: 0, y: 0 };
  private target: HTMLElement | Window;
  private handlers: Array<() => void> = [];
  private firePressed = false;
  private interactPressed = false;
  private pendingBuildShape: PileShape | undefined = undefined;

  constructor(options: InputSamplerOptions = {}) {
    this.target = options.target ?? window;
    this.attach();
  }

  destroy(): void {
    this.handlers.forEach((remove) => remove());
    this.handlers = [];
  }

  /**
   * Returns true while the given keyboard button is held.
   */
  isPressed(code: string): boolean {
    return this.keys.has(code);
  }

  /**
   * Returns the current aim coordinates in screen space.
   */
  getAim(): { x: number; y: number } {
    return { ...this.mouse };
  }

  /**
   * Returns the current input packet for the given simulation frame.
   * The `buildShape` action is consumed after being read once.
   */
  sample(frame: number, unitId: string): PlayerInput {
    const buildShape = this.pendingBuildShape;
    this.pendingBuildShape = undefined;

    return {
      frame,
      unitId,
      seq: 0, // The network layer will stamp the protocol sequence.
      type: 'player_input',
      actions: {
        moveX: this.getMoveX(),
        moveZ: this.getMoveZ(),
        aimX: this.mouse.x,
        aimY: 0,
        aimZ: this.mouse.y,
        fire: this.firePressed,
        jump: this.keys.has('Space'),
        interact: this.interactPressed,
        breakUse: this.keys.has('ShiftLeft') || this.keys.has('ShiftRight'),
        switchBuddy: this.keys.has('KeyQ'),
        buildShape,
      },
    };
  }

  private getMoveX(): number {
    let x = 0;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) x -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) x += 1;
    return x;
  }

  private getMoveZ(): number {
    let z = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) z -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) z += 1;
    return z;
  }

  private attach(): void {
    const down = (e: Event) => this.onKeyDown(e as KeyboardEvent);
    const up = (e: Event) => this.onKeyUp(e as KeyboardEvent);
    const move = (e: Event) => this.onMouseMove(e as MouseEvent);
    const mouseDown = (e: Event) => this.onMouseDown(e as MouseEvent);
    const mouseUp = (e: Event) => this.onMouseUp(e as MouseEvent);

    this.target.addEventListener('keydown', down);
    this.target.addEventListener('keyup', up);
    this.target.addEventListener('mousemove', move);
    this.target.addEventListener('mousedown', mouseDown);
    this.target.addEventListener('mouseup', mouseUp);

    this.handlers.push(
      () => this.target.removeEventListener('keydown', down),
      () => this.target.removeEventListener('keyup', up),
      () => this.target.removeEventListener('mousemove', move),
      () => this.target.removeEventListener('mousedown', mouseDown),
      () => this.target.removeEventListener('mouseup', mouseUp)
    );
  }

  private onKeyDown(e: KeyboardEvent): void {
    this.keys.add(e.code);

    // `B` enters build mode; a subsequent number (1-6) selects the shape.
    const shape = PILE_SHAPE_KEYS[e.code];
    if (shape && this.keys.has('KeyB')) {
      this.pendingBuildShape = shape;
    }

    // `F` acts as a keyboard interact / keyboard fire fallback.
    if (e.code === 'KeyF') {
      this.firePressed = true;
      this.interactPressed = true;
    }
  }

  private onKeyUp(e: KeyboardEvent): void {
    this.keys.delete(e.code);

    if (e.code === 'KeyF') {
      this.firePressed = false;
      this.interactPressed = false;
    }
  }

  private onMouseMove(e: MouseEvent): void {
    this.mouse.x = e.clientX;
    this.mouse.y = e.clientY;
  }

  private onMouseDown(e: MouseEvent): void {
    if (e.button === 0) this.firePressed = true;
    if (e.button === 2) this.interactPressed = true;
  }

  private onMouseUp(e: MouseEvent): void {
    if (e.button === 0) this.firePressed = false;
    if (e.button === 2) this.interactPressed = false;
  }
}
