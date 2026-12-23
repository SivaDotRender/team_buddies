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
  openClient,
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

test.describe('Scenario F — Mid-match player disconnect and reconnect', () => {
  test('AI takes over when guest disconnects; reconnect restores control', async (
    {},
    testInfo
  ) => {
    test.setTimeout(90000);
    const f = await setup();
    try {
      const code = await createSession(f.host.page, f.server.url, { playerName: 'Host' });
      await joinSession(f.guest.page, f.server.url, code, 'Guest');

      await configureMatch(f.host.page, {
        battleType: 'deathmatch',
        matchLimitKind: 'time',
        matchLimitValue: 10,
        computerTeams: 0,
      });
      await assignTeam(f.host.page, 0);
      await assignTeam(f.guest.page, 1);

      await setReady(f.host.page, true);
      await setReady(f.guest.page, true);
      await waitForReadyState(f.host.page, true);

      await startMatch(f.host.page);
      await waitForMatchHud(f.guest.page);

      // Guest goes offline.
      await f.guest.context.setOffline(true);

      // Host should still see the match running (AI takes over guest's team).
      await expect(f.host.page.getByTestId('match-hud')).toBeVisible({ timeout: 10000 });

      // Guest reconnects with the same code.
      await f.guest.context.setOffline(false);
      await openClient(f.guest.page, f.server.url, 'Guest');
      await joinSession(f.guest.page, f.server.url, code, 'Guest');

      // Should rejoin the in-progress match.
      await waitForMatchHud(f.guest.page, 20000);

      // Let the match finish.
      await waitForResults(f.host.page, 60000);
      await waitForResults(f.guest.page, 60000);
    } finally {
      await saveIfFailed(f, testInfo);
      await teardown(f);
    }
  });
});
