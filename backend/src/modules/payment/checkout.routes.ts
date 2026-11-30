import { Router } from 'express';
import { requireAuth } from '../../middlewares/auth.js';
import { startCheckout } from './checkout.controller.js';

export const checkoutRouter = Router();

checkoutRouter.post('/', requireAuth, startCheckout);
