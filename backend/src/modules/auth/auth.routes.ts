import { Router } from 'express';
import { requireAuth } from '../../middlewares/auth.js';
import { limitAttempts } from '../../middlewares/rate-limit.js';
import { getMe, logInUser, logOutUser, renewSession, signUpUser } from './auth.controller.js';

export const authRouter = Router();

authRouter.post('/signup', limitAttempts, signUpUser);
authRouter.post('/login', limitAttempts, logInUser);
authRouter.get('/me', requireAuth, getMe);
authRouter.post('/renew', requireAuth, renewSession);
authRouter.post('/logout', requireAuth, logOutUser);
