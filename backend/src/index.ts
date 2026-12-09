import { createServer } from 'node:http';
import { app } from './app.js';
import { env } from './config/env.js';
import { logger } from './lib/logger.js';
import { initializeRealtime } from './lib/realtime.js';
import { startOutboxSender } from './modules/outbox/outbox.sender.js';

const httpServer = createServer(app);

initializeRealtime(httpServer);

httpServer.listen(env.PORT, () => {
  logger.info(`Site server listening on port ${env.PORT}`);
  // Keep the outbox sender outside app.ts so importing the app in tests
  // does not start background processing.
  startOutboxSender();
});
