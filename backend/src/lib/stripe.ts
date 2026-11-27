import Stripe from 'stripe';
import { env } from '../config/env.js';

// One Stripe client per process, in test mode only (env.ts refuses a live key).
// The API version is the one pinned by the installed SDK, so an upgrade of the SDK is the only
// way to change it.
export const stripe = new Stripe(env.STRIPE_SECRET_KEY);
