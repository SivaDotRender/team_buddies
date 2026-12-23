export interface MenuCallbacks {
  onCreateSession: (playerName: string, visibility: 'public' | 'private') => void;
  onJoinSession: (code: string, playerName: string) => void;
}

/**
 * Main menu screen.
 *
 * Renders create/join session controls into the provided container.
 */
export class MenuScreen {
  constructor(
    private container: HTMLElement,
    private callbacks: MenuCallbacks
  ) {
    this.render();
  }

  private render(): void {
    this.container.innerHTML = `
      <div class="tb-menu">
        <h1>Team Buddies</h1>
        <div class="tb-card">
          <label for="tb-player-name">Your name</label>
          <input id="tb-player-name" type="text" maxlength="32" value="Player" />

          <div class="tb-row">
            <label for="tb-visibility">Visibility</label>
            <select id="tb-visibility">
              <option value="private">Private</option>
              <option value="public">Public</option>
            </select>
          </div>

          <button id="tb-create-btn" class="tb-primary">Create Session</button>
        </div>

        <div class="tb-card">
          <label for="tb-join-code">Invite Code</label>
          <input id="tb-join-code" type="text" maxlength="5" placeholder="ABCDE" />
          <button id="tb-join-btn">Join by Code</button>
          <p id="tb-menu-error" class="tb-error" role="alert"></p>
        </div>
      </div>
    `;

    this.bindEvents();
  }

  showError(message: string): void {
    const errorEl = this.container.querySelector<HTMLParagraphElement>('#tb-menu-error');
    if (errorEl) errorEl.textContent = message;
  }

  private bindEvents(): void {
    const nameInput = this.container.querySelector<HTMLInputElement>('#tb-player-name');
    const visibilitySelect = this.container.querySelector<HTMLSelectElement>('#tb-visibility');
    const createBtn = this.container.querySelector<HTMLButtonElement>('#tb-create-btn');
    const codeInput = this.container.querySelector<HTMLInputElement>('#tb-join-code');
    const joinBtn = this.container.querySelector<HTMLButtonElement>('#tb-join-btn');

    createBtn?.addEventListener('click', () => {
      const name = (nameInput?.value ?? '').trim() || 'Player';
      const visibility = (visibilitySelect?.value ?? 'private') as 'public' | 'private';
      this.callbacks.onCreateSession(name, visibility);
    });

    joinBtn?.addEventListener('click', () => {
      const name = (nameInput?.value ?? '').trim() || 'Player';
      const code = (codeInput?.value ?? '').trim().substring(0, 5).toUpperCase();
      this.callbacks.onJoinSession(code, name);
    });
  }
}
