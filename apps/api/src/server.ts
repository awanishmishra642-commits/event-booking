import { createApp } from './app.js';
import { loadConfig } from './config/env.js';
import { buildContainer } from './container.js';
import { logger } from './shared/logger.js';

/**
 * Process entrypoint: validates config, wires dependencies, starts the HTTP server,
 * and shuts down cleanly on SIGINT/SIGTERM so in-flight requests finish first.
 */
const config = loadConfig();
const { deps, db } = buildContainer(config);

const server = createApp(deps).listen(config.port, () => {
  logger.info(`API listening on http://localhost:${config.port}`);
});

function shutdown(signal: NodeJS.Signals): void {
  logger.info({ signal }, 'Shutting down');
  server.close(async () => {
    await db.$disconnect();
    process.exit(0);
  });
  // Force-exit if connections refuse to close.
  setTimeout(() => process.exit(1), 10_000).unref();
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
