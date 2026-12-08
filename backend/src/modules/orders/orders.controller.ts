import type { RequestHandler } from 'express';
import { currentVillagerId } from '../../middlewares/auth.js';
import { getOrder } from './orders.service.js';

/** GET /orders/:id: one order of the villager, with its lines (the page after the payment). */
export const getOrderHandler: RequestHandler<{ id: string }> = async (req, res) => {
  const data = await getOrder(currentVillagerId(res), req.params.id);
  res.status(200).json({ success: true, code: 200, data });
};
