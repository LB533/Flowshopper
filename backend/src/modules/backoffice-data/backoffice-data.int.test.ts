import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { app } from '../../app.js';
import { prisma } from '../../lib/db.js';
import { hashPassword } from '../../lib/password.js';

const PASSWORD = 'a long enough password';

const TEST_VILLAGER_ID = 'TEST-BACKOFFICE-46';
const TEST_VILLAGER_PSEUDONYM = 'Villager-TEST-BACKOFFICE-46';

const STAFF_ACCOUNTS = [
  { email: 'nook.data@nook.test', role: 'DATA_STEWARD' },
  { email: 'nook.analyst@nook.test', role: 'PRODUCT_ANALYST' },
  { email: 'nook.admin@nook.test', role: 'ADMIN' },
] as const;

/** Converts an unknown value to a record when possible. */
function asRecord(value: unknown): Record<string, unknown> | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return null;
  }

  return value as Record<string, unknown>;
}

/** Extracts the data property from an API response body. */
function responseData(body: unknown): unknown {
  return asRecord(body)?.data;
}

/** Creates or resets a back-office test account with the test password. */
async function createStaffAccount(
  email: string,
  role: (typeof STAFF_ACCOUNTS)[number]['role'],
): Promise<void> {
  const passwordHash = await hashPassword(PASSWORD);

  await prisma.account.upsert({
    where: { email },
    update: {
      passwordHash,
      role,
      villagerId: null,
    },
    create: {
      email,
      passwordHash,
      role,
      villagerId: null,
    },
  });
}

/** Creates the customer used by the back-office data tests. */
async function createTestVillager(): Promise<void> {
  await prisma.villager.upsert({
    where: { id: TEST_VILLAGER_ID },
    update: {
      pseudonym: TEST_VILLAGER_PSEUDONYM,
      origin: 'SIGNUP',
    },
    create: {
      id: TEST_VILLAGER_ID,
      pseudonym: TEST_VILLAGER_PSEUDONYM,
      origin: 'SIGNUP',
    },
  });
}

/** Extracts session cookies from a login response. */
function extractCookies(cookies: unknown): string {
  const cookieValues: unknown[] = Array.isArray(cookies) ? cookies : [cookies];

  return cookieValues
    .map((cookie: unknown) => {
      if (typeof cookie !== 'string') {
        throw new Error('Login returned an invalid session cookie.');
      }

      return cookie.split(';', 1)[0] ?? '';
    })
    .filter((cookie) => cookie.length > 0)
    .join('; ');
}

/** Logs in a back-office account and returns its session cookie. */
async function login(email: string): Promise<string> {
  const response = await request(app)
    .post('/backoffice-data-auth/login')
    .set('Origin', 'http://localhost:3000')
    .send({ email, password: PASSWORD });

  if (response.status !== 200) {
    throw new Error(`Login failed for ${email}: ${response.status}`);
  }

  const cookie = extractCookies(response.headers['set-cookie']);

  if (!cookie) {
    throw new Error('Login did not return a session cookie.');
  }

  return cookie;
}

