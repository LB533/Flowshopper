/// <reference types="node" />
// Development only: checks the recommendations against the running stack, with or without the
// AI (#41). See README.md § Launch.
//   npm run reco:smoke -- ai         # reco is running: the lists come from the AI
//   docker compose stop reco
//   npm run reco:smoke -- fallback   # the store answers alone, with its best sellers

const SERVER_URL = process.env.SERVER_URL ?? 'http://localhost:4000';
const SLOW_MS = 1_500; // the server waits 800 ms for the AI, then answers alone

type List = { type: string; fallback: boolean; items: { product: { id: string } }[] };

async function get<T>(path: string): Promise<{ data: T; ms: number }> {
  const start = Date.now();
  const response = await fetch(`${SERVER_URL}${path}`);
  const ms = Date.now() - start;
  if (!response.ok) throw new Error(`${path}: status ${response.status}`);
  const body = (await response.json()) as { data: T };
  return { data: body.data, ms };
}

/** Checks one list; returns the problem, or null. */
async function checkList(path: string, expectFallback: boolean): Promise<string | null> {
  const { data, ms } = await get<List>(path);
  const source = data.fallback ? 'fallback' : 'AI';
  console.log(`${path.padEnd(45)} ${source.padEnd(8)} ${data.items.length} items  ${ms} ms`);
  if (data.items.length === 0) return `${path}: empty list`;
  if (data.fallback !== expectFallback) return `${path}: ${source}, expected the other`;
  if (ms > SLOW_MS) return `${path}: ${ms} ms, slower than ${SLOW_MS} ms`;
  return null;
}

async function main(): Promise<void> {
  const expected = process.argv[2];
  if (expected !== 'ai' && expected !== 'fallback') {
    throw new Error('Usage: npm run reco:smoke -- ai|fallback');
  }
  const expectFallback = expected === 'fallback';
  const popular = await get<List>('/recommendations/popular');
  const productId = popular.data.items[0]?.product.id;
  if (!productId) throw new Error('No popular product: is the database seeded?');
  const problems = await Promise.all([
    checkList('/recommendations/popular', expectFallback),
    checkList('/recommendations/cold-start', expectFallback),
    checkList(`/recommendations/similar?productId=${productId}`, expectFallback),
    checkList(`/recommendations/replace?productId=${productId}`, expectFallback),
    // A visitor never gets a personal list from the AI (no consent): always the fallback.
    checkList('/recommendations/for-you', true),
  ]);
  const search = await get<{ total: number }>('/products?q=tea');
  console.log(`/products?q=tea${' '.repeat(30)} ${search.data.total} results  ${search.ms} ms`);
  const failed = problems.filter((problem) => problem !== null);
  for (const problem of failed) console.error(`✗ ${problem}`);
  if (failed.length > 0) process.exitCode = 1;
  else console.log(`✓ every list answers, ${expected === 'ai' ? 'from the AI' : 'without the AI'}`);
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
