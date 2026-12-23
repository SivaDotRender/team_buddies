import { describe, it, expect, vi } from 'vitest';
import type { SessionState } from '@team-buddies/game-protocol';
import type { GameClient } from '../network/GameClient.js';
import { LobbyScreen } from './LobbyScreen.js';

function mockSession(overrides?: Partial<SessionState>): SessionState {
  return {
    id: 'session-1',
    code: 'ABCDE',
    visibility: 'private',
    lifecycle: 'CONFIGURING',
    hostPlayerId: 'p1',
    players: [
      { id: 'p1', name: 'Host', isHost: true, teamId: null, status: 'connected', latencyMs: 0 },
      { id: 'p2', name: 'Guest', isHost: false, teamId: null, status: 'connected', latencyMs: 0 },
    ],
    teams: [
      { id: 0, name: 'Red', color: 'red', playerId: 'p1', isComputer: false, aiDifficulty: null },
      { id: 1, name: 'Blue', color: 'blue', playerId: null, isComputer: false, aiDifficulty: null },
    ],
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
    readyPlayerIds: [],
    match: null,
    ...overrides,
  };
}

function mockClient(playerId: string | null): GameClient {
  return {
    playerId,
    session: null,
    connected: true,
    endpoint: 'ws://localhost:2567',
    assignTeam: vi.fn(),
    setReady: vi.fn(),
    startMatch: vi.fn(),
    leave: vi.fn(),
    updateConfig: vi.fn(),
    sendInput: vi.fn(),
    sendChat: vi.fn(),
    closeSession: vi.fn(),
    requestRematch: vi.fn(),
    send: vi.fn(),
    createSession: vi.fn(),
    joinSession: vi.fn(),
    connect: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  } as unknown as GameClient;
}

describe('LobbyScreen', () => {
  function createContainer(): HTMLDivElement {
    return document.createElement('div');
  }

  it('renders the session code and lifecycle badge', () => {
    const container = createContainer();
    const session = mockSession();
    new LobbyScreen(container, mockClient('p1'), session);

    expect(container.textContent).toContain('ABCDE');
    expect(container.textContent).toContain('Host');
    expect(container.textContent).toContain('Configuring');
  });

  it('renders player roster and marks host', () => {
    const container = createContainer();
    const session = mockSession();
    new LobbyScreen(container, mockClient('p1'), session);

    expect(container.textContent).toContain('Host');
    expect(container.textContent).toContain('Guest');
  });

  it('lets the local player toggle ready', () => {
    const container = createContainer();
    const session = mockSession({ readyPlayerIds: ['p2'] });
    const client = mockClient('p2');

    new LobbyScreen(container, client, session);

    const checkbox = container.querySelector<HTMLInputElement>('#tb-ready-check');
    expect(checkbox).not.toBeNull();
    expect(checkbox!.checked).toBe(true);

    checkbox!.checked = false;
    checkbox!.dispatchEvent(new Event('change'));
    expect(client.setReady).toHaveBeenCalledWith(false);
  });

  it('sends team request when a join-team button is clicked', () => {
    const container = createContainer();
    const session = mockSession();
    const client = mockClient('p2');

    new LobbyScreen(container, client, session);
    const btn = Array.from(container.querySelectorAll<HTMLButtonElement>('.tb-team-btn')).find(
      (b) => b.textContent?.includes('Blue')
    );
    btn?.click();

    expect(client.assignTeam).toHaveBeenCalledWith(1);
  });

  it('shows Start Match for host when all players are ready', () => {
    const container = createContainer();
    const session = mockSession({ readyPlayerIds: ['p1', 'p2'] });
    const client = mockClient('p1');

    new LobbyScreen(container, client, session);

    expect(container.querySelector<HTMLButtonElement>('#tb-start-btn')).not.toBeNull();
    container.querySelector<HTMLButtonElement>('#tb-start-btn')?.click();
    expect(client.startMatch).toHaveBeenCalled();
  });

  it('disables config fields for non-host players', () => {
    const container = createContainer();
    const session = mockSession();
    const client = mockClient('p2');

    new LobbyScreen(container, client, session);

    expect(container.querySelector<HTMLSelectElement>('#tb-config-world')?.disabled).toBe(true);
    expect(container.querySelector<HTMLButtonElement>('#tb-start-btn')).toBeNull();
  });

  it('updates to the new session when update() is called', () => {
    const container = createContainer();
    const session = mockSession();
    const screen = new LobbyScreen(container, mockClient('p2'), session);

    const updated = mockSession({ lifecycle: 'READY', readyPlayerIds: ['p1', 'p2'] });
    screen.update(updated);

    expect(container.textContent).toContain('Ready');
  });
});
