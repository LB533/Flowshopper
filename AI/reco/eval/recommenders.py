"""Recommenders run by the shared evaluation (python -m reco.eval run --feature <name>).

Each one is a function (history, villagers) -> {villager: product ids, best first}, as
reco.eval.protocol.Recommender says. Every feature adds its own here when it is built.
"""

import pandas as pd

K = 5  # the longest list the protocol looks at (k = 3 and 5)


def top(scored: pd.DataFrame, k: int = K) -> dict[str, list[str]]:
    # Highest score first; ties broken by product id so that the lists are reproducible.
    best = scored.sort_values(["user_id", "score", "product_id"], ascending=[True, False, True])
    return best.groupby("user_id").head(k).groupby("user_id").product_id.agg(list).to_dict()


def usual_products(history: pd.DataFrame, villagers: list[str]) -> dict[str, list[str]]:
    # The baseline of docs/BUY_AGAIN.md, among the products the villager already bought:
    # up_share / (1 + up_orders_since_last), frequency × recency.
    own = history[history.user_id.isin(villagers)]
    villager = own.groupby("user_id").order_number.agg(orders="nunique", last_order="max")
    pairs = (own.groupby(["user_id", "product_id"]).order_number.agg(bought="nunique", last_bought="max")
             .reset_index().join(villager, on="user_id"))
    pairs["score"] = pairs.bought / pairs.orders / (1 + pairs.last_order - pairs.last_bought)
    return top(pairs)


RECOMMENDERS = {"baseline": usual_products}
