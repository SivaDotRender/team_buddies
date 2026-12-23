import { test, expect } from '@playwright/test';
import {
  startServer,
  createBrowserClient,
  saveEvidence,
} from '../fixtures/session.js';
import {
  createSession,
  configureMatch,
  assignTeam,
  setReady,
  waitForReadyState,
  startMatch,
  waitForMatchHud,
  waitForResults,
} from './helpers.js';

const TIMESTAMP = new Date().toISOString();

test.describe('Scenario D — AI teammates and opponents', () => {
  test('human + AI teammate vs AI opponents completes a match', async ({}, testInfo) => {
    test.setTimeout(90000);
    const server = await startServer();
    const host = await createBrowserClient();

    try {
      await createSession(host.page, server.url, { playerName: 'Host' });

      await configureMatch(host.page, {
        battleType: 'deathmatch',
        matchLimitKind: 'time',
        matchLimitValue: 10,
        computerTeams: 2,
      });
      await assignTeam(host.page, 0);

      await setReady(host.page, true);
      await waitForReadyState(host.page, true);

      await startMatch(host.page);
      await waitForMatchHud(host.page);

      // Verify at least one computer team appears in the HUD.
      await expect(host.page.getByTestId('hud-team-2')).toBeVisible({ timeout: 10000 });

      const winner = await waitForResults(host.page, 60000);
      expect(winner).toBeTruthy();
    } finally {
      if (testInfo.status !== 'passed') {
        await saveEvidence(testInfo.title, TIMESTAMP, [host], [server]);
      }
      await host.close();
      await server.stop();
    }
  });
});
