import { app } from './app.js';
import { env } from './config/env.js';
import { logger } from './lib/logger.js';
import { startOutboxSender } from './modules/outbox/outbox.sender.js';

app.listen(env.PORT, () => {
  logger.info(`Site server listening on port ${env.PORT}`);
  // Here and not in app.ts: the tests import the app without sending anything.
  startOutboxSender();
});
