"""Popular, served from the files written by reco/popular/train.py (notebooks/04_popular_usual.ipynb).

The same list for everyone: the products bought most often over the last 30 days. Rules, none of
which changes the order: site exclusions, unknown or out-of-stock product, declared allergens
(unknown = never safe) and diets, then `limit` at most.

The files are loaded with joblib, which runs code from the file: only files written by our own
training are loaded, from MODELS_DIR (read-only in Docker).
"""

import json
import logging
from pathlib import Path

import joblib

from reco.filters import fits_diets, is_safe
from reco.popular.reasons import explain

logger = logging.getLogger("reco")


class PopularModel:
    def __init__(self, meta: dict, serving: dict):
        self.version: str = meta["model_version"]
        self.days: int = meta["window_days"]
        products = serving["products"]
        # Per product: allergens (None = unknown), diet labels, category and stock at training time.
        self.products = {p: (a, labels, c, int(s)) for p, a, labels, c, s in zip(
            products.product_id, products.allergens, products.labels, products.category, products.stock)}
        # Best first, ties by product id (reco/popular/features.py).
        self.ranking = [(r.product_id, int(r.purchases), float(r.score)) for r in serving["ranking"].itertuples()]

    def forget(self, villager_id: str) -> None:
        # Erasure (CONTRACT.md § 5): nothing to forget, counts hold no villager. The next training
        # leaves the villager's orders out.
        return None

    def _allowed(self, product_id: str, allergens: frozenset[str], diets: frozenset[str], excluded: set[str]) -> bool:
        if product_id in excluded or product_id not in self.products:
            return False
        product_allergens, labels, category, stock = self.products[product_id]
        return stock > 0 and is_safe(product_allergens, allergens) and fits_diets(labels, category, diets)

    def recommend(self, allergens: list[str], diets: list[str], limit: int,
                  excluded: set[str]) -> tuple[list[dict], str | None]:
        # The items (limit at most) or an empty list with its reason, never an error.
        declared_allergens, declared_diets = frozenset(allergens), frozenset(diets)
        items = [{"productId": p, "score": round(score, 3), **explain(purchases, self.days)}
                 for p, purchases, score in self.ranking
                 if self._allowed(p, declared_allergens, declared_diets, excluded)][:limit]
        return items, None if items else "no_eligible_product"


def load_popular(models_dir: Path) -> PopularModel | None:
    # None when the training has not run: the route then answers 503.
    folder = models_dir / "popular"
    if not (folder / "meta.json").exists() or not (folder / "serving.joblib").exists():
        logger.warning("Popular is not loaded: no files in %s (run reco.popular.train)", folder)
        return None
    meta = json.loads((folder / "meta.json").read_text(encoding="utf-8"))
    return PopularModel(meta, joblib.load(folder / "serving.joblib"))
