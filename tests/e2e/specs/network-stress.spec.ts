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

/**
 * Inject a WebSocket wrapper that simulates ~100 ms latency and ~1% packet
 * loss at the application layer. This exercises the client/server netcode
 * without requiring a separate TCP proxy.
 *
 * The Colyseus client reuses its outbound buffer between sends, so a deferred
 * `send` must snapshot the payload first. Passing the original reference after
 * a delay transmits bytes that have already been overwritten; the server then
 * rejects the frame with `Error: Data read, but end of buffer not reached` and
 * closes the socket, which looks like a random host disconnect.
 */
async function installWsThrottle(page: import('@playwright/test').Page): Promise<void> {
  await page.addInitScript(() => {
    const OriginalWebSocket = window.WebSocket;
    const LATENCY_MS = 100;
    const DROP_PROBABILITY = 0.01;

    const snapshot = (
      data: string | ArrayBufferLike | Blob | ArrayBufferView
    ): string | ArrayBufferLike | Blob | ArrayBufferView => {
      if (typeof data === 'string') return data;
      if (data instanceof ArrayBuffer) return data.slice(0);
      if (ArrayBuffer.isView(data)) {
        return new Uint8Array(data.buffer, data.byteOffset, data.byteLength).slice();
      }
      // Blob payloads are immutable; no copy needed.
      return data;
    };

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (window as any).WebSocket = class ThrottledWebSocket extends OriginalWebSocket {
      private dropRandom = (): boolean => Math.random() < DROP_PROBABILITY;

      constructor(url: string | URL, protocols?: string | string[]) {
        super(url, protocols);
      }

      send(data: string | ArrayBufferLike | Blob | ArrayBufferView): void {
        if (this.dropRandom()) return;
        const payload = snapshot(data);
        setTimeout(() => {
          // The socket may have closed while the message was in flight.
          if (this.readyState === OriginalWebSocket.OPEN) {
            super.send(payload);
          }
        }, LATENCY_MS);
      }
    };
  });
}

test.describe('Network stress — latency and packet loss', () => {
  test('two-client match completes under 100 ms latency and 1% drop', async (
    {},
    testInfo
  ) => {
    // 100 ms injected latency slows the join/setup path and the 20 s match;
    // the default 30 s budget is too tight.
    test.setTimeout(120000);
    const f = await setup();
    try {
      await installWsThrottle(f.host.page);
      await installWsThrottle(f.guest.page);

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

      const hostWinner = await waitForResults(f.host.page, 90000);
      const guestWinner = await waitForResults(f.guest.page, 90000);
      expect(hostWinner).toBe(guestWinner);
    } finally {
      await saveIfFailed(f, testInfo);
      await teardown(f);
    }
  });
});
