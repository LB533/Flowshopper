"""Popular: the measure chosen in notebooks/04_popular_usual.ipynb, shared by training and evaluation.

Purchases (one order line = one purchase) over the last 30 days of the history, the same list for
everyone. Counting villagers instead was worse (P@3 −1.6 points on validation).
"""

import pandas as pd

WINDOW_DAYS = 30


def recent_purchases(lines: pd.DataFrame, days: int = WINDOW_DAYS) -> pd.DataFrame:
    # One row per product bought in the last `days` days of `lines`, most purchases first, ties
    # broken by product id so that the list is always the same.
    recent = lines[lines.order_date > lines.order_date.max() - pd.Timedelta(days=days)]
    counts = recent.groupby("product_id").size().rename("purchases").reset_index()
    return counts.sort_values(["purchases", "product_id"], ascending=[False, True], ignore_index=True)
