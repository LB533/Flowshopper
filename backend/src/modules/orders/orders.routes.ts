import { Router } from 'express';
import { requireAuth, requireRole } from '../../middlewares/auth.js';
import { getOrderHandler } from './orders.controller.js';

export const ordersRouter = Router();

ordersRouter.get('/:id', requireAuth, requireRole('CUSTOMER'), getOrderHandler);
