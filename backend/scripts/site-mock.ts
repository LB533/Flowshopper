/// <reference types="node" />
// Development only: the site mock of CONTRACT.md § 8 (#25). Talks to the AI directly, without the
// site, and checks what it does with the events (§ 4) and the erasure (§ 5). Every event is
// `simulated`, and the mock villager is erased at the end: the script can run again and again.
//   docker compose up -d reco
//   npm run reco:site-mock
import { randomUUID } from 'node:crypto';
import type { z } from 'zod';
import {
  CONTRACT_VERSION,
  catalogPayloads,
  villagerPayloads,
} from '../src/modules/outbox/outbox.schemas.js';

const RECO_URL = process.env.RECO_API_URL ?? 'http://localhost:8000';
const NO_PREFERENCES = { diets: [], allergens: [], favoriteCategoryIds: [] };
const LATER_MS = 1_000; // the AI keeps the newest stock: batches are not sorted (§ 4.5)

type Event = {
  id: string;
  type: string;
  contractVersion: string;
  occurredAt: string;
  sessionId: string | null;
  villagerId: string | null;
  simulated: true;
  payload: unknown;
};
type EventsAnswer = { accepted: string[]; rejected: { id: string; reason: string }[] };
type EventOptions = { villagerId?: string | null; occurredAt?: Date; unchecked?: boolean };

const sessionId = randomUUID();
const villagerId = `V-MOCK-${randomUUID().slice(0, 8)}`;
const failures: string[] = [];

// The payloads the site already sends are checked with its own schemas, so the mock follows the
// contract when it changes. The reactions (product_viewed, reco_shown…) come with #39.
const schemas: Record<string, z.ZodType> = { ...catalogPayloads, ...villagerPayloads };

function check(ok: boolean, label: string): void {
  console.log(`${ok ? '✓' : '✗'} ${label}`);
  if (!ok) failures.push(label);
}

/** One event of § 4.1; a catalog event has villagerId null. */
function event(type: string, payload: unknown, options: EventOptions = {}): Event {
  const who = options.villagerId === undefined ? villagerId : options.villagerId;
  const schema = schemas[type];
  return {
    id: randomUUID(),
    type,
    contractVersion: CONTRACT_VERSION,
    occurredAt: (options.occurredAt ?? new Date()).toISOString(),
    sessionId: who === null ? null : sessionId,
    villagerId: who,
    simulated: true,
    payload: schema && !options.unchecked ? schema.parse(payload) : payload,
  };
}

