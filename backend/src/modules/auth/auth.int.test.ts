import cookieParser from 'cookie-parser';
import express from 'express';
import { SignJWT } from 'jose';
import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { app } from '../../app.js';
import { env } from '../../config/env.js';
import type { AccountRole } from '../../generated/prisma/client.js';
import { hashPassword } from '../../lib/password.js';
import { requireAuth, requireRole, SKIP_RENEWAL_HEADER } from '../../middlewares/auth.js';
import { errorHandler } from '../../middlewares/error-handler.js';
import { resetDatabase, testPrisma as prisma } from '../../test/db.js';
import { createStoreSession } from './auth.service.js';

const ORIGIN = new URL(env.SITE_ORIGIN).origin;
const PASSWORD = 'a long enough password';
const DAY_MS = 24 * 60 * 60 * 1000;

beforeEach(resetDatabase);
afterAll(() => prisma.$disconnect());

// The attempts limiter counts logins per email for the whole file: tests that log in use their
// own email.

/** An account created directly in the database, with PASSWORD. */
async function createAccount(email: string, role: AccountRole = 'CUSTOMER') {
  const villagerId = role === 'CUSTOMER' ? `V-${email}` : null;
  if (villagerId) {
    await prisma.villager.create({
      data: { id: villagerId, pseudonym: `Villager-${email}`, origin: 'SIGNUP' },
    });
  }
  return prisma.account.create({
    data: { email, passwordHash: await hashPassword(PASSWORD), role, villagerId },
  });
}

function post(path: string) {
  return request(app).post(path).set('Origin', ORIGIN);
}

/** The `fs_store=…` part of the Set-Cookie header, to send back in the next request. */
function sessionCookie(res: request.Response): string {
  const header: unknown = res.headers['set-cookie'];
  const cookies = Array.isArray(header) ? header.map(String) : [];
  const cookie = cookies.find((c) => c.startsWith('fs_store=') && !c.startsWith('fs_store=;'));
  if (!cookie) throw new Error('No fs_store cookie in the response');
  return cookie;
}

async function logInAs(email: string): Promise<string> {
  const res = await post('/auth/login').send({ email, password: PASSWORD });
  return sessionCookie(res).split(';')[0];
}

describe('POST /auth/signup', () => {
  it('creates a villager and a customer account, and logs them in', async () => {
    const res = await post('/auth/signup').send({ email: ' Tom@Nook.test ', password: PASSWORD });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      success: true,
      code: 201,
      data: { email: 'tom@nook.test', role: 'CUSTOMER' },
    });
    expect(sessionCookie(res)).toMatch(/HttpOnly/);
    expect(sessionCookie(res)).toMatch(/SameSite=Lax/);
    expect(JSON.stringify(res.body)).not.toContain(PASSWORD);
    const account = await prisma.account.findUniqueOrThrow({
      where: { email: 'tom@nook.test' },
      include: { villager: true },
    });
    expect(account.villager?.origin).toBe('SIGNUP');
    expect(account.passwordHash).not.toContain(PASSWORD);
  });

  it('refuses an email that already has an account, whatever its case', async () => {
    await createAccount('tom@nook.test');

    const res = await post('/auth/signup').send({ email: 'TOM@nook.test', password: PASSWORD });

    expect(res.status).toBe(409);
    expect(res.body).toMatchObject({ message: 'An account already exists with this email' });
  });

  it('lists the invalid fields', async () => {
    const res = await post('/auth/signup').send({ email: 'not an email', password: 'short' });

    expect(res.status).toBe(400);
    expect(res.body).toMatchObject({
      errors: [{ field: 'email' }, { field: 'password' }],
    });
  });
});

describe('POST /auth/login and GET /auth/me', () => {
  it('logs a villager in and knows who they are', async () => {
    await createAccount('tom@nook.test');

    const cookie = await logInAs('tom@nook.test');
    const me = await request(app).get('/auth/me').set('Cookie', cookie);

    expect(me.status).toBe(200);
    expect(me.body).toMatchObject({ data: { email: 'tom@nook.test', role: 'CUSTOMER' } });
  });

  it('gives the same answer for a wrong password and an unknown email', async () => {
    await createAccount('tom@nook.test');

    const wrongPassword = await post('/auth/login').send({
      email: 'tom@nook.test',
      password: 'not the right password',
    });
    const unknownEmail = await post('/auth/login').send({
      email: 'nobody@nook.test',
      password: PASSWORD,
    });

    expect(wrongPassword.status).toBe(401);
    expect(unknownEmail.status).toBe(401);
    expect(wrongPassword.body).toEqual(unknownEmail.body);
    expect(wrongPassword.body).toMatchObject({ message: 'Email or password incorrect' });
  });

  it('does not let a staff account log in on the store', async () => {
    await createAccount('nook.admin@nook.test', 'ADMIN');

    const res = await post('/auth/login').send({
      email: 'nook.admin@nook.test',
      password: PASSWORD,
    });

    expect(res.status).toBe(401);
  });

  it('answers 401 without a session', async () => {
    const res = await request(app).get('/auth/me');

    expect(res.status).toBe(401);
    expect(res.body).toEqual({ success: false, code: 401, message: 'You need to log in' });
  });
});

