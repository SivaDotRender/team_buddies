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

test.describe('Scenario G — Host disconnect mid-match', () => {
  test('match continues and guest becomes host after match ends', async (
    {},
    testInfo
  ) => {
    // Match end + results can take well over the default 30 s budget: a 20 s
    // time-limited match plus the host's ungraceful disconnect. The system can
    // also be under heavy load, which stretches the authoritative 20 s of
    // simulation to ~60 s of wall-clock. Use a budget large enough that the
    // assertions (host migration), not the clock, decide the outcome.
    test.setTimeout(120000);
    const f = await setup();
    try {
      const code = await createSession(f.host.page, f.server.url, { playerName: 'Host' });
      await joinSession(f.guest.page, f.server.url, code, 'Guest');

      await configureMatch(f.host.page, {
        battleType: 'deathmatch',
        matchLimitKind: 'time',
        matchLimitValue: 20,
        computerTeams: 0,
      });
      await assignTeam(f.host.page, 0);
      await assignTeam(f.guest.page, 1);

      await setReady(f.host.page, true);
      await setReady(f.guest.page, true);
      await waitForReadyState(f.host.page, true);

      await startMatch(f.host.page);
      await waitForMatchHud(f.guest.page);

      // Host closes browser context (ungraceful disconnect).
      await f.host.close();

      // Guest remains in match and eventually sees results.
      const guestWinner = await waitForResults(f.guest.page, 90000);
      expect(guestWinner).toBeTruthy();

      // Original host disconnected mid-match, so the guest is promoted to host
      // once the match ends. Wait for the host controls to appear on results.
      const returnBtn = f.guest.page.getByTestId('return-lobby-button');
      await returnBtn.waitFor({ timeout: 30000 });
      await returnBtn.click();

      // After returning to the lobby the promoted guest should see the host UI.
      await f.guest.page.waitForSelector('[data-testid="lobby-screen"]', { timeout: 15000 });
      await expect(f.guest.page.getByTestId('host-badge')).toBeVisible({ timeout: 15000 });

      // Ready-up is cleared when returning to the lobby; host must ready before
      // the start button appears.
      await setReady(f.guest.page, true);
      await expect(f.guest.page.getByTestId('start-match-button')).toBeVisible({ timeout: 15000 });
    } finally {
      await saveIfFailed(f, testInfo);
      // Host may already be closed.
      try {
        await f.host.close();
      } catch {
        /* ignore */
      }
      await f.guest.close();
      await f.server.stop();
    }
  });
});
