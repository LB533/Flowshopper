"""Computes Usual and writes the file the API serves.

    cd AI && uv run python -m reco.usual.train

Every product each villager already bought, scored by frequency × recency with a half-life of
30 days (notebooks/04_popular_usual.ipynb), the erased villagers left out. The reasons are those of
Buy it again, built from the villager's own purchases (reco/buy_again/reasons.py).
"""

import argparse
import json
import os
from datetime import UTC, datetime
from pathlib import Path

import joblib
import pandas as pd

from reco.buy_again.features import load_data
from reco.buy_again.reasons import purchase_facts
from reco.erasure import read_erased
from reco.filters import product_allergens
from reco.usual.features import HALF_LIFE_DAYS, usual_scores

AI_DIR = Path(__file__).resolve().parents[2]


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--data-dir", type=Path, default=Path(os.environ.get("DATA_DIR", AI_DIR.parent / "Data")))
    parser.add_argument("--models-dir", type=Path, default=Path(os.environ.get("MODELS_DIR", AI_DIR / "models")))
    parser.add_argument("--state-dir", type=Path, default=Path(os.environ.get("STATE_DIR", AI_DIR / "state")))
    args = parser.parse_args()

    erased = read_erased(args.state_dir)
    lines, orders, catalog = load_data(args.data_dir, exclude=erased)
    candidates = usual_scores(lines)
    # The reasons look at the orders before the next one, as in Buy it again.
    next_order = orders.groupby("user_id").order_number.max() + 1
    candidates["target_order"] = candidates.user_id.map(next_order)
    candidates = pd.concat([candidates, purchase_facts(lines, candidates)], axis=1)
    candidates = candidates.drop(columns="target_order").rename(columns={"user_id": "villager_id"})
    # What the rules need about each product: allergens (None = unknown) and stock. Like Buy it
    # again, Usual does not filter on diets: it only shows what the villager already buys.
    products = pd.DataFrame({
        "product_id": catalog.id,
        "allergens": [product_allergens(cell) for cell in catalog.allergens],
        "stock": catalog.stock.astype(int),
    })

    as_of = lines.order_date.max() + pd.Timedelta(days=1)
    out = args.models_dir / "usual"
    out.mkdir(parents=True, exist_ok=True)
    meta = {
        "model_version": f"usual-{as_of:%Y-%m-%d}",
        "trained_at": datetime.now(UTC).isoformat(timespec="seconds"),
        "data_until": f"{lines.order_date.max():%Y-%m-%d}",
        "half_life_days": HALF_LIFE_DAYS,
        "villagers": int(candidates.villager_id.nunique()), "candidates": len(candidates),
        "erased_villagers_left_out": len(erased),
    }
    joblib.dump({"candidates": candidates, "products": products}, out / "serving.joblib")
    (out / "meta.json").write_text(json.dumps(meta, indent=2) + "\n")
    print(json.dumps(meta, indent=2))
    print(f"written to {out}")


if __name__ == "__main__":
    main()
