"""Trains Buy it again and writes the files the API serves.

    cd AI && uv run --group train python -m reco.buy_again.train

The same choices as the notebook (docs/BUY_AGAIN.md): LightGBM fitted on the target orders before
2026-08-01, sigmoid calibration on August, threshold chosen on September with the 80 % rule. Then
every villager's next order is scored with their whole history and saved for the API, which only
reads these files (no CSV, no LightGBM in the API image).
"""

import argparse
import json
import os
import time
from datetime import UTC, datetime
from pathlib import Path

import joblib
import lightgbm as lgb
import numpy as np
import pandas as pd
from sklearn.calibration import CalibratedClassifierCV
from sklearn.frozen import FrozenEstimator
from sklearn.metrics import average_precision_score, roc_auc_score

from reco.buy_again.features import MODEL_FEATURES, build_dataset, load_data, next_order_targets, training_targets
from reco.buy_again.reasons import purchase_facts
from reco.erasure import read_erased
from reco.filters import product_allergens

AI_DIR = Path(__file__).resolve().parents[2]
SEED = 42
FIT_END = pd.Timestamp("2026-08-01")  # target orders from this date on calibrate the model
VALID_START = pd.Timestamp("2026-09-01")  # validation month: threshold choice
TEST_START = pd.Timestamp("2026-10-01")  # held-out month: never used here
TARGET_PRECISION = 0.80  # at most 1 wrong suggestion in 5 (team decision, 2026-12-02)
MIN_ORDERS = 2  # below this, the API answers insufficient_history
K = 5
HISTORY_BINS = [1, 5, 10, 20, 30, 60]  # history groups the threshold must satisfy one by one


def fit(dataset: pd.DataFrame) -> tuple[lgb.LGBMClassifier, CalibratedClassifierCV]:
    # LightGBM with early stopping on August, then sigmoid calibration on August (model frozen).
    train = dataset[dataset.split == "train"]
    fit_rows, calib_rows = train[train.target_date < FIT_END], train[train.target_date >= FIT_END]
    booster = lgb.LGBMClassifier(n_estimators=2000, learning_rate=0.05, num_leaves=63,
                                 min_child_samples=100, subsample=0.8, subsample_freq=1,
                                 colsample_bytree=0.8, random_state=SEED, verbose=-1)
    booster.fit(fit_rows[MODEL_FEATURES], fit_rows.label,
                eval_X=(calib_rows[MODEL_FEATURES],), eval_y=(calib_rows.label,),
                callbacks=[lgb.early_stopping(50, verbose=False)])
    calibrated = CalibratedClassifierCV(FrozenEstimator(booster), method="sigmoid").fit(
        calib_rows[MODEL_FEATURES], calib_rows.label)
    return booster, calibrated


def choose_threshold(valid: pd.DataFrame) -> float:
    # Lowest threshold whose top-5 item precision reaches the target overall and in every history
    # group. Villagers with fewer than MIN_ORDERS orders get no list, so they are left out.
    eligible = valid[valid.u_orders >= MIN_ORDERS]
    top = (eligible.sort_values(["user_id", "score", "product_id"], ascending=[True, False, True])
           .groupby("user_id").head(K))
    group = pd.cut(top.u_orders, HISTORY_BINS)
    for t in np.round(np.arange(0.0, 0.96, 0.005), 3):
        shown = top.proba >= t
        if not shown.any():
            break
        per_group = top.label[shown].groupby(group[shown], observed=True).mean()
        if top.label[shown].mean() >= TARGET_PRECISION and per_group.min() >= TARGET_PRECISION:
            return float(t)
    raise RuntimeError("no threshold reaches the target precision in every group")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--data-dir", type=Path, default=Path(os.environ.get("DATA_DIR", AI_DIR.parent / "Data")))
    parser.add_argument("--models-dir", type=Path, default=Path(os.environ.get("MODELS_DIR", AI_DIR / "models")))
    # Where the API keeps the erased villagers: their orders are never used again (CONTRACT.md § 5).
    parser.add_argument("--state-dir", type=Path, default=Path(os.environ.get("STATE_DIR", AI_DIR / "state")))
    args = parser.parse_args()
    start = time.perf_counter()

    erased = read_erased(args.state_dir)
    lines, orders, catalog = load_data(args.data_dir, exclude=erased)
    dataset = build_dataset(lines, orders, catalog, training_targets(orders, VALID_START, TEST_START))
    booster, calibrated = fit(dataset)

    valid = dataset[dataset.split == "valid"].copy()
    valid["score"] = booster.predict_proba(valid[MODEL_FEATURES])[:, 1]
    valid["proba"] = calibrated.predict_proba(valid[MODEL_FEATURES])[:, 1]
    threshold = choose_threshold(valid)

    # Serving: every villager's next order, from their whole history, the day after the last order.
    as_of = lines.order_date.max() + pd.Timedelta(days=1)
    serve = build_dataset(lines, orders, catalog, next_order_targets(orders, as_of))
    serve["score"] = booster.predict_proba(serve[MODEL_FEATURES])[:, 1]
    serve["proba"] = calibrated.predict_proba(serve[MODEL_FEATURES])[:, 1]
    candidates = pd.concat(
        [serve[["user_id", "product_id", "u_orders", "score", "proba"]], purchase_facts(lines, serve)], axis=1,
    ).rename(columns={"user_id": "villager_id"})
    # What the rules need about each product: allergens (None = unknown) and stock.
    products = pd.DataFrame({
        "product_id": catalog.id,
        "allergens": [product_allergens(cell) for cell in catalog.allergens],
        "stock": catalog.stock.astype(int),
    })

    out = args.models_dir / "buy_again"
    out.mkdir(parents=True, exist_ok=True)
    meta = {
        "model_version": f"buy-again-{as_of:%Y-%m-%d}",
        "trained_at": datetime.now(UTC).isoformat(timespec="seconds"),
        "data_until": f"{lines.order_date.max():%Y-%m-%d}",
        "threshold": threshold, "max_k": K, "min_orders": MIN_ORDERS, "seed": SEED,
        "trees": int(booster.best_iteration_),
        "validation": {"roc_auc": roc_auc_score(valid.label, valid.score),
                       "pr_auc": average_precision_score(valid.label, valid.score)},
        "villagers": int(candidates.villager_id.nunique()), "candidates": len(candidates),
        "erased_villagers_left_out": len(erased),
    }
    joblib.dump({"booster": booster, "calibrated": calibrated, "features": MODEL_FEATURES}, out / "model.joblib")
    joblib.dump({"candidates": candidates, "products": products}, out / "serving.joblib")
    (out / "meta.json").write_text(json.dumps(meta, indent=2) + "\n")
    print(json.dumps(meta, indent=2))
    print(f"written to {out} in {time.perf_counter() - start:.0f} s")


if __name__ == "__main__":
    main()
