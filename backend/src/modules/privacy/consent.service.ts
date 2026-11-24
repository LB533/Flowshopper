import type { ConsentPurpose, PrismaClient } from '../../generated/prisma/client.js';

export type CurrentConsents = Record<ConsentPurpose, boolean>;

/**
 * Current choice per purpose: the latest row wins (the table is append-only). A purpose the
 * villager never answered counts as not granted.
 */
export async function getCurrentConsents(
  prisma: PrismaClient,
  villagerId: string,
): Promise<CurrentConsents> {
  const latest = await prisma.consent.findMany({
    where: { villagerId },
    orderBy: [{ purpose: 'asc' }, { createdAt: 'desc' }],
    distinct: ['purpose'],
  });
  const current: CurrentConsents = { PERSONALIZATION: false, ANALYTICS: false };
  for (const consent of latest) current[consent.purpose] = consent.granted;
  return current;
}

/** Records a choice. Consents are never updated or deleted, only appended. */
export function recordConsent(
  prisma: PrismaClient,
  villagerId: string,
  purpose: ConsentPurpose,
  granted: boolean,
  textVersion: string,
) {
  return prisma.consent.create({ data: { villagerId, purpose, granted, textVersion } });
}
