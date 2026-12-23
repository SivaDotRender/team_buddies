export interface MenuCallbacks {
  onCreateSession: (playerName: string, visibility: 'public' | 'private') => void;
  onJoinSession: (code: string, playerName: string) => void;
  onListPublicSessions?: () => Promise<Array<{ id: string; code: string | undefined; players: number; maxPlayers: number }>>;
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
      <div class="tb-menu" data-testid="menu-screen">
        <h1>Team Buddies</h1>
        <div class="tb-card" data-testid="create-session-card">
          <label for="tb-player-name">Your name</label>
          <input id="tb-player-name" data-testid="player-name-input" type="text" maxlength="32" value="Player" />

          <div class="tb-row">
            <label for="tb-visibility">Visibility</label>
            <select id="tb-visibility" data-testid="visibility-select">
              <option value="private">Private</option>
              <option value="public">Public</option>
            </select>
          </div>

          <button id="tb-create-btn" data-testid="create-session-button" class="tb-primary">Create Session</button>
        </div>

        <div class="tb-card" data-testid="join-session-card">
          <label for="tb-join-code">Invite Code</label>
          <input id="tb-join-code" data-testid="join-code-input" type="text" maxlength="5" placeholder="ABCDE" />
          <button id="tb-join-btn" data-testid="join-session-button">Join by Code</button>
          <p id="tb-menu-error" data-testid="menu-error" class="tb-error" role="alert"></p>
        </div>

        <div class="tb-card" data-testid="public-sessions-card">
          <h3>Public Sessions</h3>
          <button id="tb-list-public-btn" data-testid="list-public-sessions-button">Refresh List</button>
          <ul id="tb-public-sessions-list" data-testid="public-sessions-list"></ul>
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
    const listBtn = this.container.querySelector<HTMLButtonElement>('#tb-list-public-btn');
    const listEl = this.container.querySelector<HTMLUListElement>('#tb-public-sessions-list');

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

    listBtn?.addEventListener('click', async () => {
      if (!this.callbacks.onListPublicSessions || !listEl) return;
      listEl.innerHTML = '<li>Loading…</li>';
      try {
        const sessions = await this.callbacks.onListPublicSessions();
        if (sessions.length === 0) {
          listEl.innerHTML = '<li data-testid="no-public-sessions">No public sessions</li>';
          return;
        }
        listEl.innerHTML = sessions
          .map(
            (s) => `
              <li data-testid="public-session-${s.code ?? s.id}">
                ${s.code ?? s.id} — ${s.players}/${s.maxPlayers} players
              </li>
            `
          )
          .join('');
      } catch (err) {
        listEl.innerHTML = `<li data-testid="public-sessions-error">Error loading sessions</li>`;
        console.error('Failed to list public sessions:', err);
      }
    });
  }
}
