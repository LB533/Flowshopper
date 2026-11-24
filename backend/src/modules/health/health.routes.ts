import { Router } from 'express';
import { isDatabaseUp } from './health.service.js';

export const healthRouter = Router();

// Used by the Docker healthcheck. Returns 503 when the database is unreachable.
healthRouter.get('/', async (_req, res) => {
  if (await isDatabaseUp()) {
    res.json({ status: 'ok', database: 'up' });
  } else {
    res.status(503).json({ status: 'error', database: 'down' });
  }
});
