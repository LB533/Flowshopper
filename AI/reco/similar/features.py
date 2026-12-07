"""Similar products: what the training computes once from the catalog (notebooks/03_similar_products).

Everything here depends on the catalog only, never on a villager. The API receives the result and
never needs scikit-learn: the text and numeric similarities of every pair of products are
precomputed, and the API only combines them for the candidates of a request.
"""

import warnings
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity

from reco.filters import product_allergens, tokens_of

NUTRITION = ["energy_kcal", "fat_g", "saturated_fat_g", "sugars_g", "salt_g", "protein_g", "fiber_g"]
NUTRISCORE = {"A": 1, "B": 2, "C": 3, "D": 4, "E": 5}
# The name ends with its size ("400 g", "1 kg", "500 ml", "pack of 3"): without it, sizes group.
SIZE_SUFFIX = r"\s+(?:\d+(?:\.\d+)?\s*(?:g|kg|ml|l|L|piece|pieces)|pack of \d+)$"


def load_catalog(data_dir: Path) -> pd.DataFrame:
    # Read as text, so that an empty cell stays "" and is never guessed.
    return pd.read_csv(data_dir / "flowshopper_catalog.csv", dtype=str, keep_default_na=False)


def product_table(catalog: pd.DataFrame) -> pd.DataFrame:
    # One row per product, in catalog order: what the rules and the reasons need.
    nutrition = catalog[NUTRITION].replace("", np.nan).astype(float)
    products = pd.DataFrame({
        "product_id": catalog["id"],
        "base_name": catalog["name"].str.replace(SIZE_SUFFIX, "", regex=True),  # groups the formats
        "category": catalog["category"],
        "subcategory": catalog["subcategory"],
        "labels": [tokens_of(cell) for cell in catalog["labels"]],
        "allergens": [product_allergens(cell) for cell in catalog["allergens"]],  # None = unknown
        "stock": catalog["stock"].astype(int),
        "unit_price": catalog["unit_price_bells"].astype(float),
        "unit_price_basis": catalog["unit_price_basis"],
        "nutriscore": catalog["nutriscore"].map(NUTRISCORE),  # 1 (A) to 5 (E), NaN when unknown
        "edible": nutrition.notna().any(axis=1),
    })
    # Standardised nutrition, for the "less salt" part of the reasons.
    z = (nutrition - nutrition.mean()) / nutrition.std()
    return pd.concat([products, z.add_prefix("z_")], axis=1)


def text_similarity(catalog: pd.DataFrame) -> np.ndarray:
    # Model 1: cosine of the TF-IDF vectors of the name (without brand nor size, written twice: it
    # says what the product is) and the description. 0 = no word in common, 1 = the same words.
    base = catalog["name"].str.replace(SIZE_SUFFIX, "", regex=True)
    names = [b.removeprefix(brand).strip() for b, brand in zip(base, catalog["brand"])]
    texts = (pd.Series(names, index=catalog.index) + " ") * 2 + catalog["description"]
    tfidf = TfidfVectorizer(stop_words="english", sublinear_tf=True, min_df=2).fit_transform(texts)
    return cosine_similarity(tfidf).astype(np.float32)


def numeric_similarity(catalog: pd.DataFrame) -> np.ndarray:
    # Model 2: 1 / (1 + mean gap of the standardised numbers both products have). The unit price
    # (log) only counts for the same unit, and an edible product is never compared with another.
    nutrition = catalog[NUTRITION].replace("", np.nan).astype(float)
    numbers = nutrition.assign(nutriscore=catalog["nutriscore"].map(NUTRISCORE),
                               log_price=np.log(catalog["unit_price_bells"].astype(float)))
    z = ((numbers - numbers.mean()) / numbers.std()).to_numpy()
    gaps = np.abs(z[:, None, :] - z[None, :, :])  # product × product × number, NaN when unknown
    basis = catalog["unit_price_basis"].to_numpy()
    gaps[:, :, -1][basis[:, None] != basis[None, :]] = np.nan  # never per kg with per piece
    with warnings.catch_warnings():  # a pair with no number in common warns, and simply gets 0
        warnings.simplefilter("ignore", RuntimeWarning)
        mean_gap = np.nanmean(gaps, axis=2)
    score = np.nan_to_num(1 / (1 + mean_gap), nan=0.0)  # nothing in common: 0
    edible = nutrition.notna().any(axis=1).to_numpy()
    score[edible[:, None] != edible[None, :]] = 0.0
    return score.astype(np.float32)

