import type { Prisma } from '../../generated/prisma/client.js';
import type { RecoFeature } from '../../generated/prisma/enums.js';
import { isSimulated } from '../../lib/request-context.js';
import { hasConsent } from '../consents/consents.service.js';
import {
  CONTRACT_VERSION,
  catalogPayloads,
  villagerPayloads,
  type CatalogEvent,
  type VillagerEvent,
} from './outbox.schemas.js';

// The events for the AI are written in the transaction of the action they describe (outbox
// pattern): no action without its event, no event without its action. The sender
// (outbox.sender.ts) sends them later, so an action never waits for the AI.

type Tx = Prisma.TransactionClient;

const PAYLOADS = { ...catalogPayloads, ...villagerPayloads };

/** Stores catalog events for the AI (CONTRACT.md § 4.2), in the caller's transaction. */
export async function recordCatalogEvents(tx: Tx, events: CatalogEvent[]): Promise<void> {
  if (events.length === 0) return;
  await tx.outboxEvent.createMany({ data: events.map((event) => toRow(event, null)) });
}

/**
 * Stores events about the villager for the AI (CONTRACT.md § 4.3, § 4.4), in the caller's
 * transaction; nothing without their PERSONALIZATION consent.
 */
export async function recordVillagerEvents(
  tx: Tx,
  villagerId: string,
  events: VillagerEvent[],
): Promise<void> {
  if (events.length === 0 || !(await hasConsent(villagerId, 'PERSONALIZATION'))) return;
  await tx.outboxEvent.createMany({ data: events.map((event) => toRow(event, villagerId)) });
}

/** The stock of a product after a change, as the AI accepts it: never below 0. */
export function stockChanged(productId: string, quantity: number): CatalogEvent {
  return { type: 'stock_changed', payload: { productId, quantity: Math.max(0, quantity) } };
}

/**
 * The events of a cart line going from `before` to `after` units. An addition from a
 * recommendation list is also sent as `reco_added_to_cart` (CONTRACT.md § 4.4).
 */
export function cartChanged(
  line: { productId: string; before: number; after: number },
  addedFrom?: RecoFeature | null,
): VillagerEvent[] {
  const { productId, before, after } = line;
  if (after < before) {
    return [{ type: 'cart_item_removed', payload: { productId, quantity: before - after } }];
  }
  if (after === before) return [];
  const quantity = after - before;
  const added: VillagerEvent = { type: 'cart_item_added', payload: { productId, quantity } };
  if (!addedFrom) return [added];
  return [added, { type: 'reco_added_to_cart', payload: { productId, quantity, type: addedFrom } }];
}

function toRow(
  event: CatalogEvent | VillagerEvent,
  villagerId: string | null,
): Prisma.OutboxEventCreateManyInput {
  const payload = PAYLOADS[event.type].parse(event.payload);
  return {
    villagerId,
    // Never tied to a visit: the events of the AI and the analytics stay apart.
    sessionId: null,
    type: event.type,
    contractVersion: CONTRACT_VERSION,
    payload,
    // Typed copies of the payload, for the back-office indicators.
    productId: 'productId' in payload ? payload.productId : null,
    // Every reaction to a list (reco_*) says which list it was.
    recoFeature: 'type' in payload ? payload.type : null,
    // The simulator's events reach the AI flagged: it can leave them out (CONTRACT.md § 4.1).
    simulated: isSimulated(),
  };
}