async function call<T>(method: 'POST' | 'DELETE', path: string, body?: unknown): Promise<T> {
  const response = await fetch(`${RECO_URL}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${process.env.RECO_API_KEY}`,
      'Content-Type': 'application/json',
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  if (!response.ok) throw new Error(`${method} ${path}: status ${response.status}`);
  return ((await response.json()) as { data: T }).data;
}

function send(events: Event[]): Promise<EventsAnswer> {
  return call<EventsAnswer>('POST', '/v1/events', { events });
}

async function popular(who: string | null): Promise<string[]> {
  const request = { villagerId: who, sessionId, preferences: NO_PREFERENCES, limit: 50 };
  const data = await call<{ items: { productId: string }[] }>(
    'POST',
    '/v1/recommendations/popular',
    request,
  );
  return data.items.map((item) => item.productId);
}

/** § 4.5: a product at 0 leaves every list at once, and a newer stock brings it back. */
async function stockOut(productId: string): Promise<void> {
  const catalog = { villagerId: null };
  try {
    await send([event('stock_changed', { productId, quantity: 0 }, catalog)]);
    check(!(await popular(null)).includes(productId), `stock at 0: ${productId} leaves POPULAR`);
  } finally {
    const later = new Date(Date.now() + LATER_MS);
    await send([
      event('stock_changed', { productId, quantity: 50 }, { ...catalog, occurredAt: later }),
    ]);
  }
  check((await popular(null)).includes(productId), `stock back: ${productId} is back in POPULAR`);
}

/** Every type of § 4.3 and § 4.4 the AI takes, for one villager. */
function villagerEvents(bought: string, shown: string[], dismissed: string): Event[] {
  const line = { productId: bought, quantity: 2 };
  const order = { productId: bought, quantity: 1, unitPriceCents: 250 };
  return [
    event('preferences_updated', { preferences: NO_PREFERENCES }),
    event('product_viewed', { productId: bought, source: 'recommendation' }),
    event('search_performed', { query: 'tea', resultCount: 12 }),
    event('reco_shown', { type: 'POPULAR', productIds: shown, fallback: false }),
    event('reco_clicked', { type: 'POPULAR', productId: bought }),
    event('reco_added_to_cart', { type: 'POPULAR', ...line }),
    event('cart_item_added', line),
    event('cart_item_removed', { productId: bought, quantity: 1 }),
    event('reco_dismissed', { type: 'POPULAR', productId: dismissed }),
    event('order_confirmed', { orderId: `MOCK-${randomUUID()}`, items: [order], totalCents: 250 }),
  ];
}

/** A new villager's events, sent twice (same ids), then the dismissed product left out. */
async function villagerLife(products: string[]): Promise<void> {
  const [bought, dismissed] = products;
  if (!bought || !dismissed) throw new Error('POPULAR gives fewer than 2 products');
  const batch = villagerEvents(bought, products.slice(0, 6), dismissed);
  const first = await send(batch);
  const reasons = first.rejected.map((rejected) => rejected.reason).join('; ');
  check(first.accepted.length === batch.length, `${batch.length} valid events accepted ${reasons}`);
  const again = await send(batch);
  check(again.accepted.length === batch.length, 'the same batch again is accepted (same ids)');
  const left = !(await popular(villagerId)).includes(dismissed);
  check(left, `reco_dismissed: ${dismissed} leaves POPULAR for ${villagerId}`);
}

/** § 4.5: each wrong event is rejected on its own, with its reason (erased villager: see erasure). */
async function invalidEvents(productId: string): Promise<void> {
  const unchecked = { unchecked: true };
  const batch = [
    event('product_seen', { productId }, unchecked),
    event('cart_item_added', { productId }, unchecked),
    event('cart_item_added', { productId, quantity: 1 }, { ...unchecked, villagerId: null }),
    event('stock_changed', { productId, quantity: -1 }, { ...unchecked, villagerId: null }),
  ];
  const answer = await send(batch);
  check(answer.rejected.length === batch.length, `${batch.length} invalid events rejected`);
  for (const { reason } of answer.rejected) console.log(`    ${reason}`);
}

/** § 5: erased, again, an unknown villager too; then the villager's events are refused. */
async function erasure(productId: string): Promise<void> {
  const unknown = `V-MOCK-unknown-${randomUUID().slice(0, 8)}`;
  for (const [who, label] of [
    [villagerId, 'erased'],
    [villagerId, 'again'],
    [unknown, 'unknown'],
  ]) {
    const path = `/v1/villagers/${encodeURIComponent(who)}`;
    const data = await call<{ erased: boolean }>('DELETE', path);
    check(data.erased, `DELETE ${who} (${label}): 200, erased`);
  }
  const late = await send([event('cart_item_added', { productId, quantity: 1 })]);
  check(
    late.rejected.length === 1,
    `an event after the erasure is rejected ${late.rejected[0]?.reason ?? ''}`,
  );
}

async function main(): Promise<void> {
  if (!process.env.RECO_API_KEY) throw new Error('RECO_API_KEY is missing from backend/.env');
  const products = await popular(null);
  const [productId] = products;
  if (!productId) throw new Error('POPULAR is empty: is the AI trained?');
  await stockOut(productId);
  await villagerLife(products);
  await invalidEvents(productId);
  await erasure(productId);
  if (failures.length > 0) {
    console.error(`✗ ${failures.length} check(s) failed`);
    process.exitCode = 1;
  } else {
    console.log(`✓ the AI takes the events (§ 4) and the erasure (§ 5) like from the site`);
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
