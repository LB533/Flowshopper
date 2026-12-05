import type { ConsentPurpose } from '../../generated/prisma/client.ts';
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

  await recordConsent({
    villagerId,
    purpose: input.purpose,
    granted: input.granted,
    textVersion: input.textVersion,
  });

  const isWithdrawal =
    input.purpose === 'PERSONALIZATION' && input.granted === false && previous.PERSONALIZATION;

  if (isWithdrawal) {
    await createErasureRequest(villagerId);
  }

  return getCurrentConsents(villagerId);
}

/** Creates the site-side erasure request for a personalization withdrawal. */
async function createErasureRequest(villagerId: string): Promise<void> {
  const villager = await prisma.villager.findUniqueOrThrow({
    where: { id: villagerId },
    select: { pseudonym: true },
  });

  await prisma.erasureRequest.create({
    data: {
      status: 'SITE_DONE',
      pendingVillagerId: villagerId,
      villagerPseudonym: villager.pseudonym,
    },
    select: { id: true },
  });
}
