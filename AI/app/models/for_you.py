"""Picked for you, served from the files written by reco/for_you/train.py (notebooks/06_for_you.ipynb).

Products the villager has never bought, from what similar villagers buy (item-based kNN). Rules,
none of which changes the order: site exclusions, unknown or out-of-stock product, declared allergens
(unknown = never safe) and diets, then `limit` at most.

The files are loaded with joblib, which runs code from the file: only files written by our own
training are loaded, from MODELS_DIR (read-only in Docker).
"""

import json
import logging
from dataclasses import dataclass
from pathlib import Path

import joblib
import pandas as pd

from reco.filters import fits_diets, is_safe
from reco.for_you.reasons import explain

logger = logging.getLogger("reco")


@dataclass(frozen=True)
class Candidate:
    product_id: str
    score: float  # kNN score scaled to [0, 1] for the villager: the ranking and the score shown
    because: str  # the bought product that explains it
    together: int  # villagers who bought both


class ForYouModel:
    def __init__(self, meta: dict, candidates: pd.DataFrame, products: pd.DataFrame, erased: set[str]):
        self.version: str = meta["model_version"]
        # Per product: allergens (None = unknown), diet labels, category, stock, and the names for the reasons.
        self.products = {p: (a, labels, c, int(s)) for p, a, labels, c, s in zip(
            products.product_id, products.allergens, products.labels, products.category, products.stock)}
        self.names = dict(zip(products.product_id, products.name))
        # Per villager: candidates best first, ties by id. Erased villagers are never loaded (CONTRACT.md § 5).
        kept = candidates[~candidates.villager_id.isin(erased)].sort_values(
            ["villager_id", "score", "product_id"], ascending=[True, False, True])
        self.candidates = {
            villager: [Candidate(r.product_id, float(r.score), r.because, int(r.together)) for r in rows.itertuples()]
            for villager, rows in kept.groupby("villager_id")
        }

    def forget(self, villager_id: str) -> None:
        # Erasure: the villager's data leaves the memory at once.
        self.candidates.pop(villager_id, None)

    def _allowed(self, product_id: str, allergens: frozenset[str], diets: frozenset[str], excluded: set[str]) -> bool:
        if product_id in excluded or product_id not in self.products:
            return False
        product_allergens, labels, category, stock = self.products[product_id]
        return stock > 0 and is_safe(product_allergens, allergens) and fits_diets(labels, category, diets)

    def recommend(self, villager_id: str, allergens: list[str], diets: list[str], limit: int,
                  excluded: set[str]) -> tuple[list[dict], str | None]:
        # The items (limit at most) or an empty list with its reason, never an error.
        rows = self.candidates.get(villager_id)
        if rows is None:
            return [], "insufficient_history"  # unknown villager, erased, or no order
        declared_allergens, declared_diets = frozenset(allergens), frozenset(diets)
        eligible = [c for c in rows if self._allowed(c.product_id, declared_allergens, declared_diets, excluded)][:limit]
        if not eligible:
            return [], "no_eligible_product"
        return [{"productId": c.product_id, "score": round(c.score, 3),
                 **explain(self.names.get(c.because, ""), c.together)} for c in eligible], None


def load_for_you(models_dir: Path, erased: set[str]) -> ForYouModel | None:
    # None when the training has not run: the route then answers 503.
    folder = models_dir / "for_you"
    if not (folder / "meta.json").exists() or not (folder / "serving.joblib").exists():
        logger.warning("Picked for you is not loaded: no files in %s (run reco.for_you.train)", folder)
        return None
    meta = json.loads((folder / "meta.json").read_text(encoding="utf-8"))
    serving = joblib.load(folder / "serving.joblib")
    return ForYouModel(meta, serving["candidates"], serving["products"], erased)
