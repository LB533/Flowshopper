import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { app } from '../../app.js';
import { env } from '../../config/env.js';
import type { AccountRole } from '../../generated/prisma/client.js';
import { resetDatabase, testPrisma as prisma } from '../../test/db.js';
import { createStoreSession } from '../auth/auth.service.js';

const ORIGIN = new URL(env.SITE_ORIGIN).origin;
const PATH = '/me/consents';

beforeEach(resetDatabase);
afterAll(() => prisma.$disconnect());

/** Creates an account with a session, and returns its cookie. */
async function logIn(role: AccountRole = 'CUSTOMER'): Promise<string> {
  const villagerId = role === 'CUSTOMER' ? 'V-consents' : null;

  if (villagerId) {
    await prisma.villager.create({
      data: {
        id: villagerId,
        pseudonym: 'Villager-consents',
        origin: 'SIGNUP',
      },
    });
  }

  const account = await prisma.account.create({
    data: {
      email: 'consents@nook.test',
      passwordHash: 'unused',
      role,
      villagerId,
    },
  });

  const { token } = await createStoreSession(account.id);

  return `fs_store=${token}`;
}

/** Returns the data payload of an API response. */
function data(res: request.Response): Record<string, unknown> {
  return (res.body as { data: Record<string, unknown> }).data;
}

function get(cookie: string) {
  return request(app).get(PATH).set('Cookie', cookie);
}

function post(cookie: string, body: object) {
  return request(app).post(PATH).set('Origin', ORIGIN).set('Cookie', cookie).send(body);
}

describe('GET /me/consents', () => {
  it('answers 401 without a session', async () => {
    const res = await request(app).get(PATH);

    expect(res.status).toBe(401);
  });

  it('answers 403 to a staff account', async () => {
    const cookie = await logIn('ADMIN');

    const res = await get(cookie);

    expect(res.status).toBe(403);
  });

  it('returns false for purposes never answered', async () => {
    const cookie = await logIn();

    const res = await get(cookie);

    expect(res.status).toBe(200);
    expect(data(res)).toEqual({
      PERSONALIZATION: false,
      ANALYTICS: false,
    });
  });
});

describe('POST /me/consents', () => {
  it('answers 401 without a session', async () => {
    const res = await request(app).post(PATH).set('Origin', ORIGIN).send({
      purpose: 'PERSONALIZATION',
      granted: true,
      textVersion: '1',
    });

    expect(res.status).toBe(401);
  });

  it('records a consent without modifying previous history', async () => {
    const cookie = await logIn();

    const first = await post(cookie, {
      purpose: 'PERSONALIZATION',
      granted: true,
      textVersion: '1',
    });

    expect(first.status).toBe(201);
    expect(data(first).PERSONALIZATION).toBe(true);

    const withdrawal = await post(cookie, {
      purpose: 'PERSONALIZATION',
      granted: false,
      textVersion: '1',
    });

    expect(withdrawal.status).toBe(201);
    expect(data(withdrawal).PERSONALIZATION).toBe(false);

    const renewed = await post(cookie, {
      purpose: 'PERSONALIZATION',
      granted: true,
      textVersion: '2',
    });

    expect(renewed.status).toBe(201);
    expect(data(renewed).PERSONALIZATION).toBe(true);

    const history = await prisma.consent.findMany({
      where: { villagerId: 'V-consents' },
      orderBy: { createdAt: 'asc' },
      select: {
        purpose: true,
        granted: true,
        textVersion: true,
      },
    });

    expect(history).toHaveLength(3);
    expect(history).toEqual([
      {
        purpose: 'PERSONALIZATION',
        granted: true,
        textVersion: '1',
      },
      {
        purpose: 'PERSONALIZATION',
        granted: false,
        textVersion: '1',
      },
      {
        purpose: 'PERSONALIZATION',
        granted: true,
        textVersion: '2',
      },
    ]);
  });

  it('creates an erasure request when personalization is withdrawn', async () => {
    const cookie = await logIn();

    await post(cookie, {
      purpose: 'PERSONALIZATION',
      granted: true,
      textVersion: '1',
    });

    await post(cookie, {
      purpose: 'PERSONALIZATION',
      granted: false,
      textVersion: '1',
    });

    const erasureRequests = await prisma.erasureRequest.findMany({
      select: {
        status: true,
        pendingVillagerId: true,
        villagerPseudonym: true,
      },
    });

    expect(erasureRequests).toEqual([
      {
        status: 'SITE_DONE',
        pendingVillagerId: 'V-consents',
        villagerPseudonym: 'Villager-consents',
      },
    ]);
  });

  it('does not create an erasure request when personalization was never granted', async () => {
    const cookie = await logIn();

    await post(cookie, {
      purpose: 'PERSONALIZATION',
      granted: false,
      textVersion: '1',
    });

    expect(await prisma.erasureRequest.count()).toBe(0);
  });

  it.each([
    { purpose: 'UNKNOWN', granted: true, textVersion: '1' },
    { purpose: 'ANALYTICS', granted: 'yes', textVersion: '1' },
    { purpose: 'ANALYTICS', granted: true, textVersion: '' },
    { purpose: 'ANALYTICS', granted: true, textVersion: '1', extra: true },
  ])('rejects invalid consent data: %j', async (body) => {
    const cookie = await logIn();

    const res = await post(cookie, body);

    expect(res.status).toBe(400);
    expect(await prisma.consent.count()).toBe(0);
  });
});

describe('POST /me/consents, the events for the AI', () => {
  it('deletes the events not sent yet when personalization is withdrawn', async () => {
    const cookie = await logIn();
    await post(cookie, { purpose: 'PERSONALIZATION', granted: true, textVersion: '1.0' });
    const event = { villagerId: 'V-consents', type: 'cart_item_added', contractVersion: '1.0.0' };
    await prisma.outboxEvent.createMany({
      data: [
        { ...event, payload: {}, status: 'SENT' },
        { ...event, payload: {}, status: 'PENDING' },
        { ...event, payload: {}, status: 'FAILED' },
      ],
    });

    await post(cookie, { purpose: 'PERSONALIZATION', granted: false, textVersion: '1.0' });

    // The sent one stays: the AI erases it.
    expect(await prisma.outboxEvent.findMany({ select: { status: true } })).toEqual([
      { status: 'SENT' },
    ]);
    expect(await prisma.erasureRequest.count({ where: { pendingVillagerId: 'V-consents' } })).toBe(
      1,
    );
  });
});
