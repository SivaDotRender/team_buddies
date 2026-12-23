import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const __dirname = dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      '@team-buddies/game-core': resolve(__dirname, '../../packages/game-core/src/index.ts'),
      '@team-buddies/game-protocol': resolve(
        __dirname,
        '../../packages/game-protocol/src/index.ts'
      ),
    },
  },
  test: {
    globals: false,
    environment: 'node',
    include: ['src/**/*.test.ts'],
    // Run Colyseus integration tests in threads so @pm2/io does not hijack
    // Vitest's child-process IPC channel.
    pool: 'threads',
    poolOptions: {
      threads: {
        singleThread: true,
      },
    },
    testTimeout: 10000,
  },
});
