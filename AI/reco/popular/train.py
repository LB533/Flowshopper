"""Computes Popular and writes the file the API serves.

    cd AI && uv run python -m reco.popular.train

The products bought most often over the last 30 days of the orders (notebooks/04_popular_usual.ipynb),
the erased villagers left out. No model: a ranking, with the figures of its reason.
"""

import argparse
import json
import os
from datetime import UTC, datetime
from pathlib import Path

import joblib
import pandas as pd

from reco.buy_again.features import load_data
from reco.cold_start.features import category_ids
from reco.erasure import read_erased
from reco.filters import product_allergens, tokens_of
from reco.popular.features import WINDOW_DAYS, recent_purchases

AI_DIR = Path(__file__).resolve().parents[2]


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--data-dir", type=Path, default=Path(os.environ.get("DATA_DIR", AI_DIR.parent / "Data")))
    parser.add_argument("--models-dir", type=Path, default=Path(os.environ.get("MODELS_DIR", AI_DIR / "models")))
    parser.add_argument("--state-dir", type=Path, default=Path(os.environ.get("STATE_DIR", AI_DIR / "state")))
    args = parser.parse_args()

    erased = read_erased(args.state_dir)
    lines, _, catalog = load_data(args.data_dir, exclude=erased)
    ranking = recent_purchases(lines)
    # A score between 0 and 1 for the contract: the purchases of the first product weigh 1.
    ranking["score"] = ranking.purchases / ranking.purchases.max()
    # What the filters need about each product: allergens (None = unknown), diet labels, stock, and
    # the ids of its categories for the favorites of cold start.
    products = pd.DataFrame({
        "product_id": catalog.id,
        "allergens": [product_allergens(cell) for cell in catalog.allergens],
        "labels": [tokens_of(cell) for cell in catalog.labels],
        "category": catalog.category,
        "categories": [category_ids(c, s) for c, s in zip(catalog.category, catalog.subcategory)],
        "stock": catalog.stock.astype(int),
    })

    as_of = lines.order_date.max() + pd.Timedelta(days=1)
    out = args.models_dir / "popular"
    out.mkdir(parents=True, exist_ok=True)
    meta = {
        "model_version": f"popular-{as_of:%Y-%m-%d}",
        "trained_at": datetime.now(UTC).isoformat(timespec="seconds"),
        "data_until": f"{lines.order_date.max():%Y-%m-%d}",
        "window_days": WINDOW_DAYS, "products": len(ranking),
        "erased_villagers_left_out": len(erased),
    }
    joblib.dump({"ranking": ranking, "products": products}, out / "serving.joblib")
    (out / "meta.json").write_text(json.dumps(meta, indent=2) + "\n")
    print(json.dumps(meta, indent=2))
    print(f"written to {out}")


if __name__ == "__main__":
    main()
