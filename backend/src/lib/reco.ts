import { z } from 'zod';
import { env } from '../config/env.js';
import type { RecoFeature } from '../generated/prisma/enums.js';
import { logger } from './logger.js';

// The only client of the recommendation API (CODING.md § 14): modules never call it themselves.
// Every failure gives null, and the caller shows its fallback: the site always works without it.

const TIMEOUT_MS = 800; // under the 1 s the site allows the AI (CONTRACT.md § 3)
const MAX_FAILURES = 3; // in a row, before the calls pause
const PAUSE_MS = 30_000; // while paused, no call: the pages do not wait for a service that is down

/** The path of each recommendation type (CONTRACT.md § 3). */
const PATHS = {
  POPULAR: 'popular',
  COLD_START: 'cold-start',
  BUY_AGAIN: 'buy-again',
  USUAL: 'usual',
  SIMILAR: 'similar',
  REPLACE: 'replace',
  FOR_YOU: 'for-you',
  SEARCH_RERANK: 'search-rerank',
} as const satisfies Record<RecoFeature, string>;

/** A request of CONTRACT.md § 3. villagerId is null without the PERSONALIZATION consent. */
export type RecoRequest = {
  villagerId: string | null;
  sessionId: string;
  preferences: { diets: string[]; allergens: string[]; favoriteCategoryIds: string[] };
  limit?: number;
  excludeProductIds?: string[];
  productId?: string; // SIMILAR and REPLACE
  query?: string; // SEARCH_RERANK
  productIds?: string[]; // SEARCH_RERANK: the candidates, up to 100
};

// The answer of CONTRACT.md § 3. A wrong shape counts as a failure: nothing unchecked reaches a page.
const itemSchema = z.object({
  productId: z.string().min(1),
  score: z.number().nullish(),
  reasonCode: z.string().nullish(),
  reasonParams: z.record(z.string(), z.number().int()).nullish(),
  reason: z.string().nullish(),
});
const answerSchema = z.object({
  success: z.literal(true),
  data: z.object({
    type: z.string(),
    modelVersion: z.string().nullish(),
    items: z.array(itemSchema),
    emptyReason: z.string().nullish(),
  }),
});
export type RecoAnswer = z.infer<typeof answerSchema>['data'];

let failuresInARow = 0;
let pausedUntil = 0;

/** Asks the recommendation API; null when it is not configured, paused, slow, down or wrong. */
export async function askReco(type: RecoFeature, request: RecoRequest): Promise<RecoAnswer | null> {
  if (!env.RECO_API_URL || !env.RECO_API_KEY || Date.now() < pausedUntil) {
    return null;
  }
  try {
    const response = await fetch(`${env.RECO_API_URL}/v1/recommendations/${PATHS[type]}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${env.RECO_API_KEY}` },
      body: JSON.stringify(request),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    // 503: the API is up but this type's model is not loaded. A normal answer, not a failure:
    // it must not pause the other types.
    if (response.status === 503) {
      return null;
    }
    if (!response.ok) {
      throw new Error(`status ${response.status}`);
    }
    const answer = answerSchema.parse(await response.json());
    failuresInARow = 0;
    return answer.data;
  } catch (error) {
    recordFailure(type, error);
    return null;
  }
}

function recordFailure(type: RecoFeature, error: unknown): void {
  failuresInARow += 1;
  const paused = failuresInARow >= MAX_FAILURES;
  if (paused) {
    pausedUntil = Date.now() + PAUSE_MS;
    failuresInARow = 0;
  }
  // The type and the cause only: never the request, which holds the villager's preferences.
  const cause = error instanceof Error ? error.message : 'unknown error';
  logger.warn({ type, cause, paused }, 'Recommendation API unavailable: fallback used');
}
