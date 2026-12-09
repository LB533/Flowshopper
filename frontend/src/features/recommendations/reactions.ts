import { z } from 'zod';
import { apiSend } from '@/lib/api/browser';
import type { RecoType } from './reco.schemas';
import type { ViewSource } from './view-source';

// The villager's reactions to the lists and browsing (CONTRACT.md § 4.4), sent to the site server, which keeps
// them only with the PERSONALIZATION consent. Sent in the background, a few at a time: a page
// never waits for them, and a failure is not the villager's business.

export type Reaction =
  | { type: 'reco_shown'; payload: { type: RecoType; productIds: string[]; fallback: boolean } }
  | { type: 'reco_clicked'; payload: { type: RecoType; productId: string } }
  | { type: 'reco_dismissed'; payload: { type: RecoType; productId: string } }
  | { type: 'product_viewed'; payload: { productId: string; source: ViewSource } }
  | { type: 'search_performed'; payload: { query: string; resultCount: number } };

/** The reactions of one moment go together: the lists of a page show at the same time. */
const BATCH_MS = 500;
/** The site server's limit per call. */
const MAX_PER_CALL = 20;

let queue: Reaction[] = [];
let timer: ReturnType<typeof setTimeout> | undefined;

export function sendReaction(reaction: Reaction): void {
  queue.push(reaction);
  timer ??= setTimeout(flush, BATCH_MS);
}

function flush(): void {
  timer = undefined;
  const reactions = queue;
  queue = [];
  for (let i = 0; i < reactions.length; i += MAX_PER_CALL) {
    void apiSend('/recommendations/reactions', {
      method: 'POST',
      body: { reactions: reactions.slice(i, i + MAX_PER_CALL) },
      dataSchema: z.null(),
    });
  }
}
