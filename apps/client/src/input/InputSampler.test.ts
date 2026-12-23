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
    expect(input.actions.interact).toBe(false);
    expect(input.actions.jump).toBe(false);
    expect(input.actions.breakUse).toBe(false);
    expect(input.actions.switchBuddy).toBe(false);
    expect(input.actions.buildShape).toBeUndefined();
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

  it('tracks jump, break/use and switch buddy keys', () => {
    keyDown('Space');
    keyDown('ShiftLeft');
    keyDown('KeyQ');
    const input = sampler.sample(4, 'buddy-1');
    expect(input.actions.jump).toBe(true);
    expect(input.actions.breakUse).toBe(true);
    expect(input.actions.switchBuddy).toBe(true);

    keyUp('Space');
    keyUp('ShiftLeft');
    keyUp('KeyQ');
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

  it('maps F key to both fire and interact as keyboard fallback', () => {
    keyDown('KeyF');
    const input = sampler.sample(6, 'buddy-1');
    expect(input.actions.fire).toBe(true);
    expect(input.actions.interact).toBe(true);
    keyUp('KeyF');
  });

  it('consumes build shape after one sample', () => {
    keyDown('KeyB');
    keyDown('Digit3');
    const input = sampler.sample(7, 'buddy-1');
    expect(input.actions.buildShape).toBe('two_stack');

    const next = sampler.sample(8, 'buddy-1');
    expect(next.actions.buildShape).toBeUndefined();

    keyUp('KeyB');
    keyUp('Digit3');
  });

  it('maps B + number keys to all six pile shapes', () => {
    const shapes: Array<{ code: string; shape: string }> = [
      { code: 'Digit1', shape: 'one' },
      { code: 'Digit2', shape: 'two_side' },
      { code: 'Digit3', shape: 'two_stack' },
      { code: 'Digit4', shape: 'four_flat' },
      { code: 'Digit5', shape: 'four_wall' },
      { code: 'Digit6', shape: 'eight_cube' },
    ];

    for (const { code, shape } of shapes) {
      sampler = new InputSampler({ target: document.body });
      keyDown.call(undefined, 'KeyB');
      keyDown.call(undefined, code);
      const input = sampler.sample(0, 'buddy-1');
      expect(input.actions.buildShape).toBe(shape);
      sampler.destroy();
    }
  });
});
