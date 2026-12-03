"""Buy it again, served from the files written by reco/buy_again/train.py (docs/BUY_AGAIN.md).

Order of the rules, none of which changes a score: site exclusions, unknown or out-of-stock
product, declared allergens (unknown = never safe), threshold, then k at most.

The files are loaded with joblib, which runs code from the file: only files written by our own
training are loaded, from MODELS_DIR (read-only in Docker).
"""

import json
import logging
from dataclasses import dataclass
from pathlib import Path

import joblib
import pandas as pd

from reco.buy_again.reasons import explain
from reco.filters import is_safe

logger = logging.getLogger("reco")
FACTS = ["streak", "recent_count", "recent_window", "purchases", "gap_days_mean", "gap_days_std",
         "last_purchase", "in_last_order"]


@dataclass(frozen=True)
class Candidate:
    product_id: str
    score: float  # raw model score: the ranking
    proba: float  # calibrated probability: the threshold and the score shown
    facts: dict  # what the reason is built from


class BuyAgainModel:
    def __init__(self, meta: dict, candidates: pd.DataFrame, products: pd.DataFrame, erased: set[str]):
        self.version: str = meta["model_version"]
        self.threshold: float = meta["threshold"]
        self.max_k: int = meta["max_k"]
        self.min_orders: int = meta["min_orders"]
        # Per product: allergens (None = unknown) and stock at training time.
        self.products = {p: (a, int(s)) for p, a, s in zip(products.product_id, products.allergens, products.stock)}
        # Per villager: orders in the history and candidates best first (model order, ties by id).
        # Erased villagers are never loaded (CONTRACT.md § 5).
        kept = candidates[~candidates.villager_id.isin(erased)].sort_values(
            ["villager_id", "score", "product_id"], ascending=[True, False, True])
        self.orders = kept.groupby("villager_id").u_orders.first().to_dict()
        self.candidates = {
            villager: [Candidate(r.product_id, float(r.score), float(r.proba), {f: getattr(r, f) for f in FACTS})
                       for r in rows.itertuples()]
            for villager, rows in kept.groupby("villager_id")
        }

    def forget(self, villager_id: str) -> None:
        # Erasure: the villager's data leaves the memory at once.
        self.candidates.pop(villager_id, None)
        self.orders.pop(villager_id, None)

    def _shown_possible(self, product_id: str, allergens: frozenset[str], excluded: set[str]) -> bool:
        if product_id in excluded or product_id not in self.products:
            return False
        product_allergens, stock = self.products[product_id]
        return stock > 0 and is_safe(product_allergens, allergens)

    def recommend(self, villager_id: str, allergens: list[str], limit: int, excluded: set[str],
                  today: pd.Timestamp) -> tuple[list[dict], str | None]:
        # The items (k at most) or an empty list with its reason, never an error.
        rows = self.candidates.get(villager_id)
        if rows is None or self.orders[villager_id] < self.min_orders:
            return [], "insufficient_history"  # unknown villager, erased, or fewer than 2 orders
        declared = frozenset(allergens)
        eligible = [c for c in rows if self._shown_possible(c.product_id, declared, excluded)]
        if not eligible:
            return [], "no_eligible_product"
        confident = [c for c in eligible if c.proba >= self.threshold][:min(limit, self.max_k)]
        if not confident:
            return [], "not_confident_enough"
        return [{"productId": c.product_id, "score": round(c.proba, 3), **explain(c.facts, today)}
                for c in confident], None


def load_buy_again(models_dir: Path, erased: set[str]) -> BuyAgainModel | None:
    # None when the training has not run: the route then answers 503 and /health modelReady false.
    folder = models_dir / "buy_again"
    if not (folder / "meta.json").exists() or not (folder / "serving.joblib").exists():
        logger.warning("Buy it again is not loaded: no files in %s (run reco.buy_again.train)", folder)
        return None
    meta = json.loads((folder / "meta.json").read_text(encoding="utf-8"))
    serving = joblib.load(folder / "serving.joblib")
    return BuyAgainModel(meta, serving["candidates"], serving["products"], erased)
