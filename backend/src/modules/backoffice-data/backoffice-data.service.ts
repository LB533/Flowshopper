import { prisma } from '../../lib/db.js';
import { getPreferences } from '../preferences/preferences.service.js';
import type { CustomerSearchInput } from './backoffice-data.schemas.js';

/** Searches customers by pseudonym without selecting account or contact information. */
export async function searchCustomers(input: CustomerSearchInput) {
  return prisma.villager.findMany({
    where: {
      pseudonym: {
        contains: input.q,
        mode: 'insensitive',
      },
    },
    orderBy: { pseudonym: 'asc' },
    take: input.limit,
    // The pseudonym only: the id would link the villager to the purchase history (PRIVACY.md § 2).
    select: {
      pseudonym: true,
      createdAt: true,
    },
  });
}

/** Finds a customer and their confirmed purchases without selecting account information. */
async function findCustomer(pseudonym: string) {
  return prisma.villager.findUnique({
    where: { pseudonym },
    select: {
      id: true,
      pseudonym: true,
      origin: true,
      createdAt: true,
      orders: {
        where: { status: 'CONFIRMED' },
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          status: true,
          source: true,
          totalCents: true,
          createdAt: true,
          confirmedAt: true,
          items: {
            select: {
              productId: true,
              quantity: true,
              unitPriceCents: true,
            },
          },
        },
      },
    },
  });
}

type CustomerRecord = NonNullable<Awaited<ReturnType<typeof findCustomer>>>;

/** Retrieves the customer's recorded consent history. */
async function getCustomerConsents(villagerId: string) {
  return prisma.consent.findMany({
    where: { villagerId },
    orderBy: { createdAt: 'desc' },
    select: {
      purpose: true,
      granted: true,
      textVersion: true,
      createdAt: true,
    },
  });
}

type CustomerDetails = {
  customer: Pick<CustomerRecord, 'pseudonym' | 'origin' | 'createdAt'>;
  purchases: CustomerRecord['orders'];
  preferences: Awaited<ReturnType<typeof getPreferences>>;
  consents: Awaited<ReturnType<typeof getCustomerConsents>>;
};

/** Retrieves a customer's purchases, declared preferences and consent history. */
export async function getCustomerDetails(pseudonym: string): Promise<CustomerDetails | null> {
  const customer = await findCustomer(pseudonym);

  if (!customer) return null;

  const [preferences, consents] = await Promise.all([
    getPreferences(customer.id),
    getCustomerConsents(customer.id),
  ]);

  return {
    // Never the id: it is only used above, to read the rest.
    customer: {
      pseudonym: customer.pseudonym,
      origin: customer.origin,
      createdAt: customer.createdAt,
    },
    purchases: customer.orders,
    preferences,
    consents,
  };
}

/** Aggregates recorded feature usage for real or simulated sessions. */
export async function getUsageReport(simulated: boolean) {
  const usage = await prisma.analyticsEvent.groupBy({
    by: ['feature'],
    where: {
      simulated,
      session: {
        is: { simulated },
      },
    },
    _count: {
      _all: true,
    },
    orderBy: { feature: 'asc' },
  });

  return {
    simulated,
    used: usage.map((item) => ({
      feature: item.feature,
      eventCount:
        typeof item._count === 'object' && item._count !== null ? (item._count._all ?? 0) : 0,
    })),
    discovered: [],
    neverUsed: [],
    discoveryTrackingAvailable: false,
    featureCatalogueAvailable: false,
  };
}

const RECENT_PROBLEMS = 20;

/** The rows behind the data flow report, read together. */
async function readDataFlow(simulated: boolean) {
  return Promise.all([
    prisma.outboxEvent.groupBy({
      by: ['status'],
      where: { simulated },
      _count: { _all: true },
      orderBy: { status: 'asc' },
    }),
    prisma.outboxEvent.groupBy({
      by: ['type', 'status'],
      where: { simulated },
      _count: { _all: true },
      orderBy: [{ type: 'asc' }, { status: 'asc' }],
    }),
    prisma.outboxEvent.findMany({
      where: { simulated, status: { in: ['FAILED', 'REJECTED'] } },
      orderBy: { createdAt: 'desc' },
      take: RECENT_PROBLEMS,
      select: {
        id: true,
        type: true,
        status: true,
        attempts: true,
        lastError: true,
        rejectReason: true,
        createdAt: true,
      },
    }),
    prisma.outboxEvent.findFirst({
      where: { simulated, status: { in: ['PENDING', 'FAILED'] } },
      orderBy: { createdAt: 'asc' },
      select: { createdAt: true },
    }),
    prisma.erasureRequest.groupBy({ by: ['status'], _count: { _all: true } }),
  ]);
}

function countOf(row: { _count: { _all?: number } | true | undefined }): number {
  return typeof row._count === 'object' ? (row._count._all ?? 0) : 0;
}

/**
 * The data flow to the AI (INSTRUMENTATION.md § 5): the events for the AI by status and type, the
 * latest that failed or were refused, and the erasures still waiting for the AI. Never a villager
 * id nor an event's content: only types, counts, dates and causes.
 */
export async function getDataFlowReport(simulated: boolean) {
  const [byStatus, byType, problems, oldestWaiting, erasures] = await readDataFlow(simulated);

  return {
    simulated,
    byStatus: byStatus.map((row) => ({ status: row.status, count: countOf(row) })),
    byType: byType.map((row) => ({ type: row.type, status: row.status, count: countOf(row) })),
    recentProblems: problems,
    oldestWaitingAt: oldestWaiting?.createdAt ?? null,
    erasures: erasures.map((row) => ({ status: row.status, count: countOf(row) })),
  };
}
