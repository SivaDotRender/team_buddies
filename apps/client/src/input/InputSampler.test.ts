import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { InputSampler } from './InputSampler.js';

describe('InputSampler', () => {
  let sampler: InputSampler;

  beforeEach(() => {
    sampler = new InputSampler({ target: document.body });
  });

  afterEach(() => {
    sampler.destroy();
  });

  function keyDown(code: string): void {
    document.body.dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true }));
  }

  function keyUp(code: string): void {
    document.body.dispatchEvent(new KeyboardEvent('keyup', { code, bubbles: true }));
  }

  function mouseMove(x: number, y: number): void {
    document.body.dispatchEvent(new MouseEvent('mousemove', { clientX: x, clientY: y, bubbles: true }));
  }

  it('returns zeroed input by default', () => {
    const input = sampler.sample(0, 'buddy-1');
    expect(input.type).toBe('player_input');
    expect(input.frame).toBe(0);
    expect(input.unitId).toBe('buddy-1');
    expect(input.actions.moveX).toBe(0);
    expect(input.actions.moveZ).toBe(0);
    expect(input.actions.fire).toBe(false);
  });

  it('maps WASD keys to movement axes', () => {
    keyDown('KeyW');
    keyDown('KeyD');
    const input = sampler.sample(1, 'buddy-1');
    expect(input.actions.moveX).toBe(1);
    expect(input.actions.moveZ).toBe(-1);

    keyUp('KeyW');
    keyUp('KeyD');
  });

  it('tracks arrow keys for movement', () => {
    keyDown('ArrowLeft');
    keyDown('ArrowDown');
    const input = sampler.sample(2, 'buddy-1');
    expect(input.actions.moveX).toBe(-1);
    expect(input.actions.moveZ).toBe(1);

    keyUp('ArrowLeft');
    keyUp('ArrowDown');
  });

  it('tracks mouse position as aim coordinates', () => {
    mouseMove(123, 456);
    const input = sampler.sample(3, 'buddy-1');
    expect(input.actions.aimX).toBe(123);
    expect(input.actions.aimZ).toBe(456);
  });

  it('tracks jump, breakUse and switchBuddy keys', () => {
    keyDown('Space');
    keyDown('KeyQ');
    keyDown('KeyE');
    const input = sampler.sample(4, 'buddy-1');
    expect(input.actions.jump).toBe(true);
    expect(input.actions.breakUse).toBe(true);
    expect(input.actions.switchBuddy).toBe(true);

    keyUp('Space');
    keyUp('KeyQ');
    keyUp('KeyE');
  });

  it('tracks left mouse button as fire and right mouse button as interact', () => {
    document.body.dispatchEvent(new MouseEvent('mousedown', { button: 0, bubbles: true }));
    document.body.dispatchEvent(new MouseEvent('mousedown', { button: 2, bubbles: true }));
    const input = sampler.sample(5, 'buddy-1');
    expect(input.actions.fire).toBe(true);
    expect(input.actions.interact).toBe(true);

    document.body.dispatchEvent(new MouseEvent('mouseup', { button: 0, bubbles: true }));
    document.body.dispatchEvent(new MouseEvent('mouseup', { button: 2, bubbles: true }));
  });
});
