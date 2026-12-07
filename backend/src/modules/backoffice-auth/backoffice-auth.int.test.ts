import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { app } from '../../app.js';
import { env } from '../../config/env.js';
import type { AccountRole } from '../../generated/prisma/client.js';
import { hashPassword } from '../../lib/password.js';
import { resetDatabase, testPrisma as prisma } from '../../test/db.js';

const ORIGIN = new URL(env.SITE_ORIGIN).origin;
const PASSWORD = 'a long enough password';

const successAccountSchema = z.object({
  success: z.literal(true),
  code: z.number(),
  data: z.object({
    email: z.string(),
    role: z.enum(['ADMIN', 'STORE_MANAGER']),
  }),
});

const successLogoutSchema = z.object({
  success: z.literal(true),
  code: z.number(),
  data: z.null(),
});

const errorResponseSchema = z.object({
  success: z.literal(false),
  code: z.number(),
  message: z.string(),
});

beforeEach(resetDatabase);
afterAll(() => prisma.$disconnect());

/** Creates an account directly in the database. */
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

/** Sends a POST request with the allowed browser origin. */
function post(path: string) {
  return request(app).post(path).set('Origin', ORIGIN);
}

/** Extracts the back-office cookie from a response. */
function sessionCookie(res: request.Response): string {
  const header: unknown = res.headers['set-cookie'];
  const cookies = Array.isArray(header) ? header.map(String) : [];
  const cookie = cookies.find(
    (value) => value.startsWith('fs_backoffice=') && !value.startsWith('fs_backoffice=;'),
  );

  if (!cookie) throw new Error('No fs_backoffice cookie in the response');

  return cookie;
}

/** Logs in a staff account and returns its cookie. */
async function logInAs(email: string): Promise<string> {
  const res = await post('/backoffice-auth/login').send({
    email,
    password: PASSWORD,
  });

  if (res.status !== 200) {
    throw new Error(`Back-office login failed with status ${res.status}`);
  }

  return sessionCookie(res).split(';')[0];
}

describe('POST /backoffice-auth/login', () => {
  it.each(['ADMIN', 'STORE_MANAGER'] as const)('allows a %s account to log in', async (role) => {
    const email = `${role.toLowerCase()}@nook.test`;
    await createAccount(email, role);

    const res = await post('/backoffice-auth/login').send({
      email,
      password: PASSWORD,
    });

    expect(res.status).toBe(200);

    const body = successAccountSchema.parse(res.body);

    expect(body).toMatchObject({
      success: true,
      code: 200,
      data: { email, role },
    });
    expect(sessionCookie(res)).toMatch(/HttpOnly/);
    expect(sessionCookie(res)).toMatch(/SameSite=Lax/);
    expect(sessionCookie(res)).toMatch(/^fs_backoffice=/);
    expect(JSON.stringify(body)).not.toContain(PASSWORD);

    const session = await prisma.authSession.findFirstOrThrow({
      where: { account: { email } },
    });

    expect(session.app).toBe('BACKOFFICE');
  });

  it('refuses a CUSTOMER account', async () => {
    await createAccount('customer@nook.test', 'CUSTOMER');

    const res = await post('/backoffice-auth/login').send({
      email: 'customer@nook.test',
      password: PASSWORD,
    });

    expect(res.status).toBe(401);

    const body = errorResponseSchema.parse(res.body);

    expect(body).toMatchObject({
      success: false,
      code: 401,
      message: 'Email or password incorrect',
    });
  });

  it('refuses a wrong password', async () => {
    await createAccount('wrong-password-admin@nook.test', 'ADMIN');

    const res = await post('/backoffice-auth/login').send({
      email: 'wrong-password-admin@nook.test',
      password: 'incorrect password',
    });

    expect(res.status).toBe(401);

    const body = errorResponseSchema.parse(res.body);

    expect(body.message).toBe('Email or password incorrect');
  });

  it('returns the same error for an unknown email and a wrong password', async () => {
    await createAccount('comparison-admin@nook.test', 'ADMIN');

    const wrongPassword = await post('/backoffice-auth/login').send({
      email: 'comparison-admin@nook.test',
      password: 'incorrect password',
    });

    const unknownEmail = await post('/backoffice-auth/login').send({
      email: 'unknown@nook.test',
      password: PASSWORD,
    });

    expect(wrongPassword.status).toBe(401);
    expect(unknownEmail.status).toBe(401);

    const wrongPasswordBody = errorResponseSchema.parse(wrongPassword.body);
    const unknownEmailBody = errorResponseSchema.parse(unknownEmail.body);

    expect(wrongPasswordBody).toEqual(unknownEmailBody);
  });

  it('validates login input', async () => {
    const res = await post('/backoffice-auth/login').send({
      email: 'not-an-email',
      password: '',
    });

    expect(res.status).toBe(400);
  });
});

