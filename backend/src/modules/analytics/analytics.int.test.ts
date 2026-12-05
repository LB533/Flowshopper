import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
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
    expect(response.body.data.sessionId).toBeDefined();
    expect(siteCookie).toContain('fs_site_session=');

    const session = await prisma.siteSession.findUnique({
      where: { id: response.body.data.sessionId },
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
    expect(second.body.data.sessionId).toBe(first.response.body.data.sessionId);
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
    expect(response.body.data.stored).toBe(1);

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
    expect(first.body.data.stored).toBe(1);
    expect(second.status).toBe(202);
    expect(second.body.data.stored).toBe(0);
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
      events: [{ ...event, simulated: true }],
    });

    expect(response.status).toBe(400);
    expect(await prisma.analyticsEvent.count()).toBe(0);
  });
});
