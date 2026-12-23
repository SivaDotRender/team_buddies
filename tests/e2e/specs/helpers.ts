import { expect, type Page } from '@playwright/test';

export async function openClient(
  page: Page,
  serverUrl: string,
  playerName = 'Player'
): Promise<void> {
  await page.goto(`/?server=${encodeURIComponent(serverUrl)}`);
  await expectClientLoaded(page);
  if (playerName && playerName !== 'Player') {
    const nameInput = page.getByTestId('player-name-input');
    await nameInput.fill(playerName);
  }
}

export async function expectClientLoaded(page: Page): Promise<void> {
  await page.waitForSelector('[data-testid="menu-screen"]', { timeout: 10000 });
}

export async function createSession(
  page: Page,
  serverUrl: string,
  options: { playerName?: string; visibility?: 'public' | 'private' } = {}
): Promise<string> {
  await openClient(page, serverUrl, options.playerName ?? 'Host');
  if (options.visibility) {
    await page.getByTestId('visibility-select').selectOption(options.visibility);
  }
  await page.getByTestId('create-session-button').click();
  await page.waitForSelector('[data-testid="lobby-screen"]', { timeout: 15000 });
  const code = await getSessionCode(page);
  if (!/^[A-Z0-9]{5}$/.test(code)) {
    throw new Error(`Invalid session code: ${code}`);
  }
  return code;
}

export async function getSessionCode(page: Page): Promise<string> {
  const header = page.getByTestId('session-code');
  const text = await header.textContent();
  const match = text?.match(/Session\s+([A-Z0-9]{5})/);
  return match?.[1] ?? '';
}

export async function joinSession(
  page: Page,
  serverUrl: string,
  code: string,
  playerName = 'Guest'
): Promise<void> {
  await openClient(page, serverUrl, playerName);
  await page.getByTestId('join-code-input').fill(code);
  await page.getByTestId('join-session-button').click();
  // A normal join lands in the lobby.  A mid-match reconnect may skip the
  // lobby and go straight to the match HUD because the client auto-rejoins.
  await page.waitForSelector(
    '[data-testid="lobby-screen"], [data-testid="match-hud"]',
    { timeout: 15000 }
  );
}

export async function expectLobbyPlayer(page: Page, name: string): Promise<void> {
  const roster = page.getByTestId('player-roster');
  await roster.waitFor({ timeout: 10000 });
  await expect(roster).toContainText(name);
}

export interface MatchConfigOptions {
  worldId?: string;
  mapId?: string;
  battleType?: string;
  recipeSetId?: string;
  matchLimitValue?: number;
  matchLimitKind?: 'time' | 'score';
  computerTeams?: number;
}

export async function configureMatch(
  page: Page,
  options: MatchConfigOptions
): Promise<void> {
  if (options.worldId) {
    await page.getByTestId('match-config-world').selectOption(options.worldId);
  }
  if (options.mapId) {
    await page.getByTestId('match-config-map').selectOption(options.mapId);
  }
  if (options.battleType) {
    await page.getByTestId('match-config-battle').selectOption(options.battleType);
  }
  if (options.recipeSetId) {
    await page.getByTestId('match-config-recipe').selectOption(options.recipeSetId);
  }
  if (options.matchLimitKind) {
    await page.getByTestId('match-config-limit-kind').selectOption(options.matchLimitKind);
  }
  if (options.matchLimitValue !== undefined) {
    await page.getByTestId('match-config-limit-value').fill(String(options.matchLimitValue));
    // Blur to trigger change event.
    await page.getByTestId('match-config-limit-value').evaluate((el) => el.blur());
  }
  if (options.computerTeams !== undefined) {
    await page.getByTestId('match-config-computer-teams').fill(String(options.computerTeams));
    await page.getByTestId('match-config-computer-teams').evaluate((el) => el.blur());
  }
}

/**
 * Assign the local player to a team.
 *
 * Like `setReady`, this must survive the lobby's full `innerHTML` re-render on
 * every authoritative session update. The old implementation read
 * `isDisabled()` and then clicked; if the node detached in between, the read
 * threw (swallowed by `.catch`) and the subsequent click hung on a stale
 * locator. `expect(...).toPass()` re-resolves the locator on every attempt and
 * treats a disabled button (already on that team) as success.
 */
export async function assignTeam(page: Page, teamId: number): Promise<void> {
  const button = page.getByTestId(`join-team-button-${teamId}`);
  await expect(button).toBeVisible({ timeout: 10000 });

  await expect(async () => {
    // Disabled means the local player is already on this team.
    if (await button.isDisabled()) return;

    await button.click({ force: true, timeout: 2000 });
    expect(await button.isDisabled()).toBe(true);
  }).toPass({ timeout: 15000, intervals: [100, 200, 400, 800, 1500] });
}

/**
 * Toggle the local player's ready checkbox.
 *
 * The lobby is fully re-rendered via `innerHTML` on every authoritative session
 * update (see `LobbyScreen.render`). Under injected latency a second state
 * broadcast can arrive between reading `isChecked()` and clicking, detaching the
 * checkbox node and throwing "Element is not attached to the DOM" / a locator
 * timeout. `expect(...).toPass()` retries the whole locate → read → click →
 * assert sequence against a freshly resolved locator, so a DOM re-render simply
 * causes a retry instead of a failure. Clicking only happens when the checkbox
 * is not already in the desired state, and `force: true` tolerates the brief
 * detached/animating window during re-render.
 */
export async function setReady(page: Page, ready = true): Promise<void> {
  const checkbox = page.getByTestId('ready-checkbox');
  await expect(checkbox).toBeVisible({ timeout: 10000 });

  await expect(async () => {
    const isChecked = await checkbox.isChecked();
    if (isChecked === ready) return;

    await checkbox.click({ force: true, timeout: 2000 });
    expect(await checkbox.isChecked()).toBe(ready);
  }).toPass({ timeout: 15000, intervals: [100, 200, 400, 800, 1500] });
}

export async function waitForReadyState(page: Page, ready = true): Promise<void> {
  const badge = page.getByTestId('lifecycle-badge');
  if (ready) {
    await expect(badge).toHaveText('Ready', { timeout: 10000 });
  } else {
    await expect(badge).not.toHaveText('Ready', { timeout: 10000 });
  }
}

export async function startMatch(page: Page): Promise<void> {
  await page.getByTestId('start-match-button').click();
  await page.waitForSelector('[data-testid="match-hud"]', { timeout: 20000 });
}

export async function waitForResults(page: Page, timeout = 60000): Promise<string> {
  const winner = page.getByTestId('results-winner');
  await winner.waitFor({ timeout });
  return (await winner.textContent()) ?? '';
}

export async function getHealth(page: Page): Promise<number> {
  const bar = page.getByTestId('health-bar');
  const attr = await bar.getAttribute('data-health');
  return Number(attr ?? '100');
}

export async function waitForMatchHud(page: Page, timeout = 20000): Promise<void> {
  await page.waitForSelector('[data-testid="match-hud"]', { timeout });
}
