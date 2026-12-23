import type { GameClient } from '../network/GameClient.js';
import type {
  SessionState,
  Team,
  LifecycleState,
  MatchConfig,
  BattleType,
} from '@team-buddies/game-protocol';

/**
 * Lobby screen.
 *
 * Displays the player roster, team assignments, ready state, and the current
 * match configuration.  Configuration controls are read-only for non-hosts.
 */
export class LobbyScreen {
  constructor(
    private container: HTMLElement,
    private client: GameClient,
    private session: SessionState
  ) {
    this.render();
  }

  update(session: SessionState): void {
    this.session = session;
    this.render();
  }

  private render(): void {
    const isHost = this.client.playerId === this.session.hostPlayerId;
    const localPlayer =
      this.session.players.find((p) => p.id === this.client.playerId) ?? null;
    const teams = this.session.teams ?? [];

    this.container.innerHTML = `
      <div class="tb-lobby" data-testid="lobby-screen">
        <header class="tb-lobby-header">
          <h2 data-testid="session-code">Session ${this.session.code}</h2>
          <span class="tb-badge" data-testid="lifecycle-badge" data-lifecycle="${this.session.lifecycle}">
            ${formatLifecycle(this.session.lifecycle)}
          </span>
          ${isHost ? '<span class="tb-badge tb-host" data-testid="host-badge">Host</span>' : ''}
        </header>

        <section class="tb-card" data-testid="config-panel">
          <h3>Configuration</h3>
          ${renderConfigForm(this.session.config, isHost, teams)}
        </section>

        <section class="tb-card" data-testid="teams-panel">
          <h3>Teams</h3>
          <div class="tb-teams" data-testid="team-roster">
            ${teams.map((team) => renderTeam(team, this.session)).join('')}
          </div>
          <div class="tb-actions">
            ${teams
              .map(
                (team) =>
                  `<button class="tb-team-btn" data-testid="join-team-button-${team.id}" data-team="${team.id}" ${
                    localPlayer?.teamId === team.id ? 'disabled' : ''
                  }>Join ${team.name}</button>`
              )
              .join('')}
          </div>
        </section>

        <section class="tb-card" data-testid="roster-panel">
          <h3>Roster</h3>
          <ul class="tb-roster" data-testid="player-roster">
            ${this.session.players.map((p) => renderPlayerRow(p, this.session.readyPlayerIds, this.session.hostPlayerId, this.client.playerId)).join('')}
          </ul>
          ${localPlayer ? renderReadyControls(localPlayer, this.session.readyPlayerIds) : ''}
        </section>

        <section class="tb-actions" data-testid="lobby-actions">
          ${isHost && canStart(this.session) ? '<button id="tb-start-btn" data-testid="start-match-button" class="tb-primary">Start Match</button>' : ''}
          <button id="tb-leave-btn" data-testid="leave-session-button">Leave Session</button>
        </section>
      </div>
    `;

    this.bindEvents();
  }

  private bindEvents(): void {
    const isHost = this.client.playerId === this.session.hostPlayerId;

    this.container.querySelectorAll<HTMLButtonElement>('.tb-team-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const teamId = Number(btn.dataset.team) as 0 | 1 | 2 | 3;
        this.client.assignTeam(teamId);
      });
    });

    const readyCheckbox = this.container.querySelector<HTMLInputElement>('#tb-ready-check');
    readyCheckbox?.addEventListener('change', () => {
      this.client.setReady(readyCheckbox.checked);
    });

    if (isHost) {
      const update = (patch: Partial<MatchConfig>) => {
        this.client.updateConfig(patch);
      };

      this.container
        .querySelector<HTMLSelectElement>('#tb-config-world')
        ?.addEventListener('change', (e) =>
          update({ worldId: (e.target as HTMLSelectElement).value })
        );
      this.container
        .querySelector<HTMLSelectElement>('#tb-config-map')
        ?.addEventListener('change', (e) =>
          update({ mapId: (e.target as HTMLSelectElement).value })
        );
      this.container
        .querySelector<HTMLSelectElement>('#tb-config-battle')
        ?.addEventListener('change', (e) =>
          update({ battleType: (e.target as HTMLSelectElement).value as BattleType })
        );
      this.container
        .querySelector<HTMLSelectElement>('#tb-config-recipe')
        ?.addEventListener('change', (e) =>
          update({ recipeSetId: (e.target as HTMLSelectElement).value })
        );
      this.container
        .querySelector<HTMLInputElement>('#tb-config-limit-value')
        ?.addEventListener('change', (e) => {
          const value = Number((e.target as HTMLInputElement).value);
          update({ matchLimit: { ...this.session.config.matchLimit, value } });
        });
      this.container
        .querySelector<HTMLSelectElement>('#tb-config-limit-kind')
        ?.addEventListener('change', (e) => {
          const kind = (e.target as HTMLSelectElement).value as 'time' | 'score';
          update({ matchLimit: { ...this.session.config.matchLimit, kind } });
        });
      this.container
        .querySelector<HTMLInputElement>('#tb-config-computer-teams')
        ?.addEventListener('change', (e) =>
          update({ computerTeams: Number((e.target as HTMLInputElement).value) })
        );
    }

    this.container.querySelector<HTMLButtonElement>('#tb-start-btn')?.addEventListener('click', () => {
      this.client.startMatch();
    });

    this.container.querySelector<HTMLButtonElement>('#tb-leave-btn')?.addEventListener('click', () => {
      void this.client.leave();
    });
  }
}

