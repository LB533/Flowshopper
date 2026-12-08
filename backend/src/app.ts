import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import { env } from './config/env.js';
import { checkOrigin } from './middlewares/check-origin.js';
import { errorHandler, notFound } from './middlewares/error-handler.js';
import { markSimulatedTraffic } from './middlewares/simulated-traffic.js';
import { authRouter } from './modules/auth/auth.routes.js';
import { cartRouter } from './modules/cart/cart.routes.js';
import { healthRouter } from './modules/health/health.routes.js';
import { checkoutRouter } from './modules/payment/checkout.routes.js';
import { ordersRouter } from './modules/orders/orders.routes.js';
import { stripeRouter } from './modules/payment/stripe.routes.js';
import { productsRouter } from './modules/products/products.routes.js';
import { preferencesRouter } from './modules/preferences/preferences.routes.js';
import { consentsRouter } from './modules/consents/consents.routes.js';
import { analyticsRouter } from './modules/analytics/analytics.routes.js';
import { meDataRouter } from './modules/me-data/me-data.routes.js';
import { backofficeAuthRouter } from './modules/backoffice-auth/backoffice-auth.routes.js';
import { backofficeRouter } from './modules/backoffice/backoffice.routes.js';
import { recommendationsRouter } from './modules/recommendations/recommendations.routes.js';
import { backofficeDataAuthRouter } from './modules/backoffice-data/backoffice-data-auth.routes.js';
import { backofficeDataRouter } from './modules/backoffice-data/backoffice-data.routes.js';

export const app = express();

const siteOrigin = new URL(env.SITE_ORIGIN).origin;

// Only the store may call the server from a browser, with its cookies.
app.use(cors({ origin: siteOrigin, credentials: true }));
// Stripe's webhooks come before express.json() (the signature is computed on the raw body) and
// before checkOrigin (Stripe sends no Origin header: its signature authenticates it).
app.use('/stripe', stripeRouter);
app.use(express.json());
app.use(cookieParser());
app.use(markSimulatedTraffic);
app.use(checkOrigin([siteOrigin]));

// One router per module (see backend/README.md).
app.use('/health', healthRouter);
app.use('/auth', authRouter);
app.use('/products', productsRouter);
app.use('/cart', cartRouter);
app.use('/checkout', checkoutRouter);
app.use('/orders', ordersRouter);
app.use('/me/preferences', preferencesRouter);
app.use('/me/consents', consentsRouter);
app.use('/analytics', analyticsRouter);
app.use('/me/data', meDataRouter);
app.use('/backoffice-auth', backofficeAuthRouter);
app.use('/backoffice', backofficeRouter);
app.use('/recommendations', recommendationsRouter);
app.use('/backoffice-data-auth', backofficeDataAuthRouter);
app.use('/backoffice-data', backofficeDataRouter);

app.use(notFound);
app.use(errorHandler);
