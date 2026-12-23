import type { GameClient } from '../network/GameClient.js';
import type { SessionState } from '@team-buddies/game-protocol';

/**
 * Match loading placeholder.
 *
 * Shown while the authoritative match is starting and the client is loading
 * the selected world/map assets.
 */
export class LoadingScreen {
  constructor(
    private container: HTMLElement,
    private client: GameClient,
    private session: SessionState
  ) {
    this.render();
  }

  private render(): void {
    const config = this.session.config;
    this.container.innerHTML = `
      <div class="tb-loading" data-testid="match-loading-screen">
        <h2>Loading Match</h2>
        <div class="tb-spinner" aria-hidden="true"></div>
        <dl class="tb-loading-info" data-testid="loading-config">
          <dt>World</dt><dd data-testid="loading-world">${config.worldId}</dd>
          <dt>Map</dt><dd data-testid="loading-map">${config.mapId}</dd>
          <dt>Battle Type</dt><dd data-testid="loading-battle">${config.battleType}</dd>
          <dt>Recipe Set</dt><dd data-testid="loading-recipe">${config.recipeSetId}</dd>
        </dl>
        <p class="tb-loading-status">Waiting for the server to start the match…</p>
        <button id="tb-loading-leave" data-testid="loading-leave-button">Leave Session</button>
      </div>
    `;

    this.container
      .querySelector<HTMLButtonElement>('#tb-loading-leave')
      ?.addEventListener('click', () => {
        void this.client.leave();
      });
  }
}
