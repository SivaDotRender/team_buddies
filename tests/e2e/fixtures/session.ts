import { chromium, type Page, type BrowserContext, type LaunchOptions } from '@playwright/test';
import { spawn, type ChildProcess } from 'node:child_process';
import { createServer } from 'node:net';
import { mkdir, writeFile } from 'node:fs/promises';

export interface ServerFixture {
  url: string;
  stop: () => Promise<void>;
  logs: string[];
}

export interface BrowserClientFixture {
  page: Page;
  context: BrowserContext;
  close: () => Promise<void>;
  consoleLogs: string[];
  networkFailures: string[];
}

const REPO_ROOT = new URL('../../../', import.meta.url).pathname;

/**
 * Find an available TCP port on localhost.
 */
function getFreePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      const port = typeof address === 'object' && address ? address.port : 0;
      server.close(() => resolve(port));
    });
    server.on('error', reject);
  });
}

/**
 * Wait until the server's /health endpoint responds.
 */
async function waitForServer(url: string, timeoutMs = 15000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  const httpUrl = url.replace(/^ws:/, 'http:').replace(/^wss:/, 'https:');
  let lastError: unknown;

  while (Date.now() < deadline) {
    try {
      const res = await fetch(`${httpUrl}/health`);
      if (res.ok) return;
    } catch (err) {
      lastError = err;
    }
    await new Promise((r) => setTimeout(r, 100));
  }

  throw new Error(`Server did not become ready at ${httpUrl}: ${lastError}`);
}

/**
 * Launch the authoritative server on an ephemeral port.
 *
 * The server is started as a child process so each test gets a clean,
 * isolated instance. Server stdout/stderr are captured for failure reports.
 */
export async function startServer(): Promise<ServerFixture> {
  const port = await getFreePort();
  const url = `ws://127.0.0.1:${port}`;
  const logs: string[] = [];

  const proc: ChildProcess = spawn(
    'node',
    ['--import', 'tsx', 'apps/server/src/index.ts'],
    {
      cwd: REPO_ROOT,
      env: {
        ...process.env,
        PORT: String(port),
        NODE_ENV: 'test',
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    }
  );

  const pushLog = (line: string) => {
    logs.push(line);
    // Keep a bounded tail so memory does not grow unbounded in long tests.
    if (logs.length > 5000) logs.shift();
  };

  proc.stdout?.on('data', (chunk: Buffer) => {
    for (const line of chunk.toString('utf8').split('\n')) {
      if (line.trim()) pushLog(`[stdout] ${line}`);
    }
  });

  proc.stderr?.on('data', (chunk: Buffer) => {
    for (const line of chunk.toString('utf8').split('\n')) {
      if (line.trim()) pushLog(`[stderr] ${line}`);
    }
  });

  await waitForServer(url);

  const stop = async () => {
    if (proc.killed) return;
    proc.kill('SIGTERM');
    await new Promise<void>((resolve) => {
      const timer = setTimeout(() => {
        proc.kill('SIGKILL');
        resolve();
      }, 5000);
      proc.on('exit', () => {
        clearTimeout(timer);
        resolve();
      });
    });
  };

  return { url, stop, logs };
}

/**
 * Create an isolated Playwright browser context and a page wired to collect
 * console logs and failed network requests.
 */
export async function createBrowserClient(
  launchOptions?: LaunchOptions
): Promise<BrowserClientFixture> {
  const browser = await chromium.launch(launchOptions);
  const context = await browser.newContext();
  const page = await context.newPage();

  const consoleLogs: string[] = [];
  const networkFailures: string[] = [];

  page.on('console', (msg) => {
    const line = `[${msg.type()}] ${msg.text()}`;
    consoleLogs.push(line);
    if (consoleLogs.length > 5000) consoleLogs.shift();
  });

  page.on('pageerror', (err) => {
    consoleLogs.push(`[pageerror] ${err.message}`);
  });

  page.on('requestfailed', (req) => {
    const line = `${req.method()} ${req.url()} - ${req.failure()?.errorText ?? 'unknown'}`;
    networkFailures.push(line);
  });

  const close = async () => {
    await context.close();
    await browser.close();
  };

  return { page, context, close, consoleLogs, networkFailures };
}

/**
 * On failure, save screenshots, console logs, network failures, and server
 * logs under `reports/qa/e2e/<test-name>/<timestamp>/`.
 */
export async function saveEvidence(
  testName: string,
  timestamp: string,
  clients: BrowserClientFixture[],
  servers: ServerFixture[]
): Promise<string> {
  const baseDir = `${REPO_ROOT}/reports/qa/e2e/${sanitizeName(testName)}/${timestamp}`;
  await mkdir(baseDir, { recursive: true });

  for (let i = 0; i < clients.length; i++) {
    const client = clients[i];
    try {
      await client.page.screenshot({
        path: `${baseDir}/client-${i}-screenshot.png`,
        fullPage: true,
      });
    } catch (err) {
      client.consoleLogs.push(`[evidence] screenshot failed: ${err}`);
    }

    await writeFile(
      `${baseDir}/client-${i}-console.log`,
      client.consoleLogs.join('\n') || '(no console logs)',
      'utf8'
    );
    await writeFile(
      `${baseDir}/client-${i}-network-failures.log`,
      client.networkFailures.join('\n') || '(no network failures)',
      'utf8'
    );
  }

  for (let i = 0; i < servers.length; i++) {
    await writeFile(
      `${baseDir}/server-${i}.log`,
      servers[i].logs.join('\n') || '(no server logs)',
      'utf8'
    );
  }

  return baseDir;
}

function sanitizeName(name: string): string {
  return name.replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 80);
}
