import type { ConsentPurpose, Prisma } from '../../generated/prisma/client.ts';
import { prisma } from '../../lib/db.js';
import { getCurrentConsents, recordConsent } from '../privacy/consent.service.js';
import type { CurrentConsents } from '../privacy/consent.service.ts';
import type { RecordConsentInput } from './consents.schemas.ts';

/** Returns the current consent choices for a villager. */
export async function getConsents(villagerId: string): Promise<CurrentConsents> {
  return getCurrentConsents(villagerId);
}

/** Checks whether the latest choice grants the requested purpose. */
export async function hasConsent(villagerId: string, purpose: ConsentPurpose): Promise<boolean> {
  const consents = await getCurrentConsents(villagerId);
  return consents[purpose];
}

/** Appends a consent choice and creates an erasure request when personalization is withdrawn. */
export async function saveConsent(
  villagerId: string,
  input: RecordConsentInput,
): Promise<CurrentConsents> {
  const previous = await getCurrentConsents(villagerId);

  const isWithdrawal =
    input.purpose === 'PERSONALIZATION' && input.granted === false && previous.PERSONALIZATION;

  await prisma.$transaction(async (tx) => {
    await recordConsent(
      {
        villagerId,
        purpose: input.purpose,
        granted: input.granted,
        textVersion: input.textVersion,
      },
      tx,
    );
    if (isWithdrawal) await createErasureRequest(tx, villagerId);
  });

  return getCurrentConsents(villagerId);
}

/**
 * Asks the AI to erase the villager after a personalization withdrawal, and deletes their events
 * not sent yet: the AI must never receive them.
 */
async function createErasureRequest(
  tx: Prisma.TransactionClient,
  villagerId: string,
): Promise<void> {
  const villager = await tx.villager.findUniqueOrThrow({
    where: { id: villagerId },
    select: { pseudonym: true },
  });

  await tx.erasureRequest.create({
    data: {
      status: 'SITE_DONE',
      pendingVillagerId: villagerId,
      villagerPseudonym: villager.pseudonym,
    },
    select: { id: true },
  });
  // SENT events stay: the AI erases them, and the back-office counts them.
  await tx.outboxEvent.deleteMany({ where: { villagerId, status: { not: 'SENT' } } });
}
