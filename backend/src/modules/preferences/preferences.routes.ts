import { Router } from 'express';
import { env } from '../../config/env.js';
import { requireAuth, requireRole } from '../../middlewares/auth.js';
import { checkOrigin } from '../../middlewares/check-origin.js';
import { getPreferencesController, updatePreferencesController } from './preferences.controller.js';

export const preferencesRouter = Router();

preferencesRouter.use(requireAuth, requireRole('CUSTOMER'));

preferencesRouter.get('/', getPreferencesController);
preferencesRouter.put(
  '/',
  checkOrigin([new URL(env.SITE_ORIGIN).origin]),
  updatePreferencesController,
);
