import { randomUUID } from 'node:crypto';
import type { Prisma } from '../../generated/prisma/client.js';
import { HttpError } from '../../lib/http-error.js';
import { prisma } from '../../lib/db.js';
import { getCurrentConsents } from '../privacy/consent.service.js';
import type { AnalyticsBatch } from './analytics.schemas.js';

const siteSessionSelect = {
  id: true,
  villagerId: true,
} satisfies Prisma.SiteSessionSelect;

type SiteSessionResult = Prisma.SiteSessionGetPayload<{
  select: typeof siteSessionSelect;
}>;

type CreateSiteSessionInput = {
  sessionId: string | null;
  villagerId: string;
  deviceClass: string | null;
};

type SaveAnalyticsInput = {
  sessionId: string;
  villagerId: string;
  batch: AnalyticsBatch;
};

/** Creates a site session or reuses the authenticated villager's existing session. */
export async function getOrCreateSiteSession(
  input: CreateSiteSessionInput,
): Promise<SiteSessionResult> {
  const { sessionId, villagerId, deviceClass } = input;

  if (sessionId) {
    const existing = await prisma.siteSession.findUnique({
      where: { id: sessionId },
      select: siteSessionSelect,
    });

    if (existing?.villagerId === villagerId && existing !== null) {
      return existing;
    }
  }

  return prisma.siteSession.create({
    data: {
      id: randomUUID(),
      villagerId,
      deviceClass,
      simulated: false,
    },
    select: siteSessionSelect,
  });
}

/** Stores a batch of analytics events after verifying session ownership and consent. */
export async function saveAnalyticsEvents(input: SaveAnalyticsInput): Promise<number> {
  const { sessionId, villagerId, batch } = input;

  const session = await prisma.siteSession.findFirst({
    where: { id: sessionId, villagerId, simulated: false },
    select: { id: true },
  });

  if (!session) {
    throw new HttpError(401, 'A valid site session is required.');
  }

  const consents = await getCurrentConsents(villagerId);

  if (!consents.ANALYTICS) {
    throw new HttpError(403, 'Analytics consent is required.');
  }

  const result = await prisma.analyticsEvent.createMany({
    data: batch.events.map((event) => ({
      id: event.id,
      sessionId,
      name: event.name,
      feature: event.feature,
      ...(event.props === undefined ? {} : { props: event.props as Prisma.InputJsonObject }),
      simulated: false,
    })),
    skipDuplicates: true,
  });

  return result.count;
}
