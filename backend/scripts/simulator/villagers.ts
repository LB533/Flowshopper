/// <reference types="node" />
// The simulated villagers: sim-0001@simulator.test and the next ones, created on the first run and
// reused. Their constraints (allergens, diets, favorite categories) and their consents come from a
// seeded draw: sim-0007 always declares the same ones (docs/SIMULATOR.md § Villagers).
import { createHmac } from 'node:crypto';
import type { Browser } from './client.js';

/** The 13 allergen tokens and the 3 diets of CONTRACT.md § 1. */
export const ALLERGENS = [
  'milk',
  'gluten',
  'eggs',
  'nuts',
  'soy',
  'fish',
  'celery',
  'mustard',
  'sulphites',
  'peanuts',
  'sesame',
  'crustaceans',
  'molluscs',
] as const;
const DIETS = ['vegetarian', 'vegan', 'gluten_free'] as const;
const NO_CONSENT_SHARE = 0.2; // these villagers refuse: the store answers alone, allergens still filtered
const CONSENT_TEXT_VERSION = '1.0';

/** The declared preferences of CONTRACT.md § 2. */
export type Preferences = { diets: string[]; allergens: string[]; favoriteCategoryIds: string[] };

/** One simulated villager: their email, what they declare, whether they consent. */
export type SimVillager = { email: string; preferences: Preferences; consents: boolean };

/** A small seeded generator (mulberry32), numbers in [0, 1): the same seed, the same draw. */
export function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

/** `count` different items, drawn with `random`. */
export function pick<T>(random: () => number, items: readonly T[], count: number): T[] {
  const left = [...items];
  const picked: T[] = [];
  while (picked.length < count && left.length > 0) {
    picked.push(...left.splice(Math.floor(random() * left.length), 1));
  }
  return picked;
}

/** What a villager declares: ~30 % nothing, ~40 % allergens, ~20 % a diet, ~10 % categories. */
function preferencesOf(random: () => number, categoryIds: string[]): Preferences {
  const roll = random();
  if (roll < 0.3) return { diets: [], allergens: [], favoriteCategoryIds: [] };
  if (roll < 0.7) {
    const allergens = pick(random, ALLERGENS, random() < 0.5 ? 1 : 2);
    return { diets: [], allergens, favoriteCategoryIds: [] };
  }
  if (roll < 0.9) {
    const allergens = random() < 0.5 ? pick(random, ALLERGENS, 1) : [];
    return { diets: pick(random, DIETS, 1), allergens, favoriteCategoryIds: [] };
  }
  return { diets: [], allergens: [], favoriteCategoryIds: pick(random, categoryIds, 2) };
}

/** Simulated villager n (from 1), with the store's category ids for the favorites. */
export function simVillager(n: number, categoryIds: string[]): SimVillager {
  const random = seededRandom(n);
  const preferences = preferencesOf(random, categoryIds);
  const email = `sim-${String(n).padStart(4, '0')}@simulator.test`;
  return { email, preferences, consents: random() >= NO_CONSENT_SHARE };
}

/** The password of a simulated account: derived from the simulator key, never stored or printed. */
function passwordOf(email: string, simulatorKey: string): string {
  return createHmac('sha256', simulatorKey).update(email).digest('base64url');
}

/** Logs the villager in; on the first run, creates the account and declares its constraints. */
export async function logIn(
  browser: Browser,
  villager: SimVillager,
  simulatorKey: string,
): Promise<void> {
  const credentials = { email: villager.email, password: passwordOf(villager.email, simulatorKey) };
  const login = await browser.request('POST', '/auth/login', credentials);
  if (login.status === 200) return;
  if (login.status !== 401) throw new Error(`login of ${villager.email}: status ${login.status}`);
  await browser.call('POST', '/auth/signup', credentials); // creates the account, then logs in
  // The consents first: with PERSONALIZATION, the preferences reach the AI (preferences_updated).
  for (const purpose of ['PERSONALIZATION', 'ANALYTICS']) {
    const consent = { purpose, granted: villager.consents, textVersion: CONSENT_TEXT_VERSION };
    await browser.call('POST', '/me/consents', consent);
  }
  await browser.call('PUT', '/me/preferences', { ...villager.preferences, onboardingDone: true });
}
