import { Router } from 'express';
import { requireAuth, requireRole } from '../../middlewares/auth.js';
import {
  createAnalyticsSessionController,
  recordAnalyticsController,
} from './analytics.controller.js';

export const analyticsRouter = Router();

analyticsRouter.use(requireAuth, requireRole('CUSTOMER'));

analyticsRouter.post('/session', createAnalyticsSessionController);
analyticsRouter.post('/', recordAnalyticsController);
