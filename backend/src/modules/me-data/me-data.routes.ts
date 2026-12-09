import { Router } from 'express';
import { requireAuth, requireRole } from '../../middlewares/auth.js';
import { deleteMyDataHandler, getMyDataHandler } from './me-data.controller.js';

export const meDataRouter = Router();

meDataRouter.get('/', requireAuth, requireRole('CUSTOMER'), getMyDataHandler);

meDataRouter.delete('/', deleteMyDataHandler);
