import type { ErrorRequestHandler, RequestHandler } from 'express';
import { ZodError } from 'zod';
import { HttpError } from '../lib/http-error.js';
import { logger } from '../lib/logger.js';

/** Answers 404 for any path that no module handles. */
export const notFound: RequestHandler = (_req, res) => {
  res.status(404).json({ success: false, code: 404, message: 'Route not found' });
};

/** Last middleware: turns every error into `{ success: false, code, message }`. */
// eslint-disable-next-line max-params -- Express recognizes an error handler by its 4 parameters.
export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof ZodError) {
    const errors = err.issues.map((issue) => ({
      field: issue.path.map(String).join('.'),
      message: issue.message,
    }));
    res.status(400).json({ success: false, code: 400, message: 'Invalid request', errors });
    return;
  }
  if (err instanceof HttpError) {
    res.status(err.status).json({ success: false, code: err.status, message: err.message });
    return;
  }
  // Thrown by express.json() when the body is not valid JSON.
  if (err instanceof SyntaxError && 'body' in err) {
    res.status(400).json({ success: false, code: 400, message: 'Invalid JSON body' });
    return;
  }
  // Never send internal details (stack traces, SQL) to the client: they only go to the logs.
  logger.error({ err }, 'Unhandled error');
  res.status(500).json({ success: false, code: 500, message: 'Internal server error' });
};
