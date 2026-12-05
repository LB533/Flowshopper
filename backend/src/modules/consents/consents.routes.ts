import { Router } from 'express';
import { requireAuth, requireRole } from '../../middlewares/auth.js';
import { getConsentsController, postConsentController } from './consents.controller.js';

export const consentsRouter = Router();

consentsRouter.use(requireAuth, requireRole('CUSTOMER'));

consentsRouter.get('/', getConsentsController);
consentsRouter.post('/', postConsentController);
