import { test, expect } from '@playwright/test';
import {
  startServer,
  createBrowserClient,
  saveEvidence,
  type ServerFixture,
  type BrowserClientFixture,
} from '../fixtures/session.js';
import {
  createSession,
  joinSession,
  configureMatch,
  assignTeam,
  setReady,
  waitForReadyState,
  startMatch,
  waitForMatchHud,
  waitForResults,
} from './helpers.js';

const TIMESTAMP = new Date().toISOString();

interface TestFixtures {
  server: ServerFixture;
  host: BrowserClientFixture;
  guest: BrowserClientFixture;
}

async function setup(): Promise<TestFixtures> {
  const server = await startServer();
  const host = await createBrowserClient();
  const guest = await createBrowserClient();
  return { server, host, guest };
}

async function teardown(fixtures: TestFixtures): Promise<void> {
  await fixtures.host.close();
  await fixtures.guest.close();
  await fixtures.server.stop();
}

async function saveIfFailed(
  fixtures: TestFixtures,
  testInfo: { title: string; status?: string }
): Promise<void> {
  if (testInfo.status !== 'passed') {
    await saveEvidence(
      testInfo.title,
      TIMESTAMP,
      [fixtures.host, fixtures.guest],
      [fixtures.server]
    );
  }
}

async function runShortMatch(f: TestFixtures): Promise<void> {
  const code = await createSession(f.host.page, f.server.url, { playerName: 'Host' });
  await joinSession(f.guest.page, f.server.url, code, 'Guest');

  await configureMatch(f.host.page, {
    battleType: 'deathmatch',
    matchLimitKind: 'time',
    matchLimitValue: 8,
    computerTeams: 0,
  });
  await assignTeam(f.host.page, 0);
  await assignTeam(f.guest.page, 1);

  await setReady(f.host.page, true);
  await setReady(f.guest.page, true);
  await waitForReadyState(f.host.page, true);

  await startMatch(f.host.page);
  await waitForMatchHud(f.guest.page);

  await waitForResults(f.host.page, 60000);
  await waitForResults(f.guest.page, 60000);
}

test.describe('Scenario E — Server-authoritative results and rematch', () => {
  test('results are consistent and rematch returns to lobby with same config', async (
    {},
    testInfo
  ) => {
    test.setTimeout(120000);
    const f = await setup();
    try {
      await runShortMatch(f);

      const hostWinner = await f.host.page.getByTestId('results-winner').textContent();
      const guestWinner = await f.guest.page.getByTestId('results-winner').textContent();
      expect(hostWinner).toBe(guestWinner);

      const hostDuration = await f.host.page.getByTestId('results-duration').textContent();
      const guestDuration = await f.guest.page.getByTestId('results-duration').textContent();
      expect(hostDuration).toBe(guestDuration);

      // Host clicks rematch.
      await f.host.page.getByTestId('rematch-button').click();

      // Both return to lobby; config preserved, readiness cleared.
      await expect(f.host.page.getByTestId('lobby-screen')).toBeVisible({ timeout: 15000 });
      await expect(f.guest.page.getByTestId('lobby-screen')).toBeVisible({ timeout: 15000 });

      await expect(f.host.page.getByTestId('match-config-battle')).toHaveValue('deathmatch');
      await expect(f.host.page.getByTestId('lifecycle-badge')).not.toHaveText('Ready');

      // Ready up and start a new match.
      await setReady(f.host.page, true);
      await setReady(f.guest.page, true);
      await waitForReadyState(f.host.page, true);
      await startMatch(f.host.page);
      await waitForMatchHud(f.guest.page);
    } finally {
      await saveIfFailed(f, testInfo);
      await teardown(f);
    }
  });
});
