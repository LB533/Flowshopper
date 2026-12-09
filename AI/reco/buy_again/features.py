"""Buy it again: target orders, candidates and features, shared by training and serving.

Leak rule (docs/BUY_AGAIN.md § No leak): the features of a target order n use only the villager's
orders 1..n-1, and the global product figures only the orders dated strictly before the target date.
"""

from pathlib import Path

import numpy as np
import pandas as pd

# Feature lists, in a fixed order: the model is trained and served with this order.
USER_PRODUCT = [
    "up_count", "up_share", "up_orders_since_last", "up_orders_since_first", "up_days_since_last",
    "up_interval_orders_mean", "up_interval_orders_std", "up_interval_days_mean",
    "up_interval_days_std", "up_due_ratio", "up_in_last_order", "up_last3_share", "up_trend",
]
VILLAGER = ["u_orders", "u_basket_mean", "u_reorder_rate", "u_days_between_orders", "u_distinct_products"]
PRODUCT = ["p_order_share", "p_reorder_prob", "p_unit_price_rank"]
CATEGORICAL = ["category", "subcategory"]
# Raw counts that grow with the length of the history. Train histories are shorter than serving
# ones, so the model extrapolated on them: they stay in the dataset, out of the model.
LENGTH_DEPENDENT = ["up_count", "u_orders", "u_distinct_products", "up_orders_since_first"]
MODEL_FEATURES = [f for f in USER_PRODUCT + VILLAGER + PRODUCT if f not in LENGTH_DEPENDENT] + CATEGORICAL


def load_data(data_dir: Path, exclude: frozenset[str] | set[str] = frozenset()) -> tuple[pd.DataFrame, pd.DataFrame, pd.DataFrame]:
    # The provided CSV files: order lines, one row per order, and the catalog (cells kept as text,
    # so that an empty cell stays "" and is never guessed). The orders of the villagers in
    # `exclude` (erased, CONTRACT.md § 5) are dropped before anything is computed from them.
    lines = pd.read_csv(data_dir / "flowshopper_orders.csv", parse_dates=["order_date"],
                        dtype={"order_id": str, "user_id": str, "product_id": str})
    lines = lines[~lines.user_id.isin(exclude)].reset_index(drop=True)
    catalog = pd.read_csv(data_dir / "flowshopper_catalog.csv", dtype=str, keep_default_na=False)
    orders = (
        lines.groupby("order_id", as_index=False)
        .agg(user_id=("user_id", "first"), order_number=("order_number", "first"),
             order_date=("order_date", "first"), n_items=("product_id", "size"))
        .sort_values(["user_id", "order_number"], ignore_index=True)
    )
    return lines, orders, catalog


def training_targets(orders: pd.DataFrame, valid_start: pd.Timestamp, test_start: pd.Timestamp) -> pd.DataFrame:
    # Train: every order n ≥ 2 before valid_start. Validation and test: the first order of each
    # villager in their month, when the villager has history before it (otherwise: cold start).
    def first_in(start: pd.Timestamp, end: pd.Timestamp | None) -> pd.DataFrame:
        mask = orders.order_date >= start
        if end is not None:
            mask &= orders.order_date < end
        first = orders[mask].sort_values("order_number").drop_duplicates("user_id")
        return first[first.order_number >= 2]

    return pd.concat([
        orders[(orders.order_number >= 2) & (orders.order_date < valid_start)].assign(split="train"),
        first_in(valid_start, test_start).assign(split="valid"),
        first_in(test_start, None).assign(split="test"),
    ], ignore_index=True)


def next_order_targets(orders: pd.DataFrame, as_of: pd.Timestamp) -> pd.DataFrame:
    # One target per villager: the order they have not placed yet, on day `as_of`. Its features use
    # every order of the villager: this is what the API serves.
    assert as_of > orders.order_date.max(), "as_of must come after every known order"
    last = orders.sort_values("order_number").drop_duplicates("user_id", keep="last")
    return pd.DataFrame({
        "order_id": "NEXT-" + last.user_id, "user_id": last.user_id,
        "order_number": last.order_number + 1, "order_date": as_of, "n_items": 0, "split": "serve",
    }).reset_index(drop=True)


