import { Router } from 'express';
import { HttpError } from '../../lib/http-error.js';
import { isDatabaseUp } from './health.service.js';

export const healthRouter = Router();

/** GET /health: read by the store. Answers 503 when the database is unreachable. */
healthRouter.get('/', async (_req, res) => {
  if (!(await isDatabaseUp())) {
    throw new HttpError(503, 'Database unreachable');
  }
  res.status(200).json({ success: true, code: 200, data: { database: 'up' } });
});