describe('sessions', () => {
  it('revokes the JWT at logout, even if someone kept a copy', async () => {
    await createAccount('logout@nook.test');
    const cookie = await logInAs('logout@nook.test');

    const logout = await post('/auth/logout').set('Cookie', cookie);
    const me = await request(app).get('/auth/me').set('Cookie', cookie);

    expect(logout.status).toBe(200);
    expect(me.status).toBe(401);
    expect(await prisma.authSession.count()).toBe(0);
  });

  it('refuses an expired session', async () => {
    await createAccount('expired@nook.test');
    const cookie = await logInAs('expired@nook.test');
    await prisma.authSession.updateMany({ data: { expiresAt: new Date(Date.now() - 1000) } });

    const me = await request(app).get('/auth/me').set('Cookie', cookie);

    expect(me.status).toBe(401);
  });

  it('extends a session used more than a day ago, with a new cookie', async () => {
    await createAccount('extended@nook.test');
    const cookie = await logInAs('extended@nook.test');
    const twoDaysAgo = new Date(Date.now() - 2 * DAY_MS);
    await prisma.authSession.updateMany({
      data: { lastUsedAt: twoDaysAgo, expiresAt: new Date(Date.now() + DAY_MS) },
    });

    const me = await request(app).get('/auth/me').set('Cookie', cookie);

    expect(me.status).toBe(200);
    expect(sessionCookie(me)).toMatch(/^fs_store=/);
    const session = await prisma.authSession.findFirstOrThrow();
    expect(session.expiresAt.getTime()).toBeGreaterThan(Date.now() + 29 * DAY_MS);
  });

  it('does not renew on a read by the store server, so the browser can renew later', async () => {
    await createAccount('server-read@nook.test');
    const cookie = await logInAs('server-read@nook.test');
    const twoDaysAgo = new Date(Date.now() - 2 * DAY_MS);
    const soon = new Date(Date.now() + DAY_MS);
    await prisma.authSession.updateMany({ data: { lastUsedAt: twoDaysAgo, expiresAt: soon } });

    // The store's server reads the account: no cookie, the session row is left as it was.
    const me = await request(app)
      .get('/auth/me')
      .set('Cookie', cookie)
      .set(SKIP_RENEWAL_HEADER, 'skip');

    expect(me.status).toBe(200);
    expect(me.headers['set-cookie']).toBeUndefined();
    const untouched = await prisma.authSession.findFirstOrThrow();
    expect(untouched.lastUsedAt).toEqual(twoDaysAgo);

    // Then the browser asks for the renewal and gets the new cookie itself.
    const renew = await post('/auth/renew').set('Cookie', cookie);

    expect(renew.status).toBe(200);
    expect(sessionCookie(renew)).toMatch(/^fs_store=/);
    const renewed = await prisma.authSession.findFirstOrThrow();
    expect(renewed.expiresAt.getTime()).toBeGreaterThan(Date.now() + 29 * DAY_MS);
  });

  it('answers 401 to a renewal without a session', async () => {
    const renew = await post('/auth/renew');

    expect(renew.status).toBe(401);
  });

  it('refuses a JWT signed with another key, or made for another application', async () => {
    const account = await createAccount('tom@nook.test');
    const { token } = await createStoreSession(account.id);
    const sid = (await prisma.authSession.findFirstOrThrow()).id;
    const sign = (key: string, audience: string) =>
      new SignJWT({ sid })
        .setProtectedHeader({ alg: 'HS256' })
        .setSubject(account.id)
        .setAudience(audience)
        .setExpirationTime('1h')
        .sign(new TextEncoder().encode(key));

    const forged = await sign('another-key-another-key-another-key-0000', 'store');
    const backoffice = await sign(env.JWT_SECRET, 'backoffice');

    for (const jwt of [forged, backoffice, 'not-a-jwt']) {
      const me = await request(app).get('/auth/me').set('Cookie', `fs_store=${jwt}`);
      expect(me.status).toBe(401);
    }
    const valid = await request(app).get('/auth/me').set('Cookie', `fs_store=${token}`);
    expect(valid.status).toBe(200);
  });

  it('erases the account and its sessions with the villager', async () => {
    const account = await createAccount('tom@nook.test');
    await createStoreSession(account.id);

    await prisma.villager.delete({ where: { id: 'V-tom@nook.test' } });

    expect(await prisma.account.count()).toBe(0);
    expect(await prisma.authSession.count()).toBe(0);
  });
});

describe('protections', () => {
  it('refuses a write without Origin or from another site', async () => {
    const noOrigin = await request(app).post('/auth/login').send({});
    const otherSite = await request(app)
      .post('/auth/login')
      .set('Origin', 'https://evil.example')
      .send({});

    expect(noOrigin.status).toBe(403);
    expect(otherSite.status).toBe(403);
    expect(otherSite.body).toMatchObject({ message: 'Request origin not allowed' });
  });

  it('limits login attempts to 5 per minute for the same email', async () => {
    const attempt = () =>
      post('/auth/login').send({ email: 'guess@nook.test', password: 'guessing again' });
    for (let i = 0; i < 5; i += 1) expect((await attempt()).status).toBe(401);

    const sixth = await attempt();

    expect(sixth.status).toBe(429);
    expect(sixth.body).toMatchObject({ message: 'Too many attempts, try again in a minute' });
  });

  it('lets only the listed roles through requireRole', async () => {
    const adminOnly = express()
      .use(cookieParser())
      .get('/admin', requireAuth, requireRole('ADMIN'), (_req, res) => {
        res.status(200).json({ success: true, code: 200, data: null });
      })
      .use(errorHandler);
    const customer = await createAccount('tom@nook.test');
    const admin = await createAccount('nook.admin@nook.test', 'ADMIN');
    const asCustomer = await createStoreSession(customer.id);
    const asAdmin = await createStoreSession(admin.id);

    const refused = await request(adminOnly)
      .get('/admin')
      .set('Cookie', `fs_store=${asCustomer.token}`);
    const allowed = await request(adminOnly)
      .get('/admin')
      .set('Cookie', `fs_store=${asAdmin.token}`);

    expect(refused.status).toBe(403);
    expect(allowed.status).toBe(200);
  });
});
