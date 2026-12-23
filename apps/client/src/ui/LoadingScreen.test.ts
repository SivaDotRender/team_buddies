import { describe, it, expect, vi } from 'vitest';
import type { SessionState } from '@team-buddies/game-protocol';
import type { GameClient } from '../network/GameClient.js';
import { LoadingScreen } from './LoadingScreen.js';

describe('LoadingScreen', () => {
  function mockClient(): GameClient {
    return {
      leave: vi.fn(),
    } as unknown as GameClient;
  }

  function mockSession(): SessionState {
    return {
      id: 'session-1',
      code: 'ABCDE',
      visibility: 'private',
      lifecycle: 'IN_PROGRESS',
      hostPlayerId: 'p1',
      players: [{ id: 'p1', name: 'Host', isHost: true, teamId: null, status: 'connected', latencyMs: 0 }],
      teams: [{ id: 0, name: 'Red', color: 'red', playerId: 'p1', isComputer: false, aiDifficulty: null }],
      config: {
        worldId: 'park',
        mapId: 'battle-hill',
        battleType: 'deathmatch',
        recipeSetId: 'demo-set',
        padSize: 2,
        matchLimit: { kind: 'time', value: 300 },
        computerTeams: 0,
        computerDifficulty: 'normal',
        radarVisible: true,
        statsVisible: true,
      },
      readyPlayerIds: ['p1'],
      match: null,
    };
  }

  it('renders loading text and the match configuration', () => {
    const container = document.createElement('div');
    new LoadingScreen(container, mockClient(), mockSession());

    expect(container.textContent).toContain('Loading Match');
    expect(container.textContent).toContain('park');
    expect(container.textContent).toContain('battle-hill');
    expect(container.textContent).toContain('deathmatch');
  });

  it('calls leave when the leave button is clicked', () => {
    const container = document.createElement('div');
    const client = mockClient();
    new LoadingScreen(container, client, mockSession());

    container.querySelector<HTMLButtonElement>('#tb-loading-leave')?.click();
    expect(client.leave).toHaveBeenCalled();
  });
});