def build_candidates(lines: pd.DataFrame, orders: pd.DataFrame, targets: pd.DataFrame) -> pd.DataFrame:
    # Candidates of a target order n: the products the villager bought in orders 1..n-1, i.e. whose
    # first purchase has a number below n. Label: the product is in order n (0 for a future order).
    first_buy = (lines.groupby(["user_id", "product_id"], as_index=False).order_number.min()
                 .rename(columns={"order_number": "first_order"}))
    t = targets[["order_id", "user_id", "order_number", "order_date", "split"]].rename(
        columns={"order_id": "target_order_id", "order_number": "target_order", "order_date": "target_date"})
    cand = t.merge(first_buy, on="user_id")
    cand = cand[cand.first_order < cand.target_order].drop(columns="first_order")

    bought = lines[["order_id", "product_id"]].rename(columns={"order_id": "target_order_id"})
    cand = cand.merge(bought.assign(label=1), on=["target_order_id", "product_id"], how="left")
    cand["label"] = cand.label.fillna(0).astype("int8")

    # The last order of the history (n-1) and its date: the only dates the features may use.
    previous = orders[["user_id", "order_number", "order_date"]].rename(
        columns={"order_number": "history_last_order", "order_date": "history_last_date"})
    cand["history_last_order"] = cand.target_order - 1
    cand = cand.merge(previous, on=["user_id", "history_last_order"], how="left")
    return cand.sort_values(["split", "user_id", "target_order", "product_id"], ignore_index=True)


def user_product_features(lines: pd.DataFrame, candidates: pd.DataFrame) -> pd.DataFrame:
    # Purchase events with the gap to the villager's previous purchase of the same product.
    buys = lines[["user_id", "product_id", "order_number", "order_date"]].sort_values(
        ["user_id", "product_id", "order_number"], ignore_index=True)
    pair = buys.groupby(["user_id", "product_id"], sort=False)
    buys["gap_orders"] = pair.order_number.diff()
    buys["gap_days"] = pair.order_date.diff().dt.days

    # Each candidate joined with the villager's purchases of the product, kept only before n. The
    # first purchase kept has no previous one in the history: its gap is NaN, as wanted.
    key = candidates[["user_id", "product_id", "target_order"]].reset_index(names="row")
    ev = key.merge(buys, on=["user_id", "product_id"])
    ev = ev[ev.order_number < ev.target_order]
    ev["in_last3"] = ev.order_number >= ev.target_order - 3
    ev["in_last5"] = ev.order_number >= ev.target_order - 5
    agg = ev.groupby("row").agg(
        up_count=("order_number", "size"), first_order=("order_number", "min"),
        last_order=("order_number", "max"), last_date=("order_date", "max"),
        up_interval_orders_mean=("gap_orders", "mean"), up_interval_orders_std=("gap_orders", "std"),
        up_interval_days_mean=("gap_days", "mean"), up_interval_days_std=("gap_days", "std"),
        in_last3=("in_last3", "sum"), in_last5=("in_last5", "sum"),
    ).reindex(candidates.index)

    h = candidates.target_order - 1  # orders in the history
    f = pd.DataFrame(index=candidates.index)
    f["up_count"] = agg.up_count
    f["up_share"] = agg.up_count / h
    f["up_orders_since_last"] = h - agg.last_order
    f["up_orders_since_first"] = h - agg.first_order
    # Days up to order n-1, never up to order n: its date is not known when the list is shown.
    f["up_days_since_last"] = (candidates.history_last_date - agg.last_date).dt.days
    for col in ["up_interval_orders_mean", "up_interval_orders_std", "up_interval_days_mean", "up_interval_days_std"]:
        f[col] = agg[col]
    f["up_due_ratio"] = (candidates.target_order - agg.last_order) / agg.up_interval_orders_mean
    f["up_in_last_order"] = (agg.last_order == h).astype("int8")
    f["up_last3_share"] = agg.in_last3 / np.minimum(3, h)
    older = h - 5
    f["up_trend"] = agg.in_last5 / np.minimum(5, h) - ((agg.up_count - agg.in_last5) / older).where(older > 0)
    return f