describe('Backoffice data integration tests (#46)', () => {
  let dataStewardCookie: string;
  let analystCookie: string;
  let adminCookie: string;

  beforeAll(async () => {
    await createTestVillager();

    for (const account of STAFF_ACCOUNTS) {
      await createStaffAccount(account.email, account.role);
    }

    dataStewardCookie = await login('nook.data@nook.test');
    analystCookie = await login('nook.analyst@nook.test');
    adminCookie = await login('nook.admin@nook.test');
  });

  afterAll(async () => {
    await prisma.account.deleteMany({
      where: {
        email: {
          in: STAFF_ACCOUNTS.map((account) => account.email),
        },
      },
    });

    await prisma.villager.deleteMany({
      where: { id: TEST_VILLAGER_ID },
    });

    await prisma.$disconnect();
  });

  describe('Customer data', () => {
    it('allows DATA_STEWARD to search customers by pseudonym', async () => {
      const response = await request(app)
        .get('/backoffice-data/customers')
        .query({ q: TEST_VILLAGER_PSEUDONYM })
        .set('Cookie', dataStewardCookie);

      expect(response.status).toBe(200);

      const data = responseData(response.body);
      expect(Array.isArray(data)).toBe(true);

      if (!Array.isArray(data)) {
        throw new Error('Customer search did not return an array.');
      }

      expect(data.length).toBeGreaterThan(0);
    });

    it('does not expose customer email addresses', async () => {
      const response = await request(app)
        .get('/backoffice-data/customers')
        .query({ q: TEST_VILLAGER_PSEUDONYM })
        .set('Cookie', dataStewardCookie);

      expect(response.status).toBe(200);
      expect(JSON.stringify(response.body)).not.toContain('@');
      expect(JSON.stringify(response.body)).not.toContain(`"${TEST_VILLAGER_ID}"`);
    });

    it('allows DATA_STEWARD to retrieve customer details', async () => {
      const response = await request(app)
        .get(`/backoffice-data/customers/${encodeURIComponent(TEST_VILLAGER_PSEUDONYM)}`)
        .set('Cookie', dataStewardCookie);

      expect(response.status).toBe(200);

      const data = asRecord(responseData(response.body));
      const customer = asRecord(data?.customer);

      expect(customer?.pseudonym).toBe(TEST_VILLAGER_PSEUDONYM);
      expect(data).toHaveProperty('purchases');
      expect(data).toHaveProperty('preferences');
      expect(data).toHaveProperty('consents');
      // The pseudonym only: never the id, which links to the purchase history.
      expect(JSON.stringify(response.body)).not.toContain(`"${TEST_VILLAGER_ID}"`);
    });

    it('rejects customer access for PRODUCT_ANALYST', async () => {
      const response = await request(app)
        .get('/backoffice-data/customers')
        .query({ q: TEST_VILLAGER_PSEUDONYM })
        .set('Cookie', analystCookie);

      expect(response.status).toBe(403);
    });

    it('returns 404 for an unknown pseudonym', async () => {
      const response = await request(app)
        .get('/backoffice-data/customers/unknown-pseudonym')
        .set('Cookie', dataStewardCookie);

      expect(response.status).toBe(404);
    });
  });

  describe('Site usage analytics', () => {
    it('allows PRODUCT_ANALYST to retrieve real usage by default', async () => {
      const response = await request(app)
        .get('/backoffice-data/usage')
        .set('Cookie', analystCookie);

      expect(response.status).toBe(200);
    });

    it('allows PRODUCT_ANALYST to filter simulated sessions', async () => {
      const response = await request(app)
        .get('/backoffice-data/usage')
        .query({ simulated: true })
        .set('Cookie', analystCookie);

      expect(response.status).toBe(200);
    });

    it('rejects usage access for DATA_STEWARD', async () => {
      const response = await request(app)
        .get('/backoffice-data/usage')
        .set('Cookie', dataStewardCookie);

      expect(response.status).toBe(403);
    });
  });

  describe('Admin permissions', () => {
    it('allows ADMIN to retrieve customer data', async () => {
      const response = await request(app)
        .get('/backoffice-data/customers')
        .query({ q: TEST_VILLAGER_PSEUDONYM })
        .set('Cookie', adminCookie);

      expect(response.status).toBe(200);
    });

    it('allows ADMIN to retrieve usage analytics', async () => {
      const response = await request(app).get('/backoffice-data/usage').set('Cookie', adminCookie);

      expect(response.status).toBe(200);
    });
  });

  describe('Data flow (#46)', () => {
    const EVENT_IDS = ['flow-test-sent', 'flow-test-failed', 'flow-test-rejected'];

    beforeAll(async () => {
      const base = {
        villagerId: TEST_VILLAGER_ID,
        type: 'cart_item_added',
        contractVersion: '1.0.0',
        payload: { secret: 'payload-must-not-leak' },
      };
      await prisma.outboxEvent.createMany({
        data: [
          { ...base, id: EVENT_IDS[0], status: 'SENT' },
          { ...base, id: EVENT_IDS[1], status: 'FAILED', attempts: 3, lastError: 'timeout' },
          { ...base, id: EVENT_IDS[2], status: 'REJECTED', rejectReason: 'unknown type' },
        ],
      });
    });

    afterAll(async () => {
      await prisma.outboxEvent.deleteMany({ where: { id: { in: EVENT_IDS } } });
    });

    it('counts the events for the AI and lists the problems, without villager nor content', async () => {
      const response = await request(app)
        .get('/backoffice-data/flow')
        .set('Cookie', dataStewardCookie);

      expect(response.status).toBe(200);
      const data = asRecord(responseData(response.body));
      expect(data).toHaveProperty('byStatus');
      expect(data).toHaveProperty('byType');
      expect(data).toHaveProperty('erasures');
      const problems = data?.recentProblems as { id: string; status: string }[];
      expect(
        problems
          .filter((p) => EVENT_IDS.includes(p.id))
          .map((p) => p.status)
          .sort(),
      ).toEqual(['FAILED', 'REJECTED']);
      const body = JSON.stringify(response.body);
      expect(body).not.toContain(`"${TEST_VILLAGER_ID}"`);
      expect(body).not.toContain('payload-must-not-leak');
    });

    it('is closed to PRODUCT_ANALYST', async () => {
      const response = await request(app).get('/backoffice-data/flow').set('Cookie', analystCookie);

      expect(response.status).toBe(403);
    });
  });

  describe('Authentication', () => {
    it('rejects unauthenticated customer requests', async () => {
      const response = await request(app).get('/backoffice-data/customers');

      expect(response.status).toBe(401);
    });

    it('rejects unauthenticated usage requests', async () => {
      const response = await request(app).get('/backoffice-data/usage');

      expect(response.status).toBe(401);
    });
  });
});
