import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { app } from '../../app.js';
import { env } from '../../config/env.js';
import type { AccountRole } from '../../generated/prisma/client.js';
import { resetDatabase, testPrisma as prisma } from '../../test/db.js';
import { createStoreSession } from '../auth/auth.service.js';

const ORIGIN = new URL(env.SITE_ORIGIN).origin;
const PATH = '/me/preferences';

beforeEach(resetDatabase);
afterAll(() => prisma.$disconnect());

/** Creates an account with a session, and returns its cookie. */
async function logIn(role: AccountRole = 'CUSTOMER'): Promise<string> {
  const villagerId = role === 'CUSTOMER' ? 'V-prefs' : null;

  if (villagerId) {
    await prisma.villager.create({
      data: {
        id: villagerId,
        pseudonym: 'Villager-prefs',
        origin: 'SIGNUP',
      },
    });
  }

  const account = await prisma.account.create({
    data: {
      email: 'prefs@nook.test',
      passwordHash: 'unused',
      role,
      villagerId,
    },
  });

  const { token } = await createStoreSession(account.id);

  return `fs_store=${token}`;
}

/** The `data` of a response, typed for the assertions. */
function data(res: request.Response): Record<string, unknown> {
  return (res.body as { data: Record<string, unknown> }).data;
}

function get(cookie: string) {
  return request(app).get(PATH).set('Cookie', cookie);
}

function put(cookie: string, body: object) {
  return request(app).put(PATH).set('Origin', ORIGIN).set('Cookie', cookie).send(body);
}

describe('GET /me/preferences', () => {
  it('answers 401 without a session', async () => {
    const res = await request(app).get(PATH);

    expect(res.status).toBe(401);
  });

  it('answers 403 to a staff account', async () => {
    const cookie = await logIn('ADMIN');

    const res = await get(cookie);

    expect(res.status).toBe(403);
  });

  it('gives empty lists when nothing was declared', async () => {
    const cookie = await logIn();

    const res = await get(cookie);

    expect(res.status).toBe(200);
    expect(data(res)).toEqual({
      diets: [],
      allergens: [],
      favoriteCategoryIds: [],
      largeText: false,
      highContrast: false,
      largeTargets: false,
      stepByStep: false,
      suggestionLimit: 6,
      onboardingDoneAt: null,
    });
  });
});

describe('PUT /me/preferences', () => {
  it('answers 401 without a session', async () => {
    const res = await request(app).put(PATH).set('Origin', ORIGIN).send({});

    expect(res.status).toBe(401);
  });

  it('keeps the default values when a step is skipped', async () => {
    const cookie = await logIn();
    const before = await get(cookie);

    const res = await put(cookie, {});

    expect(res.status).toBe(200);
    expect(data(res)).toEqual(data(before));
  });

  it('changes only the fields that were sent', async () => {
    const cookie = await logIn();

    await prisma.category.create({
      data: { id: 'C-1', name: 'Fruits' },
    });

    await put(cookie, {
      diets: ['vegan'],
      favoriteCategoryIds: ['C-1'],
    });

    const res = await put(cookie, {
      allergens: ['peanuts'],
      largeText: true,
    });

    expect(data(res)).toMatchObject({
      diets: ['vegan'],
      favoriteCategoryIds: ['C-1'],
      allergens: ['peanuts'],
      largeText: true,
    });
  });

  it('clears a list when it is sent empty', async () => {
    const cookie = await logIn();

    await put(cookie, { allergens: ['milk'] });

    const res = await put(cookie, { allergens: [] });

    expect(data(res).allergens).toEqual([]);
  });

  it.each([
    { diets: ['paleo'] },
    { allergens: ['peanut'] },
    { favoriteCategoryIds: ['does-not-exist'] },
    { suggestionLimit: 0 },
    { suggestionLimit: 51 },
    { unknownField: true },
  ])('refuses %j and saves nothing', async (body) => {
    const cookie = await logIn();

    const res = await put(cookie, body);

    expect(res.status).toBe(400);
    expect(await prisma.villagerPreference.count()).toBe(0);
  });

  it('keeps the date of the first end of the onboarding', async () => {
    const cookie = await logIn();

    const first = await put(cookie, { onboardingDone: true });
    const second = await put(cookie, { onboardingDone: true });

    expect(data(first).onboardingDoneAt).toEqual(expect.any(String));

    expect(data(second).onboardingDoneAt).toBe(data(first).onboardingDoneAt);
  });
});
