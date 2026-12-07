import type { ConsentPurpose, Prisma } from '../../generated/prisma/client.js';
import { prisma } from '../../lib/db.js';

export type CurrentConsents = Record<ConsentPurpose, boolean>;

export type ConsentChoice = {
  villagerId: string;
  purpose: ConsentPurpose;
  granted: boolean;
  textVersion: string;
};

/**
 * Current choice per purpose: the latest row wins (the table is append-only). A purpose the
 * villager never answered counts as not granted.
 */
export async function getCurrentConsents(villagerId: string): Promise<CurrentConsents> {
  const latest = await prisma.consent.findMany({
    where: { villagerId },
    orderBy: [{ purpose: 'asc' }, { createdAt: 'desc' }],
    distinct: ['purpose'],
    select: { purpose: true, granted: true },
  });
  const current: CurrentConsents = { PERSONALIZATION: false, ANALYTICS: false };
  for (const consent of latest) current[consent.purpose] = consent.granted;
  return current;
}

/** Records a choice. Consents are never updated or deleted, only appended. */
export async function recordConsent(
  choice: ConsentChoice,
  tx: Prisma.TransactionClient = prisma,
): Promise<void> {
  await tx.consent.create({ data: choice, select: { id: true } });
}
