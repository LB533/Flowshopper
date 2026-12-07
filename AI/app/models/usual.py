"""Usual, served from the files written by reco/usual/train.py (notebooks/04_popular_usual.ipynb).

Every product the villager already bought, frequency × recency first. Rules, none of which changes
the order: site exclusions, unknown or out-of-stock product, declared allergens (unknown = never
safe), then `limit` at most. Like Buy it again, no diet filter: only what the villager already buys.
The reasons are those of Buy it again, from the villager's own purchases.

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
    score: float  # frequency × recency, between 0 and 1: the ranking and the score shown
    facts: dict  # what the reason is built from


class UsualModel:
    def __init__(self, meta: dict, candidates: pd.DataFrame, products: pd.DataFrame, erased: set[str]):
        self.version: str = meta["model_version"]
        # Per product: allergens (None = unknown) and stock at training time.
        self.products = {p: (a, int(s)) for p, a, s in zip(products.product_id, products.allergens, products.stock)}
        # Per villager: candidates best first, ties by id. Erased villagers are never loaded (CONTRACT.md § 5).
        kept = candidates[~candidates.villager_id.isin(erased)].sort_values(
            ["villager_id", "score", "product_id"], ascending=[True, False, True])
        self.candidates = {
            villager: [Candidate(r.product_id, float(r.score), {f: getattr(r, f) for f in FACTS})
                       for r in rows.itertuples()]
            for villager, rows in kept.groupby("villager_id")
        }

    def forget(self, villager_id: str) -> None:
        # Erasure: the villager's data leaves the memory at once.
        self.candidates.pop(villager_id, None)

    def _allowed(self, product_id: str, allergens: frozenset[str], excluded: set[str]) -> bool:
        if product_id in excluded or product_id not in self.products:
            return False
        product_allergens, stock = self.products[product_id]
        return stock > 0 and is_safe(product_allergens, allergens)

    def recommend(self, villager_id: str, allergens: list[str], limit: int, excluded: set[str],
                  today: pd.Timestamp) -> tuple[list[dict], str | None]:
        # The items (limit at most) or an empty list with its reason, never an error.
        rows = self.candidates.get(villager_id)
        if rows is None:
            return [], "insufficient_history"  # unknown villager, erased, or no order
        declared = frozenset(allergens)
        eligible = [c for c in rows if self._allowed(c.product_id, declared, excluded)][:limit]
        if not eligible:
            return [], "no_eligible_product"
        return [{"productId": c.product_id, "score": round(c.score, 3), **explain(c.facts, today)}
                for c in eligible], None


def load_usual(models_dir: Path, erased: set[str]) -> UsualModel | None:
    # None when the training has not run: the route then answers 503.
    folder = models_dir / "usual"
    if not (folder / "meta.json").exists() or not (folder / "serving.joblib").exists():
        logger.warning("Usual is not loaded: no files in %s (run reco.usual.train)", folder)
        return None
    meta = json.loads((folder / "meta.json").read_text(encoding="utf-8"))
    serving = joblib.load(folder / "serving.joblib")
    return UsualModel(meta, serving["candidates"], serving["products"], erased)
