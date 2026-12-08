// The mock of the recommendation API (CONTRACT.md § 8): the same routes, port and answers'
// shapes as the AI's service, from fixed rules on the provided data. The site is developed and
// tested against it, including when the AI is slow, down or failing (RECO_MOCK_MODE).
//   RECO_API_KEY=… DATA_DIR=../../Data node src/server.ts

import { timingSafeEqual } from 'node:crypto';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { resolve } from 'node:path';
import type { z } from 'zod';
import { answer, MODEL_VERSION } from './answers.ts';
import {
  CONTRACT_VERSION,
  erasureAnswerSchema,
  eventsAnswerSchema,
  eventsRequestSchema,
  EXTRA_FIELDS,
  fieldErrors,
  healthAnswerSchema,
  recoAnswerSchema,
  recoRequestSchema,
  TYPE_OF_PATH,
} from './contract.ts';
import { loadData, type MockData } from './data.ts';
import { takeEvents } from './events.ts';
import { MockState } from './state.ts';

/**
 * ok: answers. slow: answers after `delayMs`, past the site's 1 s timeout. down: closes every
 * connection without an answer, like a service that crashed. error: 500 on every /v1 route.
 */
export const MODES = ['ok', 'slow', 'down', 'error'] as const;
export type Mode = (typeof MODES)[number];

export type MockOptions = { apiKey: string; data: MockData; mode: Mode; delayMs: number };

const MAX_BODY_BYTES = 1_000_000;

export function createMockServer(options: MockOptions): Server {
  const state = new MockState();
  return createServer((req, res) => {
    // A crashed service sends nothing at all: the site sees a closed connection.
    if (options.mode === 'down') {
      req.socket.destroy();
      return;
    }
    handle(req, res, options, state).catch((error: unknown) => {
      // A bug of the mock, or an answer that does not follow the contract: said loudly.
      console.error(error);
      if (!res.headersSent) send(res, 500, { success: false, code: 500, message: 'Mock error' });
    });
  });
}

async function handle(
  req: IncomingMessage,
  res: ServerResponse,
  options: MockOptions,
  state: MockState,
): Promise<void> {
  const url = new URL(req.url ?? '/', 'http://mock');
  const route = `${req.method} ${url.pathname}`;

  // § 6: no key, and it answers in every mode but down, like the AI's.
  if (route === 'GET /health') {
    const models = Object.fromEntries(
      Object.values(TYPE_OF_PATH).map((type) => [type, MODEL_VERSION]),
    );
    const data = {
      contractVersion: CONTRACT_VERSION,
      modelVersion: MODEL_VERSION,
      modelReady: true,
      models,
    };
    return ok(res, healthAnswerSchema, data);
  }
  if (!isAuthorized(req, options.apiKey)) {
    return send(res, 401, { success: false, code: 401, message: 'Missing or wrong key' });
  }
  if (options.mode === 'slow') await new Promise((done) => setTimeout(done, options.delayMs));
  if (options.mode === 'error') {
    return send(res, 500, {
      success: false,
      code: 500,
      message: 'Internal error (mock in error mode)',
    });
  }

  const reco = /^POST \/v1\/recommendations\/([a-z-]+)$/.exec(route);
  if (reco) {
    const type = TYPE_OF_PATH[reco[1] as keyof typeof TYPE_OF_PATH];
    if (!type) return notFound(res);
    const body = recoRequestSchema.safeParse(await readJson(req));
    if (!body.success) return invalid(res, fieldErrors(body.error));
    const missing = (EXTRA_FIELDS[type] ?? []).filter((field) => body.data[field] === undefined);
    if (missing.length > 0) {
      return invalid(
        res,
        missing.map((field) => ({ field, message: `Required for ${type}` })),
      );
    }
    return ok(res, recoAnswerSchema, answer(type, options.data, state, body.data));
  }

  if (route === 'POST /v1/events') {
    const body = eventsRequestSchema.safeParse(await readJson(req));
    if (!body.success) return invalid(res, fieldErrors(body.error));
    return ok(res, eventsAnswerSchema, takeEvents(body.data.events, state));
  }

  const erasure = /^DELETE \/v1\/villagers\/([^/]+)$/.exec(route);
  if (erasure) {
    const villagerId = decodeURIComponent(erasure[1]);
    state.erase(villagerId);
    // § 5: an unknown villager gets 200 too, so the call can be repeated.
    return ok(res, erasureAnswerSchema, { villagerId, erased: true });
  }

  return notFound(res);
}

function isAuthorized(req: IncomingMessage, apiKey: string): boolean {
  const given = Buffer.from(req.headers.authorization ?? '');
  const expected = Buffer.from(`Bearer ${apiKey}`);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

async function readJson(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += (chunk as Buffer).length;
    if (size > MAX_BODY_BYTES) return undefined;
    chunks.push(chunk as Buffer);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    return undefined;
  }
}

// Every answer is checked against the contract before it leaves: parse throws on a mismatch.
function ok<T>(res: ServerResponse, schema: z.ZodType<T>, data: T): void {
  send(res, 200, { success: true, code: 200, data: schema.parse(data) });
}

function invalid(res: ServerResponse, errors: { field: string; message: string }[]): void {
  send(res, 400, { success: false, code: 400, message: 'Invalid request', errors });
}

function notFound(res: ServerResponse): void {
  send(res, 404, { success: false, code: 404, message: 'Not found' });
}

function send(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(body));
}

// Started from the command line (or Docker): configuration from the environment.
if (import.meta.main) {
  const apiKey = process.env.RECO_API_KEY ?? '';
  const mode = (process.env.RECO_MOCK_MODE ?? 'ok') as Mode;
  // Like the AI's service, it refuses to start without a key, or with an unknown mode.
  if (apiKey.length === 0) throw new Error('RECO_API_KEY is required (AI/.env.example)');
  if (!MODES.includes(mode)) throw new Error(`RECO_MOCK_MODE must be one of ${MODES.join(', ')}`);
  const dataDir = resolve(process.env.DATA_DIR ?? '../../Data');
  const data = loadData(dataDir);
  const delayMs = Number(process.env.RECO_MOCK_DELAY_MS ?? 1500);
  const port = Number(process.env.PORT ?? 8000);
  const server = createMockServer({ apiKey, data, mode, delayMs });
  server.listen(port, () => {
    const address = server.address();
    const actual = typeof address === 'object' && address ? address.port : port;
    // Read by the tests that start it on a free port (PORT=0).
    console.log(`reco-mock: mode ${mode}, ${data.products.size} products, listening on ${actual}`);
  });
  // docker stop sends SIGTERM: close at once instead of waiting 10 s for the kill.
  process.on('SIGTERM', () => {
    server.close(() => process.exit(0));
    server.closeAllConnections();
  });
}
