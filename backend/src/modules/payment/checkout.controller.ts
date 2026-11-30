import type { RequestHandler } from 'express';
import { currentVillagerId } from '../../middlewares/auth.js';
import { checkoutCart } from './checkout.service.js';

/** POST /checkout: opens the payment of the villager's cart. */
export const startCheckout: RequestHandler = async (_req, res) => {
  const data = await checkoutCart(currentVillagerId(res));
  res.status(201).json({ success: true, code: 201, data });
};
