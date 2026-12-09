import type { RequestHandler } from 'express';
import { constructStripeEvent, handleStripeEvent } from './stripe.service.js';

/** POST /stripe/webhook: checks Stripe's signature, then handles the event. */
export const receiveStripeWebhook: RequestHandler = async (req, res) => {
  const event = constructStripeEvent(req.body, req.get('stripe-signature'));
  await handleStripeEvent(event);
  res.status(200).json({ success: true, code: 200, data: null });
};
