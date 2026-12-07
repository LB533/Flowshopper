import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { app } from '../../app.js';
import { env } from '../../config/env.js';
import type { AccountRole } from '../../generated/prisma/client.js';
import { hashPassword } from '../../lib/password.js';
import { resetDatabase, testPrisma as prisma } from '../../test/db.js';
import { createProduct } from '../../test/fixtures.js';

const ORIGIN = new URL(env.SITE_ORIGIN).origin;
const PASSWORD = 'a long enough password';
const FROM = '2026-03-01T00:00:00.000Z';
const TO = '2026-04-01T00:00:00.000Z';

const errorResponseSchema = z.object({
  success: z.literal(false),
  code: z.number(),
  message: z.string(),
});

const salesProductSchema = z.object({
  productId: z.string(),
  name: z.string(),
  brand: z.string().nullable(),
  unitsSold: z.number(),
  revenueCents: z.number(),
});

const salesResponseSchema = z.object({
  success: z.literal(true),
  code: z.number(),
  data: z.object({
    period: z.object({
      from: z.string(),
      to: z.string(),
    }),
    totalUnitsSold: z.number(),
    totalRevenueCents: z.number(),
    bestSellers: z.object({
      chart: z.array(salesProductSchema),
      table: z.array(salesProductSchema),
    }),
    worstSellers: z.object({
      chart: z.array(salesProductSchema),
      table: z.array(salesProductSchema),
    }),
  }),
});

const stockRowSchema = z.object({
  productId: z.string(),
  name: z.string(),
  brand: z.string().nullable(),
  quantity: z.number(),
  alertThreshold: z.number().nullable(),
  status: z.object({
    status: z.enum(['IN_STOCK', 'LOW', 'OUT_OF_STOCK']),
    remaining: z.number().optional(),
  }),
  updatedAt: z.string().nullable().or(z.date().nullable()),
  alert: z.boolean(),
  alertType: z.enum(['MISSING_STOCK', 'OUT_OF_STOCK', 'LOW_STOCK']).nullable(),
});

const stockResponseSchema = z.object({
  success: z.literal(true),
  code: z.number(),
  data: z.object({
    stockLevels: z.object({
      chart: z.array(stockRowSchema),
      table: z.array(stockRowSchema),
    }),
    alerts: z.object({
      chart: z.array(stockRowSchema),
      table: z.array(stockRowSchema),
    }),
  }),
});

const stockAlertsResponseSchema = z.object({
  success: z.literal(true),
  code: z.number(),
  data: z.array(stockRowSchema),
});

beforeEach(resetDatabase);
afterAll(() => prisma.$disconnect());

/** Creates an account with the password used by these tests. */
async function createAccount(email: string, role: AccountRole) {
  return prisma.account.create({
    data: {
      email,
      passwordHash: await hashPassword(PASSWORD),
      role,
      villagerId: null,
    },
  });
}

/** Sends a back-office login request with the allowed origin. */
function post(path: string) {
  return request(app).post(path).set('Origin', ORIGIN);
}

/** Extracts the back-office cookie from a login response. */
function sessionCookie(res: request.Response): string {
  const header: unknown = res.headers['set-cookie'];
  const cookies = Array.isArray(header) ? header.map(String) : [];
  const cookie = cookies.find(
    (value) => value.startsWith('fs_backoffice=') && !value.startsWith('fs_backoffice=;'),
  );

  if (!cookie) throw new Error('No fs_backoffice cookie in the response');

  return cookie.split(';')[0];
}

/** Creates an authenticated back-office session for an account. */
async function logInAs(email: string, role: AccountRole = 'ADMIN'): Promise<string> {
  await createAccount(email, role);

  const res = await post('/backoffice-auth/login').send({
    email,
    password: PASSWORD,
  });

  expect(res.status).toBe(200);

  return sessionCookie(res);
}

/** Creates an order with its items and confirmation timestamp. */
async function createOrder(input: {
  id: string;
  confirmedAt: Date;
  status?: 'CONFIRMED' | 'PENDING' | 'CANCELLED' | 'EXPIRED';
  source?: 'HISTORY' | 'SITE';
  items: { productId: string; quantity: number; unitPriceCents: number }[];
}) {
  return prisma.order.create({
    data: {
      id: input.id,
      status: input.status ?? 'CONFIRMED',
      source: input.source ?? 'SITE',
      confirmedAt: input.confirmedAt,
      totalCents: input.items.reduce(
        (total, item) => total + item.quantity * item.unitPriceCents,
        0,
      ),
      items: { create: input.items },
    },
  });
}

