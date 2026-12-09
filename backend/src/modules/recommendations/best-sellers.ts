import { prisma } from '../../lib/db.js';

/** How long the ranking is kept: best sellers over months of orders barely move in a minute. */
const RANKING_TTL_MS = 60_000;

let ranking: { computedAt: number; ids: Promise<string[]> } | null = null;

/**
 * Every product sold in a confirmed order, the most sold first (#54, docs/ARCHITECTURE.md
 * § Performance). Ranking all the order lines takes about 60 ms on the seeded history, so it is
 * kept for a minute and shared by every request, even those that arrive while it is computed. A
 * computation that fails is not kept.
 */
export function bestSellerRanking(now = Date.now()): Promise<string[]> {
  if (!ranking || now - ranking.computedAt > RANKING_TTL_MS) {
    ranking = { computedAt: now, ids: rankProducts() };
  }
  return ranking.ids;
}

/** Forgets the ranking, so the next call computes it again (tests: orders change between them). */
export function forgetBestSellerRanking(): void {
  ranking = null;
}

async function rankProducts(): Promise<string[]> {
  try {
    const sold = await prisma.orderItem.groupBy({
      by: ['productId'],
      where: { order: { status: 'CONFIRMED' } },
      _sum: { quantity: true },
      orderBy: [{ _sum: { quantity: 'desc' } }, { productId: 'asc' }],
    });
    return sold.map((row) => row.productId);
  } catch (error) {
    ranking = null;
    throw error;
  }
}
