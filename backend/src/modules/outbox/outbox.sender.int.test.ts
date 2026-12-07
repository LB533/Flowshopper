import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetDatabase, testPrisma as prisma } from '../../test/db.js';
import { sendPendingEvents } from './outbox.sender.js';
import { recordCatalogEvents, stockChanged } from './outbox.service.js';

// The recommendation API is outside the project: fetch is mocked (CODING.md § 12). Its address and
// key are set before the modules are imported, since the configuration is read once.
vi.hoisted(() => {
  process.env.RECO_API_URL = 'http://reco.test:8000';
  process.env.RECO_API_KEY = 'k'.repeat(40);
});

const fetchMock = vi.fn<typeof fetch>();

type SentEvent = { id: string; [field: string]: unknown };

function reply(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

/** The AI receives the batch and answers which events it accepts and rejects. */
function aiAnswers(accepted: string[], rejected: { id: string; reason: string }[] = []): void {
  fetchMock.mockResolvedValueOnce(
    reply(200, { success: true, code: 200, data: { accepted, rejected } }),
  );
}

/** The events of the last batch sent to the AI. */
function sentToAi(): SentEvent[] {
  const body = fetchMock.mock.lastCall?.[1]?.body;
  if (typeof body !== 'string') throw new Error('No batch sent to the AI');
  return (JSON.parse(body) as { events: SentEvent[] }).events;
}

/** Stores `count` stock events, one after the other; returns their ids, oldest first. */
async function storeEvents(count: number): Promise<string[]> {
  for (let i = 0; i < count; i += 1) {
    await prisma.$transaction((tx) => recordCatalogEvents(tx, [stockChanged(`P-${i}`, i)]));
  }
  const rows = await prisma.outboxEvent.findMany({
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    select: { id: true },
  });
  return rows.map((row) => row.id);
}

function statusOf(id: string) {
  return prisma.outboxEvent.findUniqueOrThrow({
    where: { id },
    select: { status: true, attempts: true, lastError: true, rejectReason: true },
  });
}

beforeEach(async () => {
  vi.stubGlobal('fetch', fetchMock);
  fetchMock.mockReset();
  await resetDatabase();
});
afterAll(async () => {
  vi.unstubAllGlobals();
  await prisma.$disconnect();
});

describe('sendPendingEvents', () => {
  it('sends nothing when nothing waits', async () => {
    expect(await sendPendingEvents()).toBe(0);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('sends the events in the format of the contract, then marks them by the answer', async () => {
    const [a = '', b = '', c = ''] = await storeEvents(3);
    aiAnswers([a], [{ id: b, reason: 'unknown product' }]); // c is not mentioned

    expect(await sendPendingEvents()).toBe(3);

    expect(fetchMock.mock.lastCall?.[0]).toBe('http://reco.test:8000/v1/events');
    expect(sentToAi()[0]).toEqual({
      id: a,
      type: 'stock_changed',
      contractVersion: '1.0.0',
      occurredAt: expect.any(String) as unknown,
      sessionId: null,
      villagerId: null,
      simulated: false,
      payload: { productId: 'P-0', quantity: 0 },
    });
    expect(await statusOf(a)).toMatchObject({ status: 'SENT', attempts: 1 });
    expect(await statusOf(b)).toMatchObject({
      status: 'REJECTED',
      rejectReason: 'unknown product',
    });
    expect(await statusOf(c)).toMatchObject({ status: 'PENDING', attempts: 0 }); // next batch
  });

  it('keeps the events when the AI is down, and sends them again later', async () => {
    const [a = ''] = await storeEvents(1);
    fetchMock.mockRejectedValueOnce(new TypeError('fetch failed'));

    await expect(sendPendingEvents()).rejects.toThrow('fetch failed');
    expect(await statusOf(a)).toMatchObject({
      status: 'FAILED',
      attempts: 1,
      lastError: 'fetch failed',
    });

    aiAnswers([a]);
    await sendPendingEvents();
    expect(await statusOf(a)).toMatchObject({ status: 'SENT', attempts: 2, lastError: null });
    expect(sentToAi()[0]?.id).toBe(a); // the same id: the AI counts it once
  });

  it('treats a 503 as a failure: the AI does not store events yet', async () => {
    const [a = ''] = await storeEvents(1);
    fetchMock.mockResolvedValueOnce(reply(503, { success: false, code: 503, message: 'x' }));

    await expect(sendPendingEvents()).rejects.toThrow('status 503');
    expect(await statusOf(a)).toMatchObject({ status: 'FAILED', lastError: 'status 503' });
  });

  it('sends 100 events at most, the oldest first', async () => {
    const ids = await storeEvents(101);
    aiAnswers(ids);

    expect(await sendPendingEvents()).toBe(100);
    expect(sentToAi().map((event) => event.id)).toEqual(ids.slice(0, 100));
  });
});
