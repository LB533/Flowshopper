"""The evaluation protocol shared by every recommendation feature (docs/BUY_AGAIN.md § Evaluation protocol).

Moved from notebooks/02_buy_again.ipynb without changing it: split by date, one target order per
villager (the first of the month, when the villager has history before it), every product of that
order is relevant, Precision@k, Recall@k and NDCG@k for k = 3 and 5 averaged over villagers, an empty
list scores 0, coverage next to them, and a paired bootstrap for the gap between two recommenders.
"""

from collections.abc import Callable
from dataclasses import dataclass

import numpy as np
import pandas as pd

from reco.buy_again.features import training_targets

VALID_START = pd.Timestamp("2026-09-01")  # validation month: every choice is made on it
TEST_START = pd.Timestamp("2026-10-01")  # held-out month: final figures, used once
KS = (3, 5)
SEED = 42
DRAWS = 2000  # bootstrap draws

# A recommender gets the order lines known before the cut-off and the villagers to serve, and gives
# each villager's product ids, best first. It never sees the target orders.
Recommender = Callable[[pd.DataFrame, list[str]], dict[str, list[str]]]


@dataclass(frozen=True)
class Split:
    name: str  # "valid" or "test"
    history: pd.DataFrame  # the order lines dated before the cut-off: all a recommender may use
    truth: dict[str, set[str]]  # villager -> every product of their target order
    catalog_size: int  # for the catalog coverage


def make_split(lines: pd.DataFrame, orders: pd.DataFrame, catalog_size: int, name: str) -> Split:
    # Villagers without any order before the cut-off are cold start: not evaluated here.
    targets = training_targets(orders, VALID_START, TEST_START)
    targets = targets[targets.split == name]
    cutoff = {"valid": VALID_START, "test": TEST_START}[name]
    truth = lines[lines.order_id.isin(targets.order_id)].groupby("user_id").product_id.agg(set).to_dict()
    return Split(name, lines[lines.order_date < cutoff].reset_index(drop=True), truth, catalog_size)


def hide_history(split: Split, n: int) -> pd.DataFrame:
    # Cold start (#37): the history where each evaluated villager keeps only their n most recent
    # orders before the cut-off, as if they had joined recently. The others keep everything.
    h = split.history
    evaluated = h.user_id.isin(split.truth)
    last = h[evaluated].groupby("user_id").order_number.max()
    return h[~evaluated | (h.order_number > h.user_id.map(last) - n)].reset_index(drop=True)


def ranking_metrics(ranked: dict[str, list[str]], truth: dict[str, set[str]], ks=KS) -> pd.DataFrame:
    # One row per evaluated villager (every key of `truth`). A missing or empty list scores 0:
    # staying silent is never rewarded by these metrics, coverage is reported next to them.
    rows = []
    for user, relevant in truth.items():
        items = ranked.get(user, [])
        row = {"user_id": user, "served": len(items) > 0}
        for k in ks:
            hits = [p in relevant for p in items[:k]]
            dcg = sum(h / np.log2(i + 2) for i, h in enumerate(hits))
            ideal = sum(1 / np.log2(i + 2) for i in range(min(k, len(relevant))))
            row[f"P@{k}"] = sum(hits) / k
            row[f"R@{k}"] = sum(hits) / len(relevant)
            row[f"NDCG@{k}"] = dcg / ideal
        rows.append(row)
    return pd.DataFrame(rows).set_index("user_id")


def summarize(per_user: pd.DataFrame, ks=KS) -> pd.Series:
    # Means over every villager, plus coverage and precision over the villagers served only.
    out = per_user.drop(columns="served").mean()
    out["coverage"] = per_user.served.mean()
    for k in ks:
        out[f"P@{k}_served"] = per_user.loc[per_user.served, f"P@{k}"].mean()
    return out


def evaluate(recommender: Recommender, split: Split, k: int = max(KS)) -> tuple[pd.DataFrame, pd.Series]:
    # Per-villager metrics and their summary, with two measures of what is shown (top k):
    # the share of the catalog suggested at least once, and how popular the suggestions are
    # (share of the villagers of the history who bought them).
    ranked = recommender(split.history, sorted(split.truth))
    per_user = ranking_metrics(ranked, split.truth)
    summary = summarize(per_user)
    shown = [p for items in ranked.values() for p in items[:k]]
    buyers = split.history.groupby("product_id").user_id.nunique() / split.history.user_id.nunique()
    summary["catalog_coverage"] = len(set(shown)) / split.catalog_size
    summary["popularity"] = buyers.reindex(shown).fillna(0).mean() if shown else np.nan
    return per_user, summary


def bootstrap_gap(a: pd.DataFrame, b: pd.DataFrame, metrics: list[str]) -> pd.DataFrame:
    # Mean gap a − b per villager, with a 95 % interval from the same resampled villagers.
    rng = np.random.default_rng(SEED)
    a, b = a.sort_index(), b.sort_index()
    draws = rng.integers(0, len(a), size=(DRAWS, len(a)))
    out = {}
    for m in metrics:
        diff = (a[m] - b[m]).to_numpy()
        boot = diff[draws].mean(axis=1)
        out[m] = {"gap": diff.mean(), "low_95": np.quantile(boot, 0.025), "high_95": np.quantile(boot, 0.975)}
    return pd.DataFrame(out).T
