"""Usual: the score chosen in notebooks/04_popular_usual.ipynb, shared by training and evaluation.

The share of the villager's orders that contain the product, where each order weighs
0.5 ** (age in days / 30): a habit that stopped fades away. It beat the baseline of Buy it again on
validation and on the test month (P@3 +1.3 points on October).
"""

import pandas as pd

HALF_LIFE_DAYS = 30


def usual_scores(lines: pd.DataFrame, half_life_days: int = HALF_LIFE_DAYS) -> pd.DataFrame:
    # One row per (villager, product) of `lines`, score between 0 and 1. Ages count from the day
    # after the last order of `lines`, so that the most recent order weighs almost 1.
    as_of = lines.order_date.max() + pd.Timedelta(days=1)
    lines = lines.assign(weight=0.5 ** ((as_of - lines.order_date).dt.days / half_life_days))
    total = lines.drop_duplicates("order_id").groupby("user_id").weight.sum().rename("total")
    pairs = (lines.drop_duplicates(["order_id", "product_id"])
             .groupby(["user_id", "product_id"]).weight.sum().rename("score").reset_index()
             .join(total, on="user_id"))
    pairs["score"] = pairs.score / pairs.total
    return pairs.drop(columns="total")
