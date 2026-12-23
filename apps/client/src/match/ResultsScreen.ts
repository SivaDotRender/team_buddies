import type { MatchResultsData } from '@team-buddies/game-protocol';

export interface ResultsCallbacks {
  onRematch: () => void;
  onReturn: () => void;
}

/**
 * Match results overlay shown when the server sends `match_ended`.
 *
 * Hosts see "Rematch" and "Return to Lobby"; other players see a read-only
 * results view until the host chooses.
 */
export class ResultsScreen {
  readonly root: HTMLElement;

  constructor(
    container: HTMLElement,
    results: MatchResultsData,
    isHost: boolean,
    callbacks: ResultsCallbacks
  ) {
    this.root = document.createElement('div');
    this.root.className = 'tb-results-screen';
    this.root.dataset.testid = 'results-screen';

    const winnerText =
      results.winningTeamId === null
        ? 'Draw'
        : `${this.teamColorName(results.winningTeamId)} wins!`;

    const rows = results.teamResults
      .sort((a, b) => b.score - a.score)
      .map(
        (team) => `
          <tr data-team-id="${team.teamId}" data-testid="results-team-row-${team.teamId}">
            <td data-testid="results-team-name-${team.teamId}">${this.teamColorName(team.teamId)}</td>
            <td data-testid="results-team-score-${team.teamId}">${team.score}</td>
            <td data-testid="results-team-kills-${team.teamId}">${team.kills}</td>
            <td data-testid="results-team-deaths-${team.teamId}">${team.deaths}</td>
            <td data-testid="results-team-status-${team.teamId}">${team.eliminated ? 'Out' : 'Active'}</td>
          </tr>
        `
      )
      .join('');

    this.root.innerHTML = `
      <div class="tb-results-card">
        <h2>Match Results</h2>
        <p class="tb-results-winner" data-testid="results-winner">${winnerText}</p>
        <p class="tb-results-duration" data-testid="results-duration">Duration: ${Math.round(results.durationMs / 1000)}s</p>
        <table class="tb-results-table">
          <thead>
            <tr>
              <th>Team</th>
              <th>Score</th>
              <th>Kills</th>
              <th>Deaths</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
        <div class="tb-results-actions" data-testid="results-actions">
          ${isHost ? '<button id="tb-rematch-btn" data-testid="rematch-button" class="tb-primary">Rematch</button>' : ''}
          ${isHost ? '<button id="tb-return-btn" data-testid="return-lobby-button">Return to Lobby</button>' : '<p class="tb-results-waiting" data-testid="results-waiting">Waiting for host…</p>'}
        </div>
      </div>
    `;

    container.appendChild(this.root);

    if (isHost) {
      this.root.querySelector<HTMLButtonElement>('#tb-rematch-btn')?.addEventListener('click', callbacks.onRematch);
      this.root.querySelector<HTMLButtonElement>('#tb-return-btn')?.addEventListener('click', callbacks.onReturn);
    }
  }

  destroy(): void {
    if (this.root.parentElement) {
      this.root.parentElement.removeChild(this.root);
    }
  }

  private teamColorName(teamId: number | null): string {
    if (teamId === null) return '—';
    return (['Red', 'Blue', 'Green', 'Yellow'][teamId] ?? 'Team');
  }
}
