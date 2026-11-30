import express, { Router } from 'express';
import { receiveStripeWebhook } from './stripe.controller.js';

export const stripeRouter = Router();

// The raw body (a Buffer) is needed to check the signature.
stripeRouter.post('/webhook', express.raw({ type: 'application/json' }), receiveStripeWebhook);
