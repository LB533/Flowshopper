import { prisma } from '../../lib/db.js';
import { eraseVillager } from '../../lib/reco.js';

const BATCH_SIZE = 20; // erasures sent in one pass, one call each

// An erasure the AI has not confirmed yet (CONTRACT.md § 5).
const WAITING = { status: 'SITE_DONE', pendingVillagerId: { not: null } } as const;

/** The villagers whose erasure the AI has not confirmed yet: their events wait for it. */
export async function villagersBeingErased(): Promise<string[]> {
  const rows = await prisma.erasureRequest.findMany({
    where: WAITING,
    select: { pendingVillagerId: true },
  });
  return rows.flatMap((row) => row.pendingVillagerId ?? []);
}

/**
 * Sends the oldest erasure requests to the AI, one call each (CONTRACT.md § 5), and returns how
 * many it confirmed. A confirmed request keeps only the pseudonym. Stops at the first failure
 * and throws: that request and the next ones are sent again at the next pass.
 */
export async function sendPendingErasures(): Promise<number> {
  const requests = await prisma.erasureRequest.findMany({
    where: WAITING,
    orderBy: [{ requestedAt: 'asc' }, { id: 'asc' }],
    take: BATCH_SIZE,
    select: { id: true, pendingVillagerId: true },
  });
  let confirmed = 0;
  for (const { id, pendingVillagerId } of requests) {
    if (!pendingVillagerId) continue; // never: WAITING excludes it, but the type does not know
    try {
      await eraseVillager(pendingVillagerId);
    } catch (error) {
      await prisma.erasureRequest.update({ where: { id }, data: { attempts: { increment: 1 } } });
      throw error;
    }
    await prisma.erasureRequest.update({
      where: { id },
      data: {
        status: 'COMPLETED',
        completedAt: new Date(),
        pendingVillagerId: null,
        attempts: { increment: 1 },
      },
    });
    confirmed += 1;
  }
  return confirmed;
}
