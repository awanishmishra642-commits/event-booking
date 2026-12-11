import { createApp } from './app.js';
import { logger } from './shared/logger.js';

/**
 * Process entrypoint: starts the HTTP server and shuts down cleanly on SIGINT/SIGTERM,
 * so in-flight requests finish before the container or dev server stops.
 */
const port = Number(process.env.PORT ?? 4000);
const server = createApp().listen(port, () => {
  logger.info(`API listening on http://localhost:${port}`);
});

function shutdown(signal: NodeJS.Signals): void {
  logger.info({ signal }, 'Shutting down');
  server.close(() => process.exit(0));
  // Force-exit if connections refuse to close.
  setTimeout(() => process.exit(1), 10_000).unref();
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
