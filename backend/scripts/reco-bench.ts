/// <reference types="node" />
// Development only: the time of each route of the AI (#54, docs/ARCHITECTURE.md § Performance),
// called directly, without the site. Each route is called --requests times, --concurrency at
// once, after a few warm-up calls; the summary gives p50, p95 and the slowest call, like the
// simulator does for the site's routes. It sends no event: nothing changes on the AI side.
//   docker compose up -d reco
//   npm run perf:reco -- --requests 200 --concurrency 4
import { randomUUID } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import { parseArgs } from 'node:util';
import { percentile } from './simulator/summary.js';

const RECO_URL = process.env.RECO_API_URL ?? 'http://localhost:8000';
const WARM_UP_CALLS = 5;
// A villager of the training data, so the personal routes answer with real lists.
const DEFAULT_VILLAGER = 'V-0001';
const PREFERENCES = { diets: [], allergens: ['peanuts'], favoriteCategoryIds: ['food-bakery'] };

type Route = { name: string; body: (products: string[]) => object };
type Call = { ms: number; status: number };

const { values } = parseArgs({
  options: {
    requests: { type: 'string', default: '200' },
    concurrency: { type: 'string', default: '4' },
    villager: { type: 'string', default: DEFAULT_VILLAGER },
  },
});

function request(extra: object = {}): object {
  return {
    villagerId: values.villager,
    sessionId: randomUUID(),
    preferences: PREFERENCES,
    limit: 6,
    ...extra,
  };
}

// Every route of CONTRACT.md § 3. The products come from POPULAR, so they are in the catalog.
const ROUTES: Route[] = [
  { name: 'popular', body: () => request() },
  { name: 'cold-start', body: () => request() },
  { name: 'buy-again', body: () => request() },
  { name: 'usual', body: () => request() },
  { name: 'for-you', body: () => request() },
  { name: 'similar', body: ([first]) => request({ productId: first }) },
  { name: 'replace', body: ([first]) => request({ productId: first }) },
  {
    name: 'search-rerank',
    body: (products) => request({ query: 'bread', productIds: products.slice(0, 50) }),
  },
];

async function call(name: string, body: object): Promise<Call> {
  const started = performance.now();
  const response = await fetch(`${RECO_URL}/v1/recommendations/${name}`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${process.env.RECO_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });
  await response.arrayBuffer(); // the whole answer, as the site reads it
  return { ms: performance.now() - started, status: response.status };
}

/** Calls one route --requests times, --concurrency calls at once, after the warm-up. */
async function bench(route: Route, products: string[]): Promise<Call[]> {
  for (let i = 0; i < WARM_UP_CALLS; i += 1) await call(route.name, route.body(products));
  const total = Number(values.requests);
  const calls: Call[] = [];
  let started = 0;
  async function worker(): Promise<void> {
    while (started < total) {
      started += 1;
      calls.push(await call(route.name, route.body(products)));
    }
  }
  await Promise.all(Array.from({ length: Number(values.concurrency) }, worker));
  return calls;
}

/** The products of POPULAR, for the routes that need some. */
async function catalogProducts(): Promise<string[]> {
  const body = { ...(request() as Record<string, unknown>), villagerId: null, limit: 50 };
  const response = await fetch(`${RECO_URL}/v1/recommendations/popular`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${process.env.RECO_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });
  const { data } = (await response.json()) as { data: { items: { productId: string }[] } };
  return data.items.map((item) => item.productId);
}

function line(cells: (string | number)[]): string {
  const [name = '', ...numbers] = cells;
  return `${String(name).padEnd(16)} ${numbers.map((c) => String(c).padStart(7)).join(' ')}`;
}

async function main(): Promise<void> {
  if (!process.env.RECO_API_KEY) throw new Error('RECO_API_KEY is missing from backend/.env');
  const products = await catalogProducts();
  if (products.length === 0) throw new Error('POPULAR is empty: is the AI trained?');
  console.log(`${values.requests} calls per route, ${values.concurrency} at once (ms)`);
  console.log(line(['route', 'calls', 'p50', 'p95', 'max', 'errors']));
  let errors = 0;
  for (const route of ROUTES) {
    const calls = await bench(route, products);
    const times = calls.map((c) => c.ms);
    const failed = calls.filter((c) => c.status >= 400).length;
    errors += failed;
    const [p50, p95, max] = [percentile(times, 50), percentile(times, 95), Math.max(...times)];
    console.log(
      line([route.name, calls.length, p50.toFixed(1), p95.toFixed(1), max.toFixed(1), failed]),
    );
  }
  if (errors > 0) process.exitCode = 1;
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