def villager_features(lines: pd.DataFrame, orders: pd.DataFrame, candidates: pd.DataFrame) -> pd.DataFrame:
    # Per order: how many of its lines were re-purchases (product bought in an earlier order).
    first_buy = lines.groupby(["user_id", "product_id"]).order_number.transform("min")
    repeat = (lines.order_number > first_buy).groupby(lines.order_id).sum()
    o = orders.assign(repeat_lines=orders.order_id.map(repeat)).sort_values(["user_id", "order_number"])
    by_user = o.groupby("user_id")
    # Cumulative figures over orders 1..m, read at m = n-1 for a target n (also for a future order).
    cumulative = pd.DataFrame({
        "user_id": o.user_id, "order_number": o.order_number,
        "items": by_user.n_items.cumsum(), "repeats": by_user.repeat_lines.cumsum(),
        "first_items": by_user.n_items.transform("first"),
        "first_date": by_user.order_date.transform("first"), "last_date": o.order_date,
    })
    t = candidates[["target_order_id", "user_id", "target_order"]].drop_duplicates("target_order_id")
    t = t.assign(order_number=t.target_order - 1).merge(cumulative, on=["user_id", "order_number"])

    h = t.order_number
    v = pd.DataFrame({"target_order_id": t.target_order_id, "u_orders": h, "u_basket_mean": t["items"] / h})
    v["u_reorder_rate"] = (t.repeats / (t["items"] - t.first_items)).where(h >= 2)
    v["u_days_between_orders"] = ((t.last_date - t.first_date).dt.days / (h - 1)).where(h >= 2)
    distinct = candidates.groupby("target_order_id").size().rename("u_distinct_products")
    return v.merge(distinct.reset_index(), on="target_order_id")


def product_time_features(lines: pd.DataFrame, orders: pd.DataFrame, catalog: pd.DataFrame,
                          until: pd.Timestamp) -> pd.DataFrame:
    # Daily cumulative counts per product, strictly before each date: no order of the target day.
    days = pd.date_range(lines.order_date.min(), until)

    def cumulative_before(events: pd.DataFrame) -> pd.DataFrame:
        counts = pd.crosstab(events.order_date, events.product_id)
        counts = counts.reindex(index=days, columns=catalog.id, fill_value=0)
        return counts.cumsum().shift(1, fill_value=0)

    rank = lines.groupby(["user_id", "product_id"]).order_number.rank(method="first")
    lines_before = cumulative_before(lines)
    first_buys = cumulative_before(lines[rank == 1])
    second_buys = cumulative_before(lines[rank == 2])
    orders_before = orders.groupby("order_date").size().reindex(days, fill_value=0).cumsum().shift(1, fill_value=0)

    out = pd.DataFrame({
        "p_order_share": lines_before.div(orders_before.replace(0, np.nan), axis=0).stack(),
        "p_reorder_prob": (second_buys / first_buys.replace(0, np.nan)).stack(),
    })
    out.index.names = ["target_date", "product_id"]
    return out.reset_index()


def product_static_features(catalog: pd.DataFrame) -> pd.DataFrame:
    # Category and unit-price percentile within the same subcategory and unit basis.
    p = catalog[["id", "category", "subcategory"]].rename(columns={"id": "product_id"})
    price = catalog.unit_price_bells.astype(float)
    p["p_unit_price_rank"] = price.groupby([catalog.subcategory, catalog.unit_price_basis]).rank(pct=True)
    return p


def build_dataset(lines: pd.DataFrame, orders: pd.DataFrame, catalog: pd.DataFrame,
                  targets: pd.DataFrame) -> pd.DataFrame:
    # Candidates of every target order with all their features.
    candidates = build_candidates(lines, orders, targets)
    dataset = (
        pd.concat([candidates, user_product_features(lines, candidates)], axis=1)
        .merge(villager_features(lines, orders, candidates), on="target_order_id", how="left")
        .merge(product_time_features(lines, orders, catalog, until=targets.order_date.max()),
               on=["target_date", "product_id"], how="left")
        .merge(product_static_features(catalog), on="product_id", how="left")
    )
    assert len(dataset) == len(candidates)
    for col in CATEGORICAL:
        # A fixed category list from the catalog, so that training and serving encode them alike.
        dataset[col] = pd.Categorical(dataset[col], categories=sorted(catalog[col].unique()))
    return dataset
