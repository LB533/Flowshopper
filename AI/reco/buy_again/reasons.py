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
    # "tous les 5 jours", "toutes les semaines", "toutes les 3 semaines".
    if mean_days < 10:
        return f"tous les {round(mean_days)} jours"
    weeks = round(mean_days / 7)
    return "toutes les semaines" if weeks == 1 else f"toutes les {weeks} semaines"


def _ago(days: int) -> str:
    return "aujourd'hui" if days == 0 else "hier" if days == 1 else f"il y a {days} jours"


def explain(facts: Mapping, today: pd.Timestamp) -> dict:
    # The first true rule wins. The text is French (shown to the villagers); the code and its
    # numbers let the site write its own text. "Il y a N jours" counts from `today`, the request day.
    if facts["streak"] >= 3:
        n = int(facts["streak"])
        return {"reasonCode": "STREAK", "reasonParams": {"orders": n},
                "reason": f"Vous l'avez acheté lors de vos {n} dernières commandes"}
    window, recent = int(facts["recent_window"]), int(facts["recent_count"])
    if window >= 3 and recent >= window / 2:
        return {"reasonCode": "FREQUENT", "reasonParams": {"count": recent, "orders": window},
                "reason": f"Dans {recent} de vos {window} dernières commandes"}
    mean, std = facts["gap_days_mean"], facts["gap_days_std"]
    if facts["purchases"] >= 3 and std <= 0.5 * mean:
        days_ago = max(0, int((today - facts["last_purchase"]).days))
        return {"reasonCode": "REGULAR", "reasonParams": {"everyDays": round(mean), "daysAgo": days_ago},
                "reason": f"Vous en achetez environ {_rhythm(mean)}, la dernière fois {_ago(days_ago)}"}
    if facts["in_last_order"]:
        return {"reasonCode": "LAST_ORDER", "reasonParams": {}, "reason": "Dans votre dernière commande"}
    n = int(facts["purchases"])
    return {"reasonCode": "BOUGHT_BEFORE", "reasonParams": {"count": n},
            "reason": f"Vous l'avez déjà acheté {n} fois" if n > 1 else "Vous l'avez déjà acheté"}
