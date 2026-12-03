"""The reasons of Buy it again: English texts of CONTRACT.md § 3, from the villager's own purchases."""

import pandas as pd
import pytest

from reco.buy_again.reasons import explain

TODAY = pd.Timestamp("2026-11-15")
BASE = {"streak": 0, "recent_count": 1, "recent_window": 10, "purchases": 1, "gap_days_mean": float("nan"),
        "gap_days_std": float("nan"), "last_purchase": pd.Timestamp("2026-10-31"), "in_last_order": False}


@pytest.mark.parametrize("facts, code, text", [
    ({"streak": 3}, "STREAK", "You bought it in your last 3 orders"),
    ({"recent_count": 8}, "FREQUENT", "In 8 of your last 10 orders"),
    ({"purchases": 4, "gap_days_mean": 14.0, "gap_days_std": 2.0}, "REGULAR",
     "You buy it about every 2 weeks, last time 15 days ago"),
    # Under 10 days the rhythm is in days, from 10 days on in weeks.
    ({"purchases": 4, "gap_days_mean": 7.0, "gap_days_std": 1.0}, "REGULAR",
     "You buy it about every 7 days, last time 15 days ago"),
    ({"purchases": 4, "gap_days_mean": 10.0, "gap_days_std": 1.0}, "REGULAR",
     "You buy it about every week, last time 15 days ago"),
    ({"purchases": 4, "gap_days_mean": 5.0, "gap_days_std": 1.0, "last_purchase": TODAY}, "REGULAR",
     "You buy it about every 5 days, last time today"),
    ({"purchases": 4, "gap_days_mean": 5.0, "gap_days_std": 1.0, "last_purchase": pd.Timestamp("2026-11-14")},
     "REGULAR", "You buy it about every 5 days, last time yesterday"),
    ({"in_last_order": True}, "LAST_ORDER", "In your last order"),
    ({"purchases": 4, "gap_days_mean": 30.0, "gap_days_std": 40.0}, "BOUGHT_BEFORE", "You have bought it 4 times"),
    ({}, "BOUGHT_BEFORE", "You have bought it before"),
])
def test_reason_texts(facts, code, text):
    reason = explain({**BASE, **facts}, TODAY)
    assert reason["reasonCode"] == code and reason["reason"] == text


def test_the_first_true_rule_wins():
    # A streak is also frequent and in the last order: the streak is the reason given.
    reason = explain({**BASE, "streak": 5, "recent_count": 9, "in_last_order": True}, TODAY)
    assert reason == {"reasonCode": "STREAK", "reasonParams": {"orders": 5},
                      "reason": "You bought it in your last 5 orders"}
