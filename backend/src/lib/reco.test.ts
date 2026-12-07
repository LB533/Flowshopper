import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { RecoEvent, RecoRequest } from './reco.js';

// The recommendation API is outside the project: fetch is mocked (CODING.md § 12). The module is
// imported again in each test, so that it reads the stubbed environment and starts with no failure.

const URL = 'http://reco.test:8000';
const KEY = 'k'.repeat(40);
const REQUEST: RecoRequest = {
  villagerId: 'V-0001',
  sessionId: 's-1',
  preferences: { diets: [], allergens: ['milk'], favoriteCategoryIds: [] },
  limit: 5,
};
const ANSWER = {
  success: true,
  code: 200,
  data: {
    type: 'BUY_AGAIN',
    modelVersion: 'buy-again-2026-11-01',
    items: [
      { productId: 'FS-0001', score: 0.9, reasonCode: 'STREAK', reasonParams: { orders: 4 } },
    ],
    emptyReason: null,
  },
};

function answer(status: number, body: unknown = ANSWER): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

async function loadClient(env: Record<string, string> = { RECO_API_URL: URL, RECO_API_KEY: KEY }) {
  for (const [name, value] of Object.entries(env)) vi.stubEnv(name, value);
  vi.resetModules();
  return import('./reco.js');
}

const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock);
  fetchMock.mockReset();
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('askReco', () => {
  it('sends the request with the key and returns the checked answer', async () => {
    fetchMock.mockResolvedValue(answer(200));
    const { askReco } = await loadClient();

    const result = await askReco('BUY_AGAIN', REQUEST);

    expect(result).toEqual(ANSWER.data);
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe(`${URL}/v1/recommendations/buy-again`);
    expect(init?.headers).toMatchObject({ authorization: `Bearer ${KEY}` });
    expect(init?.body).toBe(JSON.stringify(REQUEST));
  });

  it('does not call the API when it is not configured', async () => {
    const { askReco } = await loadClient({});

    const result = await askReco('POPULAR', REQUEST);

    expect(result).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('gives up after its timeout', async () => {
    // A service that never answers: only the timeout's abort ends the call.
    fetchMock.mockImplementation(
      (_url, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => reject(new Error('aborted')));
        }),
    );
    const { askReco } = await loadClient();

    const result = await askReco('POPULAR', REQUEST);

    expect(result).toBeNull();
  });

  it('treats an error status and a wrong answer as a fallback', async () => {
    fetchMock.mockResolvedValueOnce(answer(500, { success: false, code: 500, message: 'x' }));
    fetchMock.mockResolvedValueOnce(
      answer(200, { success: true, code: 200, data: { items: 'no' } }),
    );
    const { askReco } = await loadClient();

    expect(await askReco('POPULAR', REQUEST)).toBeNull();
    expect(await askReco('POPULAR', REQUEST)).toBeNull();
  });

  it('pauses the calls for 30 s after 3 failures in a row, then tries again', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    fetchMock.mockRejectedValue(new TypeError('fetch failed'));
    const { askReco } = await loadClient();

    for (let i = 0; i < 3; i += 1) await askReco('POPULAR', REQUEST);
    await askReco('POPULAR', REQUEST);
    expect(fetchMock).toHaveBeenCalledTimes(3); // the fourth call is not made

    vi.setSystemTime(Date.now() + 30_001);
    fetchMock.mockResolvedValue(answer(200));
    expect(await askReco('BUY_AGAIN', REQUEST)).toEqual(ANSWER.data);
  });

  it('does not count a 503 "model not ready" as a failure', async () => {
    fetchMock.mockResolvedValue(answer(503, { success: false, code: 503, message: 'not ready' }));
    const { askReco } = await loadClient();

    for (let i = 0; i < 4; i += 1) expect(await askReco('FOR_YOU', REQUEST)).toBeNull();

    expect(fetchMock).toHaveBeenCalledTimes(4); // never paused
  });
});

