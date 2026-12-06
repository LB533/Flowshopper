"""Computes Picked for you and writes the file the API serves.

    cd AI && uv run --group train python -m reco.for_you.train

Item-based kNN on every order (notebooks/06_for_you.ipynb), the erased villagers left out: for each
villager, the 50 best products never bought, with the bought product and the number of villagers
behind each reason, in a few seconds.
"""

import argparse
import json
import os
from datetime import UTC, datetime
from pathlib import Path

import joblib
import pandas as pd

from reco.buy_again.features import load_data
from reco.erasure import read_erased
from reco.filters import product_allergens, tokens_of
from reco.for_you.features import NEIGHBORS, TOP, candidates
from reco.similar.features import SIZE_SUFFIX

AI_DIR = Path(__file__).resolve().parents[2]


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--data-dir", type=Path, default=Path(os.environ.get("DATA_DIR", AI_DIR.parent / "Data")))
    parser.add_argument("--models-dir", type=Path, default=Path(os.environ.get("MODELS_DIR", AI_DIR / "models")))
    parser.add_argument("--state-dir", type=Path, default=Path(os.environ.get("STATE_DIR", AI_DIR / "state")))
    args = parser.parse_args()

    erased = read_erased(args.state_dir)
    lines, _, catalog = load_data(args.data_dir, exclude=erased)
    found = candidates(lines, catalog.id.tolist())
    # What the filters and the reasons need about each product: allergens (None = unknown), diet
    # labels, category, stock, and the name without its size ("Plain tofu", not "Plain tofu 400 g").
    products = pd.DataFrame({
        "product_id": catalog.id,
        "name": catalog.name.str.replace(SIZE_SUFFIX, "", regex=True),
        "allergens": [product_allergens(cell) for cell in catalog.allergens],
        "labels": [tokens_of(cell) for cell in catalog.labels],
        "category": catalog.category,
        "stock": catalog.stock.astype(int),
    })

    as_of = lines.order_date.max() + pd.Timedelta(days=1)
    out = args.models_dir / "for_you"
    out.mkdir(parents=True, exist_ok=True)
    meta = {
        "model_version": f"for-you-{as_of:%Y-%m-%d}",
        "trained_at": datetime.now(UTC).isoformat(timespec="seconds"),
        "data_until": f"{lines.order_date.max():%Y-%m-%d}",
        "neighbors": NEIGHBORS, "top": TOP,
        "villagers": int(found.villager_id.nunique()), "candidates": len(found),
        "erased_villagers_left_out": len(erased),
    }
    joblib.dump({"candidates": found, "products": products}, out / "serving.joblib")
    (out / "meta.json").write_text(json.dumps(meta, indent=2) + "\n")
    print(json.dumps(meta, indent=2))
    print(f"written to {out}")


if __name__ == "__main__":
    main()
