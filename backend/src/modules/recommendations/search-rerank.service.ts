import { randomUUID } from 'node:crypto';
import { askReco } from '../../lib/reco.js';
import { hasConsent } from '../consents/consents.service.js';
import { getPreferences } from '../preferences/preferences.service.js';

/** Most search results the AI may reorder in one call (CONTRACT.md § 3). */
export const MAX_RERANK_CANDIDATES = 100;

/**
 * The search results in the AI's order for this villager, or null to keep the store's order:
 * a visitor, no PERSONALIZATION consent, fewer than two results, or no answer.
 */
export async function rerankSearch(
  villagerId: string | null,
  query: string,
  productIds: string[],
): Promise<string[] | null> {
  if (!villagerId || productIds.length < 2) return null;
  if (!(await hasConsent(villagerId, 'PERSONALIZATION'))) return null;
  const { diets, allergens, favoriteCategoryIds } = await getPreferences(villagerId);
  const answer = await askReco('SEARCH_RERANK', {
    villagerId,
    // The contract asks for one; a new one each time, so the searches are never tied to a visit.
    sessionId: randomUUID(),
    preferences: { diets, allergens, favoriteCategoryIds },
    query,
    productIds: productIds.slice(0, MAX_RERANK_CANDIDATES),
  });
  if (!answer) return null;
  // Only the candidates, each once: the AI never adds a product to a search.
  const candidates = new Set(productIds);
  const moved = [...new Set(answer.items.map((item) => item.productId))].filter((id) =>
    candidates.has(id),
  );
  // The products the AI left out keep the store's order, after its own (CONTRACT.md § 3).
  const movedIds = new Set(moved);
  return [...moved, ...productIds.filter((id) => !movedIds.has(id))];
}
