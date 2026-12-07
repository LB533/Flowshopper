import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetDatabase, testPrisma as prisma } from '../../test/db.js';
import { createVillager } from '../../test/fixtures.js';
import { sendPendingErasures } from './erasure.sender.js';
import { sendPendingEvents } from './outbox.sender.js';
import { recordCatalogEvents, recordVillagerEvents, stockChanged } from './outbox.service.js';

// The recommendation API is outside the project: fetch is mocked (CODING.md § 12). Its address and
// key are set before the modules are imported, since the configuration is read once.
vi.hoisted(() => {
  process.env.RECO_API_URL = 'http://reco.test:8000';
  process.env.RECO_API_KEY = 'k'.repeat(40);
});

const fetchMock = vi.fn<typeof fetch>();

function reply(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

/** The AI confirms the erasure of this villager, once. */
function aiErases(villagerId: string): void {
  fetchMock.mockResolvedValueOnce(
    reply(200, { success: true, code: 200, data: { villagerId, erased: true } }),
  );
}

/** The AI accepts every event of every batch it receives. */
function aiAcceptsEvents(): void {
  fetchMock.mockImplementation((_url, init) => {
    const body = typeof init?.body === 'string' ? init.body : '{"events":[]}';
    const { events } = JSON.parse(body) as { events: { id: string }[] };
    const accepted = events.map((event) => event.id);
    return Promise.resolve(
      reply(200, { success: true, code: 200, data: { accepted, rejected: [] } }),
    );
  });
}

/** An erasure request waiting for the AI, as a consent withdrawal or "erase my data" leaves it. */
async function requestErasure(villagerId: string): Promise<string> {
  const request = await prisma.erasureRequest.create({
    data: { villagerPseudonym: `Villager-${villagerId}`, pendingVillagerId: villagerId },
  });
  return request.id;
}

function erasureOf(id: string) {
  return prisma.erasureRequest.findUniqueOrThrow({ where: { id } });
}

beforeEach(async () => {
  vi.stubGlobal('fetch', fetchMock);
  fetchMock.mockReset();
  await resetDatabase();
  await createVillager('V-1');
});
afterAll(async () => {
  vi.unstubAllGlobals();
  await prisma.$disconnect();
});

describe('sendPendingErasures', () => {
  it('sends each erasure, and keeps only the pseudonym once the AI confirmed', async () => {
    const id = await requestErasure('V-1');
    aiErases('V-1');

    expect(await sendPendingErasures()).toBe(1);

    expect(fetchMock.mock.lastCall?.[0]).toBe('http://reco.test:8000/v1/villagers/V-1');
    expect(fetchMock.mock.lastCall?.[1]?.method).toBe('DELETE');
    expect(await erasureOf(id)).toMatchObject({
      status: 'COMPLETED',
      pendingVillagerId: null,
      villagerPseudonym: 'Villager-V-1',
      attempts: 1,
      completedAt: expect.any(Date) as unknown,
    });
  });

  it('keeps an erasure when the AI is down, sends it again, and never twice once done', async () => {
    const id = await requestErasure('V-1');
    fetchMock.mockRejectedValueOnce(new TypeError('fetch failed'));

    await expect(sendPendingErasures()).rejects.toThrow('fetch failed');
    expect(await erasureOf(id)).toMatchObject({
      status: 'SITE_DONE',
      pendingVillagerId: 'V-1',
      attempts: 1,
    });

    aiErases('V-1');
    expect(await sendPendingErasures()).toBe(1);
    expect(await sendPendingErasures()).toBe(0); // done: not sent again
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});

describe('events of a villager being erased', () => {
  it('wait until the AI confirmed the erasure; the catalog events do not', async () => {
    await prisma.consent.create({
      data: { villagerId: 'V-1', purpose: 'PERSONALIZATION', granted: true, textVersion: '1.0' },
    });
    await prisma.$transaction(async (tx) => {
      await recordVillagerEvents(tx, 'V-1', [
        { type: 'cart_item_added', payload: { productId: 'P-1', quantity: 1 } },
      ]);
      await recordCatalogEvents(tx, [stockChanged('P-1', 3)]);
    });
    await requestErasure('V-1');
    aiAcceptsEvents();

    expect(await sendPendingEvents()).toBe(1); // the stock only

    aiErases('V-1'); // once: the next calls go back to accepting events
    await sendPendingErasures();
    expect(await sendPendingEvents()).toBe(1); // now the villager's event
    expect(await prisma.outboxEvent.count({ where: { status: 'SENT' } })).toBe(2);
  });
});
