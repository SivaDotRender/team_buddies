import { describe, expect, it } from 'vitest';
import { GAME_CORE_VERSION } from '@team-buddies/game-core';
import { PROTOCOL_VERSION } from '@team-buddies/game-protocol';

describe('client placeholder', () => {
  it('imports shared packages', () => {
    expect(typeof GAME_CORE_VERSION).toBe('string');
    expect(typeof PROTOCOL_VERSION).toBe('number');
  });
});