describe('GET /backoffice-auth/me', () => {
  it('returns the logged-in ADMIN account', async () => {
    await createAccount('me-admin@nook.test', 'ADMIN');
    const cookie = await logInAs('me-admin@nook.test');

    const res = await request(app).get('/backoffice-auth/me').set('Cookie', cookie);

    expect(res.status).toBe(200);

    const body = successAccountSchema.parse(res.body);

    expect(body).toMatchObject({
      success: true,
      code: 200,
      data: { email: 'me-admin@nook.test', role: 'ADMIN' },
    });
  });

  it('returns the logged-in STORE_MANAGER account', async () => {
    await createAccount('manager@nook.test', 'STORE_MANAGER');
    const cookie = await logInAs('manager@nook.test');

    const res = await request(app).get('/backoffice-auth/me').set('Cookie', cookie);

    expect(res.status).toBe(200);

    const body = successAccountSchema.parse(res.body);

    expect(body.data).toMatchObject({
      email: 'manager@nook.test',
      role: 'STORE_MANAGER',
    });
  });

  it('returns 401 without a session', async () => {
    const res = await request(app).get('/backoffice-auth/me');

    expect(res.status).toBe(401);

    const body = errorResponseSchema.parse(res.body);

    expect(body).toMatchObject({
      success: false,
      code: 401,
      message: 'You need to log in',
    });
  });

  it('rejects a CUSTOMER account even if it has a back-office session', async () => {
    const customer = await createAccount('customer@nook.test', 'CUSTOMER');

    const session = await prisma.authSession.create({
      data: {
        accountId: customer.id,
        app: 'BACKOFFICE',
        expiresAt: new Date(Date.now() + 60 * 60 * 1000),
      },
    });

    const { SignJWT } = await import('jose');
    const token = await new SignJWT({ sid: session.id })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject(customer.id)
      .setAudience('backoffice')
      .setIssuedAt()
      .setExpirationTime('1h')
      .sign(new TextEncoder().encode(env.JWT_SECRET));

    const res = await request(app)
      .get('/backoffice-auth/me')
      .set('Cookie', `fs_backoffice=${token}`);

    expect(res.status).toBe(401);
  });
});

describe('Back-office session isolation', () => {
  it('does not accept a store cookie', async () => {
    const res = await request(app)
      .get('/backoffice-auth/me')
      .set('Cookie', 'fs_store=invalid-token');

    expect(res.status).toBe(401);
  });

  it('does not accept a back-office cookie on store endpoints', async () => {
    await createAccount('store-cookie-admin@nook.test', 'ADMIN');
    const cookie = await logInAs('store-cookie-admin@nook.test');

    const res = await request(app).get('/auth/me').set('Cookie', cookie);

    expect(res.status).toBe(401);
  });

  it('rejects an expired back-office session', async () => {
    await createAccount('expired-admin@nook.test', 'ADMIN');
    const cookie = await logInAs('expired-admin@nook.test');

    await prisma.authSession.updateMany({
      where: { app: 'BACKOFFICE' },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });

    const res = await request(app).get('/backoffice-auth/me').set('Cookie', cookie);

    expect(res.status).toBe(401);
  });

  it('rejects a session belonging to another application', async () => {
    const account = await createAccount('other-app-admin@nook.test', 'ADMIN');
    const session = await prisma.authSession.create({
      data: {
        accountId: account.id,
        app: 'STORE',
        expiresAt: new Date(Date.now() + 60 * 60 * 1000),
      },
    });

    const { SignJWT } = await import('jose');
    const token = await new SignJWT({ sid: session.id })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject(account.id)
      .setAudience('backoffice')
      .setIssuedAt()
      .setExpirationTime('1h')
      .sign(new TextEncoder().encode(env.JWT_SECRET));

    const res = await request(app)
      .get('/backoffice-auth/me')
      .set('Cookie', `fs_backoffice=${token}`);

    expect(res.status).toBe(401);
  });
});

describe('POST /backoffice-auth/logout', () => {
  it('revokes the session and clears the cookie', async () => {
    await createAccount('logout-admin@nook.test', 'ADMIN');
    const cookie = await logInAs('logout-admin@nook.test');

    const logout = await post('/backoffice-auth/logout').set('Cookie', cookie);

    expect(logout.status).toBe(200);

    const body = successLogoutSchema.parse(logout.body);

    expect(body).toMatchObject({
      success: true,
      code: 200,
      data: null,
    });

    const sessionCount = await prisma.authSession.count({
      where: { app: 'BACKOFFICE' },
    });

    expect(sessionCount).toBe(0);

    const me = await request(app).get('/backoffice-auth/me').set('Cookie', cookie);

    expect(me.status).toBe(401);
  });

  it('does not revoke a store session when logging out of the back-office', async () => {
    const { createStoreSession } = await import('../auth/auth.service.js');
    const account = await createAccount('logout-store-admin@nook.test', 'ADMIN');

    const storeSession = await createStoreSession(account.id);
    const backofficeCookie = await logInAs('logout-store-admin@nook.test');

    await post('/backoffice-auth/logout').set('Cookie', backofficeCookie);

    const storeSessionCount = await prisma.authSession.count({
      where: { app: 'STORE' },
    });

    expect(storeSessionCount).toBe(1);
    expect(storeSession.token).toBeTruthy();
  });
});

describe('Back-office protections', () => {
  it('refuses login without Origin or from another site', async () => {
    const noOrigin = await request(app).post('/backoffice-auth/login').send({});
    const otherSite = await request(app)
      .post('/backoffice-auth/login')
      .set('Origin', 'https://evil.example')
      .send({});

    expect(noOrigin.status).toBe(403);
    expect(otherSite.status).toBe(403);

    const body = errorResponseSchema.parse(otherSite.body);

    expect(body.message).toBe('Request origin not allowed');
  });
});