describe('sendEvents', () => {
  const EVENTS = [
    {
      id: 'e-1',
      type: 'stock_changed',
      contractVersion: '1.0.0',
      occurredAt: '2026-12-07T10:00:00.000Z',
      sessionId: null,
      villagerId: null,
      simulated: false,
      payload: { productId: 'FS-0001', quantity: 3 },
    },
  ];

  it('sends the batch with the key and returns what was accepted and rejected', async () => {
    const data = { accepted: ['e-1'], rejected: [] };
    fetchMock.mockResolvedValue(answer(200, { success: true, code: 200, data }));
    const { sendEvents } = await loadClient();

    expect(await sendEvents(EVENTS)).toEqual(data);
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe(`${URL}/v1/events`);
    expect(init?.headers).toMatchObject({ authorization: `Bearer ${KEY}` });
    expect(init?.body).toBe(JSON.stringify({ events: EVENTS }));
  });

  it('throws when the batch is not received: the caller keeps the events', async () => {
    fetchMock.mockResolvedValueOnce(answer(503, { success: false, code: 503, message: 'x' }));
    fetchMock.mockResolvedValueOnce(answer(200, { success: true, code: 200, data: {} }));
    const { sendEvents } = await loadClient();

    await expect(sendEvents(EVENTS)).rejects.toThrow('status 503');
    await expect(sendEvents(EVENTS)).rejects.toThrow();
  });

  it('throws without calling when the API is not configured', async () => {
    const { sendEvents } = await loadClient({});

    await expect(sendEvents(EVENTS)).rejects.toThrow('not configured');
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('sendEvents', () => {
  const EVENT: RecoEvent = {
    id: 'e-1',
    type: 'stock_changed',
    contractVersion: '1.0.0',
    occurredAt: '2026-12-07T10:00:00.000Z',
    sessionId: null,
    villagerId: null,
    simulated: false,
    payload: { productId: 'FS-0001', quantity: 0 },
  };
  const RECEIVED = { accepted: ['e-1'], rejected: [] };

  it('sends the batch with the key and returns what the AI accepted and rejected', async () => {
    fetchMock.mockResolvedValue(answer(200, { success: true, code: 200, data: RECEIVED }));
    const { sendEvents } = await loadClient();

    expect(await sendEvents([EVENT])).toEqual(RECEIVED);
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe(`${URL}/v1/events`);
    expect(init?.headers).toMatchObject({ authorization: `Bearer ${KEY}` });
    expect(init?.body).toBe(JSON.stringify({ events: [EVENT] }));
  });

  it('throws when the batch was not received: a 503 or a wrong answer', async () => {
    fetchMock.mockResolvedValueOnce(answer(503, { success: false, code: 503, message: 'x' }));
    fetchMock.mockResolvedValueOnce(answer(200, { success: true, code: 200, data: {} }));
    const { sendEvents } = await loadClient();

    await expect(sendEvents([EVENT])).rejects.toThrow('status 503');
    await expect(sendEvents([EVENT])).rejects.toThrow();
  });

  it('throws without calling when the API is not configured', async () => {
    const { sendEvents } = await loadClient({});

    await expect(sendEvents([EVENT])).rejects.toThrow('not configured');
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('eraseVillager', () => {
  it('sends the erasure with the key, and returns once the AI confirmed', async () => {
    fetchMock.mockResolvedValue(
      answer(200, { success: true, code: 200, data: { villagerId: 'V-0001', erased: true } }),
    );
    const { eraseVillager } = await loadClient();

    await eraseVillager('V-0001');

    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe(`${URL}/v1/villagers/V-0001`);
    expect(init).toMatchObject({ method: 'DELETE', headers: { authorization: `Bearer ${KEY}` } });
    expect(init?.body).toBeUndefined();
  });

  it('throws when the AI did not confirm', async () => {
    fetchMock.mockResolvedValueOnce(answer(500, { success: false, code: 500, message: 'x' }));
    fetchMock.mockResolvedValueOnce(answer(200, { success: true, code: 200, data: {} }));
    const { eraseVillager } = await loadClient();

    await expect(eraseVillager('V-0001')).rejects.toThrow('status 500');
    await expect(eraseVillager('V-0001')).rejects.toThrow();
  });
});
