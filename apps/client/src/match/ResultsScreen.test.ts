import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import type { MatchResultsData } from '@team-buddies/game-protocol';
import { ResultsScreen } from './ResultsScreen.js';

const mockResults: MatchResultsData = {
  winningTeamId: 0,
  teamResults: [
    { teamId: 0, score: 3, kills: 2, deaths: 0, eliminated: false },
    { teamId: 1, score: 1, kills: 0, deaths: 2, eliminated: true },
  ],
  durationMs: 125000,
  reason: 'elimination',
};

describe('ResultsScreen', () => {
  let container: HTMLDivElement;

  beforeEach(() => {
    container = document.createElement('div');
  });

  afterEach(() => {
    container.innerHTML = '';
  });

  it('displays the winner and team results', () => {
    const onRematch = vi.fn();
    const onReturn = vi.fn();
    new ResultsScreen(container, mockResults, true, { onRematch, onReturn });

    expect(container.textContent).toContain('Red wins!');
    expect(container.textContent).toContain('Duration: 125s');
    expect(container.querySelector('button#tb-rematch-btn')).not.toBeNull();
  });

  it('emits rematch callback when host clicks Rematch', () => {
    const onRematch = vi.fn();
    const screen = new ResultsScreen(container, mockResults, true, {
      onRematch,
      onReturn: vi.fn(),
    });

    container.querySelector<HTMLButtonElement>('#tb-rematch-btn')?.click();
    expect(onRematch).toHaveBeenCalled();
    screen.destroy();
  });

  it('emits return-to-lobby callback when host clicks Return to Lobby', () => {
    const onReturn = vi.fn();
    const screen = new ResultsScreen(container, mockResults, true, {
      onRematch: vi.fn(),
      onReturn,
    });

    container.querySelector<HTMLButtonElement>('#tb-return-btn')?.click();
    expect(onReturn).toHaveBeenCalled();
    screen.destroy();
  });

  it('hides action buttons for non-host players', () => {
    const screen = new ResultsScreen(container, mockResults, false, {
      onRematch: vi.fn(),
      onReturn: vi.fn(),
    });

    expect(container.querySelector('button')).toBeNull();
    expect(container.textContent).toContain('Waiting for host');
    screen.destroy();
  });
});
