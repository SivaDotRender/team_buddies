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
} from './helpers.js';

const TIMESTAMP = new Date().toISOString();

test.describe('Performance smoke — client frame rate', () => {
  test('match renders 60 frames within 20 seconds in headless Chromium', async (
    {},
    testInfo
  ) => {
    const server = await startServer();
    const host = await createBrowserClient({
      args: [
        '--disable-background-timer-throttling',
        '--disable-frame-rate-limit',
        '--disable-renderer-backgrounding',
        '--disable-backgrounding-occluded-windows',
      ],
    });

    try {
      await createSession(host.page, server.url, { playerName: 'Host' });
      await configureMatch(host.page, {
        battleType: 'deathmatch',
        matchLimitKind: 'time',
        matchLimitValue: 60,
        computerTeams: 1,
      });
      await assignTeam(host.page, 0);
      await setReady(host.page, true);
      await waitForReadyState(host.page, true);

      await startMatch(host.page);
      await waitForMatchHud(host.page);

      // Let the scene settle for a second before measuring.
      await host.page.waitForTimeout(1000);

      const elapsedMs = await host.page.evaluate(async () => {
        const targetFrames = 60;
        let frames = 0;
        const start = performance.now();

        return new Promise<number>((resolve) => {
          function frame() {
            frames++;
            if (frames < targetFrames) {
              requestAnimationFrame(frame);
            } else {
              resolve(performance.now() - start);
            }
          }
          requestAnimationFrame(frame);
        });
      });

      expect(elapsedMs).toBeLessThanOrEqual(20000);
    } finally {
      if (testInfo.status !== 'passed') {
        await saveEvidence(testInfo.title, TIMESTAMP, [host], [server]);
      }
      await host.close();
      await server.stop();
    }
  });
});
