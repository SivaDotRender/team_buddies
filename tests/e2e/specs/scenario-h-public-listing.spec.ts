import { test, expect } from '@playwright/test';
import {
  startServer,
  createBrowserClient,
  saveEvidence,
} from '../fixtures/session.js';
import { createSession, openClient } from './helpers.js';

const TIMESTAMP = new Date().toISOString();

test.describe('Scenario H — Public session listing', () => {
  test('public sessions appear in the browser list', async ({}, testInfo) => {
    const server = await startServer();
    const host = await createBrowserClient();
    const lister = await createBrowserClient();

    try {
      const code = await createSession(host.page, server.url, {
        playerName: 'Host',
        visibility: 'public',
      });

      await openClient(lister.page, server.url, 'Lister');
      await lister.page.getByTestId('list-public-sessions-button').click();

      const sessionItem = lister.page.getByTestId(`public-session-${code}`);
      await expect(sessionItem).toBeVisible({ timeout: 15000 });
      await expect(sessionItem).toContainText('1/');
    } finally {
      if (testInfo.status !== 'passed') {
        await saveEvidence(testInfo.title, TIMESTAMP, [host, lister], [server]);
      }
      await host.close();
      await lister.close();
      await server.stop();
    }
  });
});
