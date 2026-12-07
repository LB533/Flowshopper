import { Router } from 'express';
import { requireBackofficeAuth } from '../../middlewares/backoffice-auth.js';
import { limitAttempts } from '../../middlewares/rate-limit.js';
import {
  getBackofficeMe,
  logInBackofficeUser,
  logOutBackofficeUser,
} from './backoffice-auth.controller.js';

export const backofficeAuthRouter = Router();

backofficeAuthRouter.post('/login', limitAttempts, logInBackofficeUser);
backofficeAuthRouter.get('/me', requireBackofficeAuth, getBackofficeMe);
backofficeAuthRouter.post('/logout', requireBackofficeAuth, logOutBackofficeUser);
