import type { Prisma } from '../../generated/prisma/client.js';
import { prisma } from '../../lib/db.js';
import { HttpError } from '../../lib/http-error.js';
import { getConsents } from '../consents/consents.service.js';
import { getPreferences } from '../preferences/preferences.service.js';

const VILLAGER_SELECT = {
  id: true,
  pseudonym: true,
  origin: true,
  createdAt: true,
  account: {
    select: {
      email: true,
    },
  },
} satisfies Prisma.VillagerSelect;

const ORDER_SELECT = {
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
  payment: {
    select: {
      provider: true,
      status: true,
      amountCents: true,
      createdAt: true,
      updatedAt: true,
    },
  },
} satisfies Prisma.OrderSelect;

type VillagerData = Prisma.VillagerGetPayload<{
  select: typeof VILLAGER_SELECT;
}>;

type OrderData = Prisma.OrderGetPayload<{
  select: typeof ORDER_SELECT;
}>;

export type MyData = {
  profile: {
    id: string;
    pseudonym: string;
    origin: VillagerData['origin'];
    createdAt: Date;
    email: string | null;
  };
  preferences: Awaited<ReturnType<typeof getPreferences>>;
  consents: Awaited<ReturnType<typeof getConsents>>;
  orders: OrderData[];
};

/** Converts a database villager into the public profile representation. */
function toProfile(villager: VillagerData): MyData['profile'] {
  return {
    id: villager.id,
    pseudonym: villager.pseudonym,
    origin: villager.origin,
    createdAt: villager.createdAt,
    email: villager.account?.email ?? null,
  };
}

/** Returns the villager's profile, preferences, consents and orders. */
export async function getMyData(villagerId: string): Promise<MyData> {
  const villager = await prisma.villager.findUnique({
    where: { id: villagerId },
    select: VILLAGER_SELECT,
  });

  if (!villager) {
    throw new HttpError(404, 'Villager not found');
  }

  const [preferences, consents, orders] = await Promise.all([
    getPreferences(villagerId),
    getConsents(villagerId),
    prisma.order.findMany({
      where: { villagerId },
      orderBy: { createdAt: 'desc' },
      select: ORDER_SELECT,
    }),
  ]);

  return {
    profile: toProfile(villager),
    preferences,
    consents,
    orders,
  };
}

/** Creates an AI erasure request and deletes the villager's site data atomically. */
export async function eraseMyData(villagerId: string): Promise<boolean> {
  return prisma.$transaction(async (tx) => {
    const villager = await tx.villager.findUnique({
      where: { id: villagerId },
      select: { pseudonym: true },
    });

    if (!villager) {
      return false;
    }

    const deleted = await tx.villager.deleteMany({
      where: { id: villagerId },
    });

    if (deleted.count === 0) {
      return false;
    }

    await tx.erasureRequest.create({
      data: {
        villagerPseudonym: villager.pseudonym,
        pendingVillagerId: villagerId,
        status: 'SITE_DONE',
      },
      select: { id: true },
    });

    return true;
  });
}
