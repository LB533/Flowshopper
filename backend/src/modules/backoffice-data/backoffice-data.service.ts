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
