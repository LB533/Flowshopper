"""Popular and Usual (reco/popular, reco/usual), on examples small enough to count by hand."""

import pandas as pd
import pytest

from reco.popular.features import recent_purchases
from reco.popular.reasons import explain
from reco.usual.features import usual_scores


def line(order: str, user: str, date: str, product: str) -> dict:
    return {"order_id": order, "user_id": user, "order_date": pd.Timestamp(date), "product_id": product}


def test_popular_counts_the_last_30_days_only_and_breaks_ties_by_product_id():
    lines = pd.DataFrame([
        line("O-1", "V1", "2026-09-01", "A"), line("O-1", "V1", "2026-09-01", "A2"),  # 60 days before: left out
        line("O-2", "V1", "2026-10-02", "C"), line("O-2", "V1", "2026-10-02", "B"),  # day 1 of the window
        line("O-3", "V2", "2026-10-31", "C"), line("O-3", "V2", "2026-10-31", "A"),
    ])
    ranking = recent_purchases(lines)
    assert ranking.product_id.tolist() == ["C", "A", "B"]  # C twice, then A and B once: A before B
    assert ranking.purchases.tolist() == [2, 1, 1]


def test_usual_gives_1_to_a_product_of_every_order_and_fades_an_old_habit():
    # Two orders 30 days apart: the old one weighs half as much as the recent one.
    lines = pd.DataFrame([
        line("O-1", "V1", "2026-10-01", "A"), line("O-1", "V1", "2026-10-01", "OLD"),
        line("O-2", "V1", "2026-10-31", "A"), line("O-2", "V1", "2026-10-31", "NEW"),
    ])
    scores = usual_scores(lines).set_index("product_id").score
    assert scores["A"] == pytest.approx(1)
    assert scores["OLD"] == pytest.approx(0.5 / (0.5 + 1))
    assert scores["NEW"] == pytest.approx(1 / (0.5 + 1))


def test_usual_scores_each_villager_on_their_own_orders():
    lines = pd.DataFrame([
        line("O-1", "V1", "2026-10-31", "A"),
        line("O-2", "V2", "2026-10-31", "B"), line("O-3", "V2", "2026-10-31", "C"),
    ])
    scores = usual_scores(lines).set_index(["user_id", "product_id"]).score
    assert scores[("V1", "A")] == 1
    assert scores[("V2", "B")] == scores[("V2", "C")] == pytest.approx(0.5)
    assert ("V1", "B") not in scores.index  # never a product the villager did not buy


def test_the_best_seller_reason_gives_its_numbers():
    assert explain(440, 30) == {"reasonCode": "BEST_SELLER", "reasonParams": {"count": 440, "days": 30},
                                "reason": "Bought 440 times on the island in the last 30 days"}
