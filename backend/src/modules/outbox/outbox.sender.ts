import type { OutboxEvent } from '../../generated/prisma/client.js';
import { prisma } from '../../lib/db.js';
import { logger } from '../../lib/logger.js';
import { isRecoConfigured, sendEvents, type EventsAnswer, type RecoEvent } from '../../lib/reco.js';

const BATCH_SIZE = 100; // most events in one call (CONTRACT.md § 4.1)
const EVERY_MS = 10_000;
const MAX_WAIT_MS = 5 * 60_000; // after each failure the wait doubles, up to this
const MAX_TEXT_LENGTH = 500; // of a stored error or reject reason

/**
 * Sends the oldest waiting events in one batch and returns how many were sent. When the batch
 * is not received, marks them FAILED (they are sent again later) and throws.
 */
export async function sendPendingEvents(): Promise<number> {
  const rows = await prisma.outboxEvent.findMany({
    where: { status: { in: ['PENDING', 'FAILED'] } },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    take: BATCH_SIZE,
  });
  if (rows.length === 0) return 0;
  try {
    await markAnswered(await sendEvents(rows.map(toContract)));
    return rows.length;
  } catch (error) {
    await prisma.outboxEvent.updateMany({
      where: { id: { in: rows.map((row) => row.id) } },
      data: { status: 'FAILED', attempts: { increment: 1 }, lastError: messageOf(error) },
    });
    throw error;
  }
}

/** Sends the waiting events every 10 s, from the server's start; nothing when the API is not set. */
export function startOutboxSender(): void {
  if (!isRecoConfigured()) return;
  schedule(EVERY_MS);
}

// One batch at a time: the next one is planned only once this one is done. A full batch is
// followed at once by the next; a failure doubles the wait.
function schedule(waitMs: number): void {
  setTimeout(() => void sendThenSchedule(waitMs), waitMs).unref(); // never keeps the process alive
}

async function sendThenSchedule(waitMs: number): Promise<void> {
  try {
    const sent = await sendPendingEvents();
    schedule(sent === BATCH_SIZE ? 0 : EVERY_MS);
  } catch (error) {
    // At least twice the usual wait: after a full batch, waitMs is 0.
    const retryInMs = Math.min(Math.max(waitMs, EVERY_MS) * 2, MAX_WAIT_MS);
    // The cause only: never the events, which hold villagers' data.
    logger.warn(
      { cause: messageOf(error), retryInMs },
      'Events not sent to the recommendation API',
    );
    schedule(retryInMs);
  }
}

function toContract(row: OutboxEvent): RecoEvent {
  return {
    id: row.id,
    type: row.type,
    contractVersion: row.contractVersion,
    occurredAt: row.createdAt.toISOString(),
    sessionId: row.sessionId,
    villagerId: row.villagerId,
    simulated: row.simulated,
    payload: row.payload,
  };
}

// Accepted: SENT. Rejected: REJECTED with the reason, never sent again. An event the AI did not
// mention stays as it was and goes in the next batch.
async function markAnswered({ accepted, rejected }: EventsAnswer): Promise<void> {
  await prisma.$transaction([
    prisma.outboxEvent.updateMany({
      where: { id: { in: accepted } },
      data: { status: 'SENT', sentAt: new Date(), attempts: { increment: 1 }, lastError: null },
    }),
    ...rejected.map(({ id, reason }) =>
      prisma.outboxEvent.updateMany({
        where: { id },
        data: {
          status: 'REJECTED',
          rejectReason: reason.slice(0, MAX_TEXT_LENGTH),
          attempts: { increment: 1 },
        },
      }),
    ),
  ]);
  if (rejected.length > 0) {
    logger.warn({ rejected: rejected.length }, 'Events rejected by the recommendation API');
  }
}

function messageOf(error: unknown): string {
  return (error instanceof Error ? error.message : 'unknown error').slice(0, MAX_TEXT_LENGTH);
}
