import type { MatchSnapshot, TeamState } from '@team-buddies/game-protocol';

export interface HudModel {
  snapshot: MatchSnapshot;
  localTeamId: number;
  localUnitId: string | null;
  health: number;
  cooldown: number;
  chat: Array<{ playerId: string; text: string; timestamp: number }>;
}

/**
 * In-match HUD overlay backed by plain DOM elements.
 *
 * Displays health, ammo/cooldown, team scores, active buddy indicator, match
 * timer, a chat log, and a minimap/radar placeholder.
 */
export class HudScreen {
  readonly root: HTMLElement;
  private healthFill: HTMLElement;
  private cooldownFill: HTMLElement;
  private timer: HTMLElement;
  private scores: HTMLElement;
  private buddyIndicator: HTMLElement;
  private chatLog: HTMLElement;
  private eventLog: HTMLElement;

  constructor(container: HTMLElement) {
    this.root = document.createElement('div');
    this.root.className = 'tb-hud';
    this.root.dataset.testid = 'match-hud';
    this.root.innerHTML = `
      <div class="tb-hud-top">
        <div class="tb-hud-timer" data-testid="match-timer">00:00</div>
        <div class="tb-hud-scores" data-testid="team-scores"></div>
      </div>
      <div class="tb-hud-minimap" data-testid="minimap" title="Radar stub">RADAR</div>
      <div class="tb-hud-event-log" data-testid="event-log"></div>
      <div class="tb-hud-chat" data-testid="chat-log"></div>
      <div class="tb-hud-bottom">
        <div class="tb-hud-panel">
          <div class="tb-hud-label">Health</div>
          <div class="tb-hud-bar" data-testid="health-bar">
            <div class="tb-hud-fill tb-health-fill" style="width:100%"></div>
          </div>
        </div>
        <div class="tb-hud-panel">
          <div class="tb-hud-label">Cooldown</div>
          <div class="tb-hud-bar" data-testid="cooldown-bar">
            <div class="tb-hud-fill tb-cooldown-fill" style="width:0%"></div>
          </div>
        </div>
        <div class="tb-hud-buddy" data-testid="buddy-indicator">Buddy: —</div>
      </div>
    `;
    container.appendChild(this.root);

    this.healthFill = this.root.querySelector('.tb-health-fill')!;
    this.cooldownFill = this.root.querySelector('.tb-cooldown-fill')!;
    this.timer = this.root.querySelector('.tb-hud-timer')!;
    this.scores = this.root.querySelector('.tb-hud-scores')!;
    this.buddyIndicator = this.root.querySelector('.tb-hud-buddy')!;
    this.chatLog = this.root.querySelector('.tb-hud-chat')!;
    this.eventLog = this.root.querySelector('.tb-hud-event-log')!;
  }

  /**
   * Refresh the entire HUD from the current model.
   */
  update(model: HudModel): void {
    this.updateHealth(model.health);
    this.updateCooldown(model.cooldown);
    this.updateTimer(model.snapshot.elapsedMs, model.snapshot.teams);
    this.updateScores(model.snapshot.teams, model.localTeamId);
    this.updateBuddyIndicator(model.localUnitId);
    this.updateChat(model.chat);
  }

  /**
   * Update the health bar (0-100).
   */
  updateHealth(health: number): void {
    const pct = Math.max(0, Math.min(100, health));
    this.healthFill.style.width = `${pct}%`;
    this.healthFill.parentElement!.setAttribute('data-health', String(Math.round(health)));
  }

  /**
   * Update the weapon cooldown bar (0 = ready).
   */
  updateCooldown(cooldown: number): void {
    const pct = Math.max(0, Math.min(100, cooldown * 100));
    this.cooldownFill.style.width = `${pct}%`;
  }

  /**
   * Format the current match timer from elapsed time and the time limit
   * implied by the server snapshot.
   */
  private updateTimer(elapsedMs: number, teams?: Record<string, TeamState>): void {
    const seconds = Math.max(0, Math.floor(elapsedMs / 1000));
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    this.timer.textContent = `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;

    // If the server snapshot ever includes a time limit, use it.
    const timeLimit = this.guessTimeLimit(teams);
    if (timeLimit > 0) {
      const remaining = Math.max(0, timeLimit - seconds);
      const rMins = Math.floor(remaining / 60);
      const rSecs = remaining % 60;
      this.timer.textContent += ` (-${rMins}:${rSecs.toString().padStart(2, '0')})`;
    }
  }

  private guessTimeLimit(_teams?: Record<string, TeamState>): number {
    // The vertical slice uses 300 s matches by default; we surface this as a
    // visible timer once the server exposes timeLimitMs on snapshots.
    return 0;
  }

  /**
   * Display team scores and highlight the local team.
   */
  private updateScores(teams: Record<string, TeamState>, localTeamId: number): void {
    const teamOrder = Object.values(teams).sort((a, b) => a.id - b.id);
    this.scores.innerHTML = teamOrder
      .map(
        (team) => `
          <div class="tb-hud-team ${team.id === localTeamId ? 'tb-local-team' : ''}" data-team-id="${team.id}" data-testid="hud-team-${team.id}">
            <span class="tb-hud-team-name">${this.teamColorName(team.id)}</span>
            <span class="tb-hud-team-score" data-testid="hud-team-score-${team.id}">${team.score}</span>
          </div>
        `
      )
      .join('');
  }

  /**
   * Show which entity is currently controlled.
   */
  private updateBuddyIndicator(unitId: string | null): void {
    this.buddyIndicator.textContent = unitId ? `Buddy: ${unitId.slice(0, 8)}` : 'Buddy: —';
  }

  /**
   * Append a chat line to the log.
   */
  addChat(playerId: string, text: string, timestamp?: number): void {
    const entry = document.createElement('div');
    entry.className = 'tb-hud-chat-entry';
    entry.textContent = `[${new Date(timestamp ?? Date.now()).toLocaleTimeString()}] ${playerId}: ${text}`;
    this.chatLog.appendChild(entry);
    this.chatLog.scrollTop = this.chatLog.scrollHeight;
  }

  private updateChat(chat: Array<{ playerId: string; text: string; timestamp: number }>): void {
    if (this.chatLog.childElementCount !== chat.length) {
      this.chatLog.innerHTML = '';
      for (const line of chat) {
        const entry = document.createElement('div');
        entry.className = 'tb-hud-chat-entry';
        entry.textContent = `[${new Date(line.timestamp).toLocaleTimeString()}] ${line.playerId}: ${line.text}`;
        this.chatLog.appendChild(entry);
      }
      this.chatLog.scrollTop = this.chatLog.scrollHeight;
    }
  }

  /**
   * Show a transient match event message (e.g. kill, recipe built).
   */
  showEvent(message: string): void {
    const line = document.createElement('div');
    line.className = 'tb-hud-event-line';
    line.textContent = message;
    this.eventLog.appendChild(line);
    setTimeout(() => {
      if (line.parentElement === this.eventLog) {
        this.eventLog.removeChild(line);
      }
    }, 3500);
  }

  destroy(): void {
    if (this.root.parentElement) {
      this.root.parentElement.removeChild(this.root);
    }
  }

  private teamColorName(teamId: number): string {
    return (['Red', 'Blue', 'Green', 'Yellow'][teamId] ?? 'Team');
  }
}