function renderConfigForm(config: MatchConfig, isHost: boolean, teams: Team[]): string {
  const disabled = isHost ? '' : 'disabled';
  const worlds = ['park', 'farm', 'desert', 'volcano', 'ice', 'factory'];
  const maps = ['battle-hill'];
  const battleTypes = ['deathmatch', 'domination', 'capture', 'bombball'];
  const recipeSets = ['park-area', 'all-flame-weapons', 'demo-set'];

  return `
    <div class="tb-config-grid" data-testid="config-form">
      <label>World</label>
      <select id="tb-config-world" data-testid="match-config-world" ${disabled}>
        ${worlds.map((w) => `<option value="${w}" ${config.worldId === w ? 'selected' : ''}>${capitalize(w)}</option>`).join('')}
      </select>

      <label>Map</label>
      <select id="tb-config-map" data-testid="match-config-map" ${disabled}>
        ${maps.map((m) => `<option value="${m}" ${config.mapId === m ? 'selected' : ''}>${capitalize(m)}</option>`).join('')}
      </select>

      <label>Battle Type</label>
      <select id="tb-config-battle" data-testid="match-config-battle" ${disabled}>
        ${battleTypes.map((b) => `<option value="${b}" ${config.battleType === b ? 'selected' : ''}>${capitalize(b)}</option>`).join('')}
      </select>

      <label>Recipe Set</label>
      <select id="tb-config-recipe" data-testid="match-config-recipe" ${disabled}>
        ${recipeSets.map((r) => `<option value="${r}" ${config.recipeSetId === r ? 'selected' : ''}>${capitalize(r)}</option>`).join('')}
      </select>

      <label>Match Limit</label>
      <div class="tb-row">
        <input id="tb-config-limit-value" data-testid="match-config-limit-value" type="number" min="1" value="${config.matchLimit.value}" ${disabled} />
        <select id="tb-config-limit-kind" data-testid="match-config-limit-kind" ${disabled}>
          <option value="time" ${config.matchLimit.kind === 'time' ? 'selected' : ''}>Seconds</option>
          <option value="score" ${config.matchLimit.kind === 'score' ? 'selected' : ''}>Points</option>
        </select>
      </div>

      <label>Computer Teams</label>
      <input id="tb-config-computer-teams" data-testid="match-config-computer-teams" type="number" min="0" max="${Math.max(0, 4 - teams.length)}" value="${config.computerTeams}" ${disabled} />
    </div>
  `;
}

function renderTeam(team: Team, session: SessionState): string {
  const members = session.players.filter((p) => p.teamId === team.id);
  return `
    <div class="tb-team" data-team-id="${team.id}" data-testid="team-row-${team.id}">
      <span class="tb-team-name" style="color:${team.color}">${team.name}</span>
      <span class="tb-team-members" data-testid="team-members-${team.id}">${members.map((m) => m.name).join(', ') || (team.isComputer ? 'Computer' : 'Empty')}</span>
    </div>
  `;
}

function renderPlayerRow(
  player: SessionState['players'][number],
  readyIds: string[],
  hostPlayerId: string,
  localPlayerId: string | null
): string {
  const ready = readyIds.includes(player.id) ? '✓ Ready' : 'Not ready';
  const isLocal = player.id === localPlayerId ? ' (You)' : '';
  return `
    <li class="tb-player-row" data-testid="player-row-${player.id}">
      <span data-testid="player-name-${player.id}">${player.name}${isLocal}</span>
      <span data-testid="player-host-${player.id}">${player.id === hostPlayerId ? 'Host' : ''}</span>
      <span class="tb-ready-state" data-testid="player-ready-${player.id}">${ready}</span>
    </li>
  `;
}

function renderReadyControls(
  localPlayer: SessionState['players'][number],
  readyIds: string[]
): string {
  const ready = readyIds.includes(localPlayer.id);
  return `
    <div class="tb-ready-controls" data-testid="ready-controls">
      <label>
        <input id="tb-ready-check" data-testid="ready-checkbox" type="checkbox" ${ready ? 'checked' : ''} />
        Ready
      </label>
    </div>
  `;
}

function canStart(session: SessionState): boolean {
  const humanIds = session.players.map((p) => p.id);
  if (humanIds.length === 0) return false;
  return humanIds.every((id) => session.readyPlayerIds.includes(id));
}

function formatLifecycle(state: LifecycleState): string {
  return state.replace(/_/g, ' ').toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
}

function capitalize(value: string): string {
  return value.replace(/\b\w/g, (c) => c.toUpperCase());
}
