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

test.describe('Scenario C — Combat and crate loop (two human players)', () => {
  test('two humans start a deathmatch and reach results', async ({}, testInfo) => {
    test.setTimeout(90000);
    const f = await setup();
    try {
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

      // Focus the match containers so keyboard events reach the input samplers.
      await f.host.page.click('[data-testid="match-screen"]');
      await f.guest.page.click('[data-testid="match-screen"]');

      // Drive both players for a few seconds to exercise movement/fire.
      await Promise.all([
        driveCombat(f.host.page),
        driveCombat(f.guest.page),
      ]);

      const hostWinner = await waitForResults(f.host.page, 60000);
      const guestWinner = await waitForResults(f.guest.page, 60000);
      expect(hostWinner).toBeTruthy();
      expect(guestWinner).toBe(hostWinner);
    } finally {
      await saveIfFailed(f, testInfo);
      await teardown(f);
    }
  });
});

async function driveCombat(page: import('@playwright/test').Page): Promise<void> {
  await page.keyboard.down('w');
  await page.keyboard.down('d');
  await page.waitForTimeout(1500);
  await page.keyboard.up('d');
  await page.keyboard.up('w');

  await page.keyboard.down('f');
  await page.waitForTimeout(500);
  await page.keyboard.up('f');
}
