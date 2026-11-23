import express from 'express';
import { errorHandler, notFound } from './middlewares/error-handler.js';
import { healthRouter } from './modules/health/health.routes.js';

export const app = express();

app.use(express.json());

// One router per module (see backend/README.md).
app.use('/health', healthRouter);

app.use(notFound);
app.use(errorHandler);