describe('back-office authorization', () => {
  it.each([
    ['ADMIN', 'admin@nook.test'],
    ['STORE_MANAGER', 'manager@nook.test'],
  ] as const)('allows %s to access the dashboard', async (role, email) => {
    const cookie = await logInAs(email, role);

    const res = await request(app).get('/backoffice/stock').set('Cookie', cookie);

    expect(res.status).toBe(200);
  });

  it.each(['CUSTOMER', 'DATA_STEWARD', 'PRODUCT_ANALYST'] as const)(
    'refuses %s accounts',
    async (role) => {
      const email = `${role.toLowerCase()}@nook.test`;
      await createAccount(email, role);

      const res = await post('/backoffice-auth/login').send({
        email,
        password: PASSWORD,
      });

      expect(res.status).toBe(401);
    },
  );

  it('refuses dashboard access without a session', async () => {
    const res = await request(app).get('/backoffice/sales').query({
      from: FROM,
      to: TO,
    });

    expect(res.status).toBe(401);

    const body = errorResponseSchema.parse(res.body);

    expect(body).toMatchObject({
      success: false,
      code: 401,
    });
  });
});

describe('GET /backoffice/sales', () => {
  beforeEach(async () => {
    await createProduct({
      id: 'P-A',
      name: 'Apple juice',
      priceCents: 200,
      stock: 20,
    });

    await createProduct({
      id: 'P-B',
      name: 'Banana bread',
      priceCents: 500,
      stock: 20,
    });

    await createProduct({
      id: 'P-ZERO',
      name: 'Zero sales product',
      priceCents: 300,
      stock: 20,
    });
  });

  it('calculates units and revenue for confirmed orders in the selected period', async () => {
    const cookie = await logInAs('sales-admin@nook.test');

    await createOrder({
      id: 'ORDER-START',
      confirmedAt: new Date(FROM),
      items: [
        { productId: 'P-A', quantity: 3, unitPriceCents: 200 },
        { productId: 'P-B', quantity: 2, unitPriceCents: 500 },
      ],
    });

    await createOrder({
      id: 'ORDER-END',
      confirmedAt: new Date(TO),
      items: [{ productId: 'P-A', quantity: 100, unitPriceCents: 200 }],
    });

    await createOrder({
      id: 'ORDER-PENDING',
      confirmedAt: new Date('2026-03-15T12:00:00.000Z'),
      status: 'PENDING',
      items: [{ productId: 'P-A', quantity: 50, unitPriceCents: 200 }],
    });

    await createOrder({
      id: 'ORDER-HISTORY',
      confirmedAt: new Date('2026-03-20T12:00:00.000Z'),
      source: 'HISTORY',
      items: [{ productId: 'P-B', quantity: 1, unitPriceCents: 500 }],
    });

    const res = await request(app)
      .get('/backoffice/sales')
      .query({ from: FROM, to: TO })
      .set('Cookie', cookie);

    expect(res.status).toBe(200);

    const body = salesResponseSchema.parse(res.body);

    expect(body.data).toMatchObject({
      totalUnitsSold: 6,
      totalRevenueCents: 2100,
      bestSellers: {
        chart: [
          {
            productId: 'P-A',
            name: 'Apple juice',
            unitsSold: 3,
            revenueCents: 600,
          },
          {
            productId: 'P-B',
            name: 'Banana bread',
            unitsSold: 3,
            revenueCents: 1500,
          },
        ],
      },
      worstSellers: {
        chart: [
          {
            productId: 'P-ZERO',
            name: 'Zero sales product',
            unitsSold: 0,
            revenueCents: 0,
          },
          {
            productId: 'P-A',
            name: 'Apple juice',
            unitsSold: 3,
            revenueCents: 600,
          },
          {
            productId: 'P-B',
            name: 'Banana bread',
            unitsSold: 3,
            revenueCents: 1500,
          },
        ],
      },
    });

    expect(body.data.bestSellers.table).toEqual(body.data.bestSellers.chart);
    expect(body.data.worstSellers.table).toEqual(body.data.worstSellers.chart);
  });

  it('returns 400 for an invalid reporting period', async () => {
    const cookie = await logInAs('invalid-period@nook.test');

    const res = await request(app)
      .get('/backoffice/sales')
      .query({
        from: TO,
        to: FROM,
      })
      .set('Cookie', cookie);

    expect(res.status).toBe(400);
  });

  it('returns 400 when dates are missing or malformed', async () => {
    const cookie = await logInAs('missing-dates@nook.test');

    const missing = await request(app).get('/backoffice/sales').set('Cookie', cookie);

    const malformed = await request(app)
      .get('/backoffice/sales')
      .query({ from: 'not-a-date', to: TO })
      .set('Cookie', cookie);

    expect(missing.status).toBe(400);
    expect(malformed.status).toBe(400);
  });

  it('returns an empty best-sellers list when there are no sales', async () => {
    const cookie = await logInAs('empty-sales@nook.test');

    const res = await request(app)
      .get('/backoffice/sales')
      .query({ from: FROM, to: TO })
      .set('Cookie', cookie);

    expect(res.status).toBe(200);

    const body = salesResponseSchema.parse(res.body);

    expect(body.data.totalUnitsSold).toBe(0);
    expect(body.data.totalRevenueCents).toBe(0);
    expect(body.data.bestSellers.chart).toEqual([]);
    expect(body.data.worstSellers.chart.length).toBe(3);
  });
});

