"""Search reranking (notebooks/07_search_rerank.ipynb), from the models already loaded.

The site sends the products its search found, in its order. They come back in tiers: the products
the villager buys (Usual), then Picked for you, then the best sellers of the last 30 days, then the
site order; within a tier, the score of that tier. A visitor, a villager without consent or without
history keeps the site order. Rules: unknown product, out of stock, site exclusions and declared
allergens (unknown = never safe) are removed; `limit` at most. No training of its own.
"""

import pandas as pd

from reco.buy_again.reasons import explain as explain_usual
from reco.filters import is_safe
from reco.for_you.reasons import explain as explain_for_you
from reco.popular.reasons import explain as explain_popular

TIERS = 3  # usual, for you, popular: the score shown is (tier + score in the tier) / 3


def rerank(product_ids: list[str], villager_id: str | None, allergens: list[str], limit: int, excluded: set[str],
           today: pd.Timestamp, popular, usual=None, for_you=None) -> tuple[list[dict], str | None]:
    # The items (limit at most) or an empty list with its reason, never an error.
    declared = frozenset(allergens)
    site = []
    for p in dict.fromkeys(product_ids):  # the site order, each product once
        product = popular.products.get(p)
        if p in excluded or product is None:
            continue
        product_allergens, _, _, stock = product
        if stock > 0 and is_safe(product_allergens, declared):
            site.append(p)
    if not site:
        return [], "no_eligible_product"

    bought = {c.product_id: c for c in usual.candidates.get(villager_id, [])} if usual and villager_id else {}
    new = {c.product_id: c for c in for_you.candidates.get(villager_id, [])} if for_you and villager_id else {}
    if not bought and not new:
        return [{"productId": p} for p in site[:limit]], None  # no history or no consent: the site order

    best_sellers = {p: (purchases, score) for p, purchases, score in popular.ranking}

    def tier(p: str) -> tuple[float, dict]:
        if p in bought:
            return 2 + bought[p].score, explain_usual(bought[p].facts, today)
        if p in new:
            return 1 + new[p].score, explain_for_you(for_you.names.get(new[p].because, ""), new[p].together)
        if p in best_sellers:
            purchases, score = best_sellers[p]
            return score, explain_popular(purchases, popular.days)
        return 0.0, {}

    scored = sorted(((p, *tier(p)) for p in site), key=lambda row: -row[1])  # stable: ties keep the site order
    return [{"productId": p, "score": round(score / TIERS, 3), **reason} if score > 0 else {"productId": p}
            for p, score, reason in scored[:limit]], None
