import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { app } from '../../app.js';
import { env } from '../../config/env.js';
import { resetDatabase, testPrisma as prisma } from '../../test/db.js';
import { createVillager, loginAs } from '../../test/fixtures.js';

const ORIGIN = new URL(env.SITE_ORIGIN).origin;
const PATH = '/analytics';

const EVENT_ID = '550e8400-e29b-41d4-a716-446655440000';

const event = {
  id: EVENT_ID,
  name: 'feature_used',
  feature: 'product_search',
  props: { source: 'home' },
};

const sessionResponseSchema = z.object({
  data: z.object({
    sessionId: z.uuid(),
  }),
});

const analyticsResponseSchema = z.object({
  data: z.object({
    stored: z.number(),
  }),
});

beforeEach(resetDatabase);

afterAll(async () => {
  await prisma.$disconnect();
});

/** Creates an authenticated customer and its villager. */
async function createCustomerSession(): Promise<string> {
  await createVillager('V-1');

  return loginAs({
    email: 'customer@example.com',
    villagerId: 'V-1',
  });
}

/** Extracts the analytics cookie from a response. */
function extractSiteCookie(setCookieHeader: string | string[] | undefined): string | undefined {
  const cookies = typeof setCookieHeader === 'string' ? [setCookieHeader] : (setCookieHeader ?? []);

  return cookies.find((cookie) => cookie.startsWith('fs_site_session='))?.split(';')[0];
}

/** Returns a site cookie or throws when the response did not provide one. */
function requireSiteCookie(cookie: string | undefined): string {
  if (!cookie) {
    throw new Error('The analytics session cookie was not returned.');
  }

  return cookie;
}

/** Creates or retrieves the authenticated customer's analytics session. */
async function createSiteSession(authCookie: string) {
  const response = await request(app)
    .post(`${PATH}/session`)
    .set('Origin', ORIGIN)
    .set('Cookie', authCookie);

  return {
    response,
    siteCookie: extractSiteCookie(response.headers['set-cookie']),
  };
}

/** Records an analytics consent choice for a villager. */
async function grantAnalyticsConsent(villagerId = 'V-1'): Promise<void> {
  await prisma.consent.create({
    data: {
      villagerId,
      purpose: 'ANALYTICS',
      granted: true,
      textVersion: '1.0',
    },
  });
}

/** Sends an analytics batch using the authentication and site session cookies. */
async function postAnalytics(authCookie: string, siteCookie: string, body: object) {
  return request(app)
    .post(PATH)
    .set('Origin', ORIGIN)
    .set('Cookie', [authCookie, siteCookie])
    .send(body);
}

/** Extracts and validates a session ID from an API response. */
function getSessionId(body: unknown): string {
  return sessionResponseSchema.parse(body).data.sessionId;
}

/** Extracts and validates the stored event count from an API response. */
function getStoredCount(body: unknown): number {
  return analyticsResponseSchema.parse(body).data.stored;
}

describe('POST /analytics/session', () => {
  it('rejects unauthenticated visitors', async () => {
    const response = await request(app).post(`${PATH}/session`).set('Origin', ORIGIN);

    expect(response.status).toBe(401);
  });

  it('rejects administrator accounts', async () => {
    const authCookie = await loginAs({
      email: 'admin@example.com',
      role: 'ADMIN',
    });

    const response = await request(app)
      .post(`${PATH}/session`)
      .set('Origin', ORIGIN)
      .set('Cookie', authCookie);

    expect(response.status).toBe(403);
  });

  it('creates a session for an authenticated customer', async () => {
    const authCookie = await createCustomerSession();
    const { response, siteCookie } = await createSiteSession(authCookie);

    expect(response.status).toBe(200);

    const sessionId = getSessionId(response.body);

    expect(sessionId).toBeDefined();
    expect(siteCookie).toContain('fs_site_session=');

    const session = await prisma.siteSession.findUnique({
      where: { id: sessionId },
    });

    expect(session).toMatchObject({
      villagerId: 'V-1',
      simulated: false,
    });
  });

  it('reuses an existing session for the same villager', async () => {
    const authCookie = await createCustomerSession();
    const first = await createSiteSession(authCookie);
    const firstCookie = requireSiteCookie(first.siteCookie);

    const second = await request(app)
      .post(`${PATH}/session`)
      .set('Origin', ORIGIN)
      .set('Cookie', [authCookie, firstCookie]);

    expect(second.status).toBe(200);
    expect(getSessionId(second.body)).toBe(getSessionId(first.response.body));
    expect(await prisma.siteSession.count()).toBe(1);
  });
});