describe('GET /backoffice/stock', () => {
  beforeEach(async () => {
    await createProduct({
      id: 'P-IN-STOCK',
      name: 'Available product',
      priceCents: 200,
      stock: 20,
    });

    await createProduct({
      id: 'P-LOW',
      name: 'Low stock product',
      priceCents: 300,
      stock: 3,
    });

    await createProduct({
      id: 'P-EMPTY',
      name: 'Empty product',
      priceCents: 400,
      stock: 0,
    });

    await createProduct({
      id: 'P-MISSING',
      name: 'Missing stock product',
      priceCents: 500,
      stock: 10,
    });

    await prisma.stock.delete({
      where: { productId: 'P-MISSING' },
    });
  });

  it('returns stock levels and matching chart and table data', async () => {
    const cookie = await logInAs('stock-admin@nook.test');

    const res = await request(app).get('/backoffice/stock').set('Cookie', cookie);

    expect(res.status).toBe(200);

    const body = stockResponseSchema.parse(res.body);
    const rows = body.data.stockLevels.table;
    const stockOf = (id: string) => rows.find((row) => row.productId === id);

    expect(stockOf('P-IN-STOCK')).toMatchObject({
      quantity: 20,
      alertThreshold: 5,
      alert: false,
      status: { status: 'IN_STOCK' },
    });

    expect(stockOf('P-LOW')).toMatchObject({
      quantity: 3,
      alertThreshold: 5,
      alert: true,
      alertType: 'LOW_STOCK',
      status: { status: 'LOW', remaining: 3 },
    });

    expect(stockOf('P-EMPTY')).toMatchObject({
      quantity: 0,
      alert: true,
      alertType: 'OUT_OF_STOCK',
      status: { status: 'OUT_OF_STOCK' },
    });

    expect(stockOf('P-MISSING')).toMatchObject({
      quantity: 0,
      alertThreshold: null,
      alert: true,
      alertType: 'MISSING_STOCK',
      status: { status: 'OUT_OF_STOCK' },
    });

    expect(body.data.stockLevels.chart).toEqual(body.data.stockLevels.table);
    expect(body.data.alerts.chart).toEqual(body.data.alerts.table);
  });

  it('returns only products requiring stock alerts', async () => {
    const cookie = await logInAs('alerts-admin@nook.test');

    const res = await request(app).get('/backoffice/stock/alerts').set('Cookie', cookie);

    expect(res.status).toBe(200);

    const body = stockAlertsResponseSchema.parse(res.body);

    expect(body.data.map((row) => row.productId)).toEqual(['P-EMPTY', 'P-LOW', 'P-MISSING']);
  });

  it('includes products exactly at their alert threshold', async () => {
    await prisma.stock.update({
      where: { productId: 'P-IN-STOCK' },
      data: { quantity: 5, alertThreshold: 5 },
    });

    const cookie = await logInAs('threshold-admin@nook.test');

    const res = await request(app).get('/backoffice/stock/alerts').set('Cookie', cookie);

    expect(res.status).toBe(200);

    const body = stockAlertsResponseSchema.parse(res.body);

    expect(body.data.map((row) => row.productId)).toContain('P-IN-STOCK');
  });
});
