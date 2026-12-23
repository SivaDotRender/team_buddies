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

test.describe('Scenario B — Configuration, team assignment, ready-up, start', () => {
  test('host-only config, team assignment, ready invalidation, and match start', async (
    {},
    testInfo
  ) => {
    const f = await setup();
    try {
      const code = await createSession(f.host.page, f.server.url, { playerName: 'Host' });
      await joinSession(f.guest.page, f.server.url, code, 'Guest');

      // Host changes configuration.
      await configureMatch(f.host.page, {
        worldId: 'park',
        mapId: 'battle-hill',
        battleType: 'deathmatch',
        recipeSetId: 'park-area',
        matchLimitKind: 'time',
        matchLimitValue: 120,
        computerTeams: 1,
      });

      // Guest cannot change configuration.
      await expect(f.guest.page.getByTestId('match-config-world')).toBeDisabled();

      // Assign guest to team 1 (Blue).
      await assignTeam(f.guest.page, 1);
      await expect(f.host.page.getByTestId('team-members-1')).toContainText('Guest');

      // Both ready.
      await setReady(f.host.page, true);
      await setReady(f.guest.page, true);
      await waitForReadyState(f.host.page, true);
      await waitForReadyState(f.guest.page, true);

      // Config change invalidates readiness.
      await configureMatch(f.host.page, { matchLimitValue: 180 });
      await waitForReadyState(f.host.page, false);
      await waitForReadyState(f.guest.page, false);

      // Ready again and start.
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
