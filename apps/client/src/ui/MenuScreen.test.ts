import { describe, it, expect, vi } from 'vitest';
import { MenuScreen } from './MenuScreen.js';

describe('MenuScreen', () => {
  function createContainer(): HTMLDivElement {
    return document.createElement('div');
  }

  it('renders the title and create/join controls', () => {
    const container = createContainer();
    new MenuScreen(container, {
      onCreateSession: vi.fn(),
      onJoinSession: vi.fn(),
    });

    expect(container.textContent).toContain('Team Buddies');
    expect(container.querySelector('#tb-create-btn')).not.toBeNull();
    expect(container.querySelector('#tb-join-btn')).not.toBeNull();
    expect(container.querySelector('#tb-join-code')).not.toBeNull();
  });

  it('calls onCreateSession with trimmed name and visibility', () => {
    const container = createContainer();
    const onCreateSession = vi.fn();
    const onJoinSession = vi.fn();

    new MenuScreen(container, { onCreateSession, onJoinSession });

    const nameInput = container.querySelector<HTMLInputElement>('#tb-player-name');
    if (nameInput) nameInput.value = '  Alice  ';

    const visibility = container.querySelector<HTMLSelectElement>('#tb-visibility');
    if (visibility) visibility.value = 'public';

    container.querySelector<HTMLButtonElement>('#tb-create-btn')?.click();

    expect(onCreateSession).toHaveBeenCalledWith('Alice', 'public');
    expect(onJoinSession).not.toHaveBeenCalled();
  });

  it('calls onJoinSession with upper-cased code and trimmed name', () => {
    const container = createContainer();
    const onCreateSession = vi.fn();
    const onJoinSession = vi.fn();

    new MenuScreen(container, { onCreateSession, onJoinSession });

    container.querySelector<HTMLInputElement>('#tb-player-name')!.value = 'Bob';
    container.querySelector<HTMLInputElement>('#tb-join-code')!.value = 'abc12';

    container.querySelector<HTMLButtonElement>('#tb-join-btn')?.click();

    expect(onJoinSession).toHaveBeenCalledWith('ABC12', 'Bob');
    expect(onCreateSession).not.toHaveBeenCalled();
  });
});
