"""Buy it again: the short reason shown with each suggestion.

Built only from the villager's own purchases of the product before the target order: never from a
label, an allergen, a nutrition value or anything inferred (docs/BUY_AGAIN.md § Reasons).
"""

from collections.abc import Mapping

import numpy as np
import pandas as pd


def purchase_facts(lines: pd.DataFrame, candidates: pd.DataFrame) -> pd.DataFrame:
    # One row per candidate: the facts the reasons need, computed once at training time.
    buys = lines.sort_values(["user_id", "product_id", "order_number"], ignore_index=True)
    groups = buys.groupby(["user_id", "product_id"]).indices
    numbers, dates = buys.order_number.to_numpy(), buys.order_date.to_numpy()
    rows = []
    for user, product, target in zip(candidates.user_id, candidates.product_id, candidates.target_order):
        idx = groups[(user, product)]
        keep = numbers[idx] < target  # the history only
        nums, days = numbers[idx][keep], dates[idx][keep]
        h = target - 1
        bought = set(nums.tolist())
        streak = 0
        while streak < 10 and (h - streak) in bought:  # consecutive orders up to the last one
            streak += 1
        window = min(10, h)
        gaps = np.diff(days).astype("timedelta64[D]").astype(float)
        rows.append({
            "streak": streak,
            "recent_count": int((nums > h - window).sum()), "recent_window": window,
            "purchases": len(nums),
            "gap_days_mean": gaps.mean() if len(gaps) else np.nan,
            "gap_days_std": gaps.std() if len(gaps) else np.nan,  # population std, as in the notebook
            "last_purchase": pd.Timestamp(days[-1]),
            "in_last_order": h in bought,
        })
    return pd.DataFrame(rows, index=candidates.index)


def _rhythm(mean_days: float) -> str:
    # "every 5 days", "every week", "every 3 weeks".
    if mean_days < 10:
        return f"every {round(mean_days)} days"
    weeks = round(mean_days / 7)
    return "every week" if weeks == 1 else f"every {weeks} weeks"


def _ago(days: int) -> str:
    return "today" if days == 0 else "yesterday" if days == 1 else f"{days} days ago"


def explain(facts: Mapping, today: pd.Timestamp) -> dict:
    # The first true rule wins. The text is in English, the store's language (CONTRACT.md § 3); the
    # code and its numbers let the site write its own text. "N days ago" counts from `today`, the
    # request day.
    if facts["streak"] >= 3:
        n = int(facts["streak"])
        return {"reasonCode": "STREAK", "reasonParams": {"orders": n},
                "reason": f"You bought it in your last {n} orders"}
    window, recent = int(facts["recent_window"]), int(facts["recent_count"])
    if window >= 3 and recent >= window / 2:
        return {"reasonCode": "FREQUENT", "reasonParams": {"count": recent, "orders": window},
                "reason": f"In {recent} of your last {window} orders"}
    mean, std = facts["gap_days_mean"], facts["gap_days_std"]
    if facts["purchases"] >= 3 and std <= 0.5 * mean:
        days_ago = max(0, int((today - facts["last_purchase"]).days))
        return {"reasonCode": "REGULAR", "reasonParams": {"everyDays": round(mean), "daysAgo": days_ago},
                "reason": f"You buy it about {_rhythm(mean)}, last time {_ago(days_ago)}"}
    if facts["in_last_order"]:
        return {"reasonCode": "LAST_ORDER", "reasonParams": {}, "reason": "In your last order"}
    n = int(facts["purchases"])
    return {"reasonCode": "BOUGHT_BEFORE", "reasonParams": {"count": n},
            "reason": f"You have bought it {n} times" if n > 1 else "You have bought it before"}
