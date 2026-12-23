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
  expectLobbyPlayer,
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

test.describe('Scenario A — Session creation, invite-code join, invalid code', () => {
  test('host creates a session and sees a 5-character invite code', async ({}, testInfo) => {
    const f = await setup();
    try {
      const code = await createSession(f.host.page, f.server.url, {
        playerName: 'Host',
        visibility: 'private',
      });
      expect(code).toMatch(/^[A-Z0-9]{5}$/);
      await expect(f.host.page.getByTestId('host-badge')).toBeVisible();
      // Start button is only shown once all humans are ready.
      await expect(f.host.page.getByTestId('start-match-button')).toHaveCount(0);
    } finally {
      await saveIfFailed(f, testInfo);
      await teardown(f);
    }
  });

  test('invalid invite code is rejected with an error', async ({}, testInfo) => {
    const f = await setup();
    try {
      await openClient(f.guest.page, f.server.url, 'Guest');
      await f.guest.page.getByTestId('join-code-input').fill('XXXXX');
      await f.guest.page.getByTestId('join-session-button').click();
      await expect(f.guest.page.getByTestId('menu-error')).toContainText('Failed to join session', {
        timeout: 10000,
      });
    } finally {
      await saveIfFailed(f, testInfo);
      await teardown(f);
    }
  });

  test('guest joins with valid code and both clients see the roster', async ({}, testInfo) => {
    const f = await setup();
    try {
      const code = await createSession(f.host.page, f.server.url, {
        playerName: 'Host',
      });
      await openClient(f.guest.page, f.server.url, 'Guest');
      await joinSession(f.guest.page, f.server.url, code, 'Guest');

      await expectLobbyPlayer(f.host.page, 'Guest');
      await expectLobbyPlayer(f.guest.page, 'Host');

      await expect(f.guest.page.getByTestId('start-match-button')).toHaveCount(0);
      await expect(f.host.page.getByTestId('match-config-world')).toBeEnabled();
      await expect(f.guest.page.getByTestId('match-config-world')).toBeDisabled();
    } finally {
      await saveIfFailed(f, testInfo);
      await teardown(f);
    }
  });
});
