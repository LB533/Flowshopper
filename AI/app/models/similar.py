"""Similar products and Replacements, served from the files written by reco/similar/train.py.

The same rules answer both routes (notebooks/03_similar_products § 7 and § 8). The candidates are
the products of the same shelf, minus the product itself and its other formats, the site's
exclusions, the out-of-stock products, and what the declared allergens (unknown = never safe) and
diets rule out. Model 3 ranks them, ties by product id; one format per product.

The files are loaded with joblib, which runs code from the file: only files written by our own
training are loaded, from MODELS_DIR (read-only in Docker).
"""

import json
import logging
from pathlib import Path

import joblib
import numpy as np
import pandas as pd

from reco.filters import fits_diets, is_safe
from reco.similar.reasons import explain

logger = logging.getLogger("reco")


class SimilarModel:
    def __init__(self, meta: dict, serving: dict):
        self.version: str = meta["model_version"]
        self.weights: dict[str, float] = meta["weights"]
        self.products: pd.DataFrame = serving["products"].reset_index(drop=True)
        self.text: np.ndarray = serving["text"]  # product × product, model 1
        self.numeric: np.ndarray = serving["numeric"]  # product × product, model 2
        self.position = {pid: i for i, pid in enumerate(self.products.product_id)}

    def forget(self, villager_id: str) -> None:
        # Erasure (CONTRACT.md § 5): nothing to forget, this model holds no villager data.
        return None

    def recommend(self, product_id: str, allergens: list[str], diets: list[str], limit: int,
                  excluded: set[str]) -> tuple[list[dict], str | None]:
        # The items (limit at most) or an empty list with its reason, never an error.
        i = self.position.get(product_id)
        if i is None:
            return [], "no_eligible_product"  # a product the catalog does not know
        p, product = self.products, self.products.iloc[i]
        declared_allergens, declared_diets = frozenset(allergens), frozenset(diets)
        keep = ((p.subcategory == product.subcategory)  # same shelf
                & (p.base_name != product.base_name)  # neither the product nor another format of it
                & (p.stock > 0) & ~p.product_id.isin(excluded)).to_numpy()
        allowed = [is_safe(a, declared_allergens) and fits_diets(labels, category, declared_diets)
                   for a, labels, category in zip(p.allergens, p.labels, p.category)]
        pool = np.flatnonzero(keep & np.array(allowed, dtype=bool))
        if not len(pool):
            return [], "no_eligible_product"

        scores = self._score(i, pool)
        items, formats = [], set()
        for k in sorted(range(len(pool)), key=lambda k: (-scores[k], p.product_id.iat[pool[k]])):
            other = p.iloc[pool[k]]
            if other.base_name in formats:  # one format per product: the best scored one
                continue
            formats.add(other.base_name)
            items.append({"productId": other.product_id, "score": round(float(scores[k]), 3),
                          **explain(product, other)})
            if len(items) == limit:
                break
        return items, None

    def _score(self, i: int, pool: np.ndarray) -> np.ndarray:
        # Model 3: each part from 0 to 1 within the candidates, then the weighted sum.
        labels = self.products.labels
        parts = {
            "text": _rescale(self.text[i, pool].astype(float)),
            "subcategory": np.ones(len(pool)),  # same shelf, by rule
            "numeric": _rescale(self.numeric[i, pool].astype(float)),
            "labels": np.array([_jaccard(labels.iat[i], labels.iat[j]) for j in pool]),
        }
        return sum(weight * parts[name] for name, weight in self.weights.items())


def _rescale(score: np.ndarray) -> np.ndarray:
    # Min-max within the candidates: the best one gets 1, the worst 0.
    low, high = score.min(), score.max()
    return (score - low) / (high - low) if high > low else np.zeros_like(score)


def _jaccard(a: frozenset[str], b: frozenset[str]) -> float:
    # Labels in common divided by all the labels of both products; 0 when neither has any.
    return len(a & b) / len(a | b) if a | b else 0.0


def load_similar(models_dir: Path) -> SimilarModel | None:
    # None when the training has not run: the routes then answer 503.
    folder = models_dir / "similar"
    if not (folder / "meta.json").exists() or not (folder / "serving.joblib").exists():
        logger.warning("Similar products are not loaded: no files in %s (run reco.similar.train)", folder)
        return None
    meta = json.loads((folder / "meta.json").read_text(encoding="utf-8"))
    return SimilarModel(meta, joblib.load(folder / "serving.joblib"))
