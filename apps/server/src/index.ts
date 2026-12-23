import { createServerApp } from './server.js';

const PORT = process.env.PORT ? Number(process.env.PORT) : 2567;

const { start } = createServerApp();
start(PORT).catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