describe('POST /analytics', () => {
  it('rejects unauthenticated visitors', async () => {
    const response = await request(app)
      .post(PATH)
      .set('Origin', ORIGIN)
      .send({ events: [event] });

    expect(response.status).toBe(401);
  });

  it('rejects analytics without consent and stores nothing', async () => {
    const authCookie = await createCustomerSession();
    const { siteCookie } = await createSiteSession(authCookie);

    const response = await postAnalytics(authCookie, requireSiteCookie(siteCookie), {
      events: [event],
    });

    expect(response.status).toBe(403);
    expect(await prisma.analyticsEvent.count()).toBe(0);
  });

  it('stores events when analytics consent is granted', async () => {
    const authCookie = await createCustomerSession();
    await grantAnalyticsConsent();

    const { siteCookie } = await createSiteSession(authCookie);

    const response = await postAnalytics(authCookie, requireSiteCookie(siteCookie), {
      events: [event],
    });

    expect(response.status).toBe(202);
    expect(getStoredCount(response.body)).toBe(1);

    const stored = await prisma.analyticsEvent.findUnique({
      where: { id: EVENT_ID },
    });

    expect(stored).toMatchObject({
      id: EVENT_ID,
      name: event.name,
      feature: event.feature,
      simulated: false,
    });
  });

  it('does not store events after consent is withdrawn', async () => {
    const authCookie = await createCustomerSession();
    await grantAnalyticsConsent();

    const { siteCookie } = await createSiteSession(authCookie);

    await prisma.consent.create({
      data: {
        villagerId: 'V-1',
        purpose: 'ANALYTICS',
        granted: false,
        textVersion: '1.0',
      },
    });

    const response = await postAnalytics(authCookie, requireSiteCookie(siteCookie), {
      events: [event],
    });

    expect(response.status).toBe(403);
    expect(await prisma.analyticsEvent.count()).toBe(0);
  });

  it('does not create duplicate events when a batch is retried', async () => {
    const authCookie = await createCustomerSession();
    await grantAnalyticsConsent();

    const { siteCookie } = await createSiteSession(authCookie);
    const cookie = requireSiteCookie(siteCookie);

    const first = await postAnalytics(authCookie, cookie, {
      events: [event],
    });

    const second = await postAnalytics(authCookie, cookie, {
      events: [event],
    });

    expect(first.status).toBe(202);
    expect(getStoredCount(first.body)).toBe(1);
    expect(second.status).toBe(202);
    expect(getStoredCount(second.body)).toBe(0);
    expect(await prisma.analyticsEvent.count()).toBe(1);
  });

  it('rejects an invalid batch without storing any events', async () => {
    const authCookie = await createCustomerSession();
    await grantAnalyticsConsent();

    const { siteCookie } = await createSiteSession(authCookie);

    const response = await postAnalytics(authCookie, requireSiteCookie(siteCookie), {
      events: [
        event,
        {
          id: 'not-a-uuid',
          name: 'invalid',
          feature: 'product_search',
        },
      ],
    });

    expect(response.status).toBe(400);
    expect(await prisma.analyticsEvent.count()).toBe(0);
  });

  it('rejects client-supplied simulated flags', async () => {
    const authCookie = await createCustomerSession();
    await grantAnalyticsConsent();

    const { siteCookie } = await createSiteSession(authCookie);

    const response = await postAnalytics(authCookie, requireSiteCookie(siteCookie), {
      events: [
        {
          ...event,
          simulated: true,
        },
      ],
    });

    expect(response.status).toBe(400);
    expect(await prisma.analyticsEvent.count()).toBe(0);
  });
});

describe('traffic of the simulator', () => {
  const simulator = { 'X-Simulator-Key': env.SIMULATOR_KEY ?? '' };

  /** Opens a site session as the simulator; returns its cookie. */
  async function simulatedSession(authCookie: string): Promise<string> {
    const response = await request(app)
      .post(`${PATH}/session`)
      .set('Origin', ORIGIN)
      .set('Cookie', authCookie)
      .set(simulator);
    return requireSiteCookie(extractSiteCookie(response.headers['set-cookie']));
  }

  it('marks the session and its events simulated with the simulator key', async () => {
    const authCookie = await createCustomerSession();
    await grantAnalyticsConsent();
    const siteCookie = await simulatedSession(authCookie);

    const response = await request(app)
      .post(PATH)
      .set('Origin', ORIGIN)
      .set('Cookie', [authCookie, siteCookie])
      .set(simulator)
      .send({ events: [event] });

    expect(response.status).toBe(202);
    expect(await prisma.siteSession.findMany({ select: { simulated: true } })).toEqual([
      { simulated: true },
    ]);
    expect(await prisma.analyticsEvent.findMany({ select: { simulated: true } })).toEqual([
      { simulated: true },
    ]);
  });

  it('never lets real traffic write into a simulated session', async () => {
    const authCookie = await createCustomerSession();
    await grantAnalyticsConsent();
    const siteCookie = await simulatedSession(authCookie);

    const response = await postAnalytics(authCookie, siteCookie, { events: [event] });

    expect(response.status).toBe(401);
    expect(await prisma.analyticsEvent.count()).toBe(0);
  });

  it('ignores a wrong key: the session is real', async () => {
    const authCookie = await createCustomerSession();

    await request(app)
      .post(`${PATH}/session`)
      .set('Origin', ORIGIN)
      .set('Cookie', authCookie)
      .set('X-Simulator-Key', 'not-the-simulator-key-at-all-0123456789');

    expect(await prisma.siteSession.findMany({ select: { simulated: true } })).toEqual([
      { simulated: false },
    ]);
  });
});
