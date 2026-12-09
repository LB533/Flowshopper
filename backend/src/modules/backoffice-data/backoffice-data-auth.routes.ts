import { Router } from 'express';
import { requireBackofficeDataAuth } from '../../middlewares/backoffice-data-auth.js';
import {
  getBackofficeDataMe,
  logInBackofficeDataUser,
  logOutBackofficeDataUser,
} from './backoffice-data-auth.controller.js';

export const backofficeDataAuthRouter = Router();

backofficeDataAuthRouter.post('/login', logInBackofficeDataUser);
backofficeDataAuthRouter.get('/me', requireBackofficeDataAuth, getBackofficeDataMe);
backofficeDataAuthRouter.post('/logout', requireBackofficeDataAuth, logOutBackofficeDataUser);
