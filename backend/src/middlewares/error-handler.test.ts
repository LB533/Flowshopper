import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { HttpError } from '../lib/http-error.js';
import { errorHandler, notFound } from './error-handler.js';

/** A small app with one route per kind of error, behind the real middlewares. */
function buildApp() {
  const app = express();
  app.use(express.json());
  app.post('/validated', (req) => {
    z.object({ quantity: z.number().int().positive() }).parse(req.body);
  });
  app.get('/missing', () => {
    throw new HttpError(404, 'Product not found');
  });
  app.get('/boom', () => {
    throw new Error('secret internal detail');
  });
  app.use(notFound);
  app.use(errorHandler);
  return app;
}

describe('errorHandler', () => {
  it('lists the invalid fields of a zod error with 400', async () => {
    const res = await request(buildApp()).post('/validated').send({ quantity: -1 });

    expect(res.status).toBe(400);
    expect(res.body).toMatchObject({
      success: false,
      code: 400,
      message: 'Invalid request',
      errors: [{ field: 'quantity' }],
    });
  });

  it('sends the status and message of an HttpError', async () => {
    const res = await request(buildApp()).get('/missing');

    expect(res.status).toBe(404);
    expect(res.body).toEqual({ success: false, code: 404, message: 'Product not found' });
  });

  it('answers 400 to a body that is not valid JSON', async () => {
    const res = await request(buildApp())
      .post('/validated')
      .set('Content-Type', 'application/json')
      .send('{ not json');

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ success: false, code: 400, message: 'Invalid JSON body' });
  });

  it('returns 500 without leaking the error message', async () => {
    const res = await request(buildApp()).get('/boom');

    expect(res.status).toBe(500);
    expect(res.body).toEqual({ success: false, code: 500, message: 'Internal server error' });
    expect(JSON.stringify(res.body)).not.toContain('secret');
  });
});

describe('notFound', () => {
  it('answers 404 to an unknown path', async () => {
    const res = await request(buildApp()).get('/does-not-exist');

    expect(res.status).toBe(404);
    expect(res.body).toEqual({ success: false, code: 404, message: 'Route not found' });
  });
});
