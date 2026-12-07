"""Builds the files the API serves for Similar products and Replacements.

    cd AI && uv run --group train python -m reco.similar.train

The choices of notebooks/03_similar_products: model 3 (text 0.4, shelf 0.3, numbers 0.2, labels
0.1), on the same shelf. Nothing is learnt from the villagers: everything comes from the catalog,
so the files only change with the catalog, and erasures do not concern them. The API reads the
precomputed similarities and never needs the CSV files nor scikit-learn.
"""

import argparse
import hashlib
import json
import os
import time
from datetime import UTC, datetime
from pathlib import Path

import joblib

from reco.similar.features import load_catalog, numeric_similarity, product_table, text_similarity

AI_DIR = Path(__file__).resolve().parents[2]
WEIGHTS = {"text": 0.4, "subcategory": 0.3, "numeric": 0.2, "labels": 0.1}  # notebook § 5 and § 6


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--data-dir", type=Path, default=Path(os.environ.get("DATA_DIR", AI_DIR.parent / "Data")))
    parser.add_argument("--models-dir", type=Path, default=Path(os.environ.get("MODELS_DIR", AI_DIR / "models")))
    args = parser.parse_args()
    start = time.perf_counter()

    catalog = load_catalog(args.data_dir)
    products = product_table(catalog)
    serving = {"products": products, "text": text_similarity(catalog), "numeric": numeric_similarity(catalog)}

    built = datetime.now(UTC)
    meta = {
        "model_version": f"similar-{built:%Y-%m-%d}",
        "trained_at": built.isoformat(timespec="seconds"),
        # Which catalog the files come from: the start of its SHA-256, to spot outdated files.
        "catalog_sha256": hashlib.sha256((args.data_dir / "flowshopper_catalog.csv").read_bytes()).hexdigest()[:12],
        "weights": WEIGHTS,
        "products": len(products),
        # The stock of the catalog file: the API leaves these out until it receives stock events.
        "out_of_stock": int((products.stock == 0).sum()),
    }

    out = args.models_dir / "similar"
    out.mkdir(parents=True, exist_ok=True)
    joblib.dump(serving, out / "serving.joblib")
    (out / "meta.json").write_text(json.dumps(meta, indent=2) + "\n")
    print(json.dumps(meta, indent=2))
    print(f"written to {out} in {time.perf_counter() - start:.1f} s")


if __name__ == "__main__":
    main()
