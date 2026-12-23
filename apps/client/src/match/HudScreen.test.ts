import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { HudScreen } from './HudScreen.js';
import type { MatchSnapshot } from '@team-buddies/game-protocol';

function snapshot(overrides: Partial<MatchSnapshot> = {}): MatchSnapshot {
  return {
    type: 'match_snapshot',
    tick: 1,
    elapsedMs: 65000,
    teams: {
      '0': { id: 0, score: 2, kills: 1, deaths: 0, eliminated: false },
      '1': { id: 1, score: 0, kills: 0, deaths: 1, eliminated: false },
    },
    entities: [],
    ...overrides,
  };
}

describe('HudScreen', () => {
  let container: HTMLDivElement;
  let hud: HudScreen;

  beforeEach(() => {
    container = document.createElement('div');
    hud = new HudScreen(container);
  });

  afterEach(() => {
    hud.destroy();
  });

  it('renders the timer and team scores', () => {
    hud.update({
      snapshot: snapshot(),
      localTeamId: 1,
      localUnitId: 'buddy-1',
      health: 80,
      cooldown: 0.2,
      chat: [],
    });

    expect(container.textContent).toContain('01:05');
    const score = container.querySelector('[data-team-id="1"] .tb-hud-team-score');
    expect(score?.textContent).toBe('0');
  });

  it('updates health and cooldown bars', () => {
    hud.update({
      snapshot: snapshot(),
      localTeamId: 0,
      localUnitId: 'buddy-local',
      health: 45,
      cooldown: 0.5,
      chat: [],
    });

    const healthBar = container.querySelector<HTMLElement>('[data-testid="health-bar"]');
    expect(healthBar).not.toBeNull();
    expect(healthBar!.getAttribute('data-health')).toBe('45');
    expect(container.querySelector('.tb-health-fill')?.getAttribute('style')).toContain('45%');

    const cooldownFill = container.querySelector<HTMLElement>('.tb-cooldown-fill');
    expect(cooldownFill?.style.width).toBe('50%');
  });

  it('shows the active buddy indicator', () => {
    hud.update({
      snapshot: snapshot(),
      localTeamId: 0,
      localUnitId: 'buddy-42',
      health: 100,
      cooldown: 0,
      chat: [],
    });
    expect(container.textContent).toContain('buddy-42');
  });

  it('appends chat messages and prunes the log on update', () => {
    hud.addChat('player-1', 'Hello!');
    hud.addChat('player-2', 'GG', Date.now()); // ignored until full update

    hud.update({
      snapshot: snapshot(),
      localTeamId: 0,
      localUnitId: 'buddy-1',
      health: 100,
      cooldown: 0,
      chat: [
        { playerId: 'p1', text: 'AA', timestamp: Date.now() },
      ],
    });

    expect(container.textContent).toContain('p1');
    expect(container.textContent).toContain('AA');
  });

  it('shows transient event messages', () => {
    hud.showEvent('Spawned buddy');
    expect(container.textContent).toContain('Spawned buddy');
  });
});
