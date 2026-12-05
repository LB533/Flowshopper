"""The shared evaluation protocol (reco/eval/protocol.py), on examples small enough to count by hand."""

import math

import pandas as pd
import pytest

from reco.eval.protocol import bootstrap_gap, evaluate, make_split, ranking_metrics, summarize

# NDCG of the list A, X, B against {A, B}: hits at ranks 1 and 3, ideal hits at ranks 1 and 2.
NDCG_AXB = (1 + 1 / math.log2(4)) / (1 + 1 / math.log2(3))


def test_metrics_counted_by_hand():
    per_user = ranking_metrics({"V1": ["A", "X", "B", "Y", "Z"]}, {"V1": {"A", "B"}})
    row = per_user.loc["V1"]
    assert row["P@3"] == pytest.approx(2 / 3) and row["R@3"] == 1
    assert row["P@5"] == pytest.approx(2 / 5) and row["R@5"] == 1
    assert row["NDCG@3"] == pytest.approx(NDCG_AXB) and row["NDCG@5"] == pytest.approx(NDCG_AXB)


def test_a_perfect_list_scores_1_and_recall_counts_every_relevant_product():
    row = ranking_metrics({"V1": ["A", "B", "C"]}, {"V1": {"A", "B", "C", "D", "E", "F"}}).loc["V1"]
    assert row["P@3"] == 1 and row["NDCG@3"] == 1 and row["R@3"] == pytest.approx(3 / 6)


def test_an_empty_or_missing_list_scores_0_and_lowers_coverage():
    truth = {"V1": {"A"}, "V2": {"A"}, "V3": {"A"}}
    per_user = ranking_metrics({"V1": ["A"], "V2": []}, truth)
    assert per_user.loc[["V2", "V3"], ["P@3", "R@3", "NDCG@3"]].eq(0).all().all()
    summary = summarize(per_user)
    assert summary["coverage"] == pytest.approx(1 / 3)
    assert summary["P@3"] == pytest.approx(1 / 9)  # every villager counts
    assert summary["P@3_served"] == pytest.approx(1 / 3)  # the villagers served only


def test_the_gap_of_a_recommender_with_itself_is_0():
    per_user = ranking_metrics({"V1": ["A"], "V2": ["X"]}, {"V1": {"A"}, "V2": {"A"}})
    gap = bootstrap_gap(per_user, per_user, ["P@3"]).loc["P@3"]
    assert gap["gap"] == gap["low_95"] == gap["high_95"] == 0


def line(order: str, user: str, number: int, date: str, product: str) -> dict:
    return {"order_id": order, "user_id": user, "order_number": number,
            "order_date": pd.Timestamp(date), "product_id": product}


LINES = pd.DataFrame([
    line("O-1", "V1", 1, "2026-08-10", "A"), line("O-1", "V1", 1, "2026-08-10", "B"),
    line("O-2", "V1", 2, "2026-09-05", "A"), line("O-2", "V1", 2, "2026-09-05", "C"),  # V1's September target
    line("O-3", "V1", 3, "2026-09-20", "D"),  # after the target: never relevant
    line("O-4", "V1", 4, "2026-10-02", "B"),  # V1's October target
    line("O-5", "V2", 1, "2026-09-12", "A"),  # V2's first order: cold start in September
    line("O-6", "V2", 2, "2026-10-08", "C"),  # V2's October target
])
ORDERS = LINES.groupby("order_id", as_index=False).agg(
    user_id=("user_id", "first"), order_number=("order_number", "first"), order_date=("order_date", "first"))


def test_validation_split_first_september_order_and_history_before_september():
    split = make_split(LINES, ORDERS, catalog_size=10, name="valid")
    assert split.truth == {"V1": {"A", "C"}}  # V2 has no history: cold start, not evaluated
    assert split.history.order_date.max() < pd.Timestamp("2026-09-01")


def test_test_split_keeps_september_in_the_history():
    split = make_split(LINES, ORDERS, catalog_size=10, name="test")
    assert split.truth == {"V1": {"B"}, "V2": {"C"}}
    assert set(split.history.order_id) == {"O-1", "O-2", "O-3", "O-5"}


def test_evaluate_gives_the_catalog_coverage_and_the_popularity_of_what_is_shown():
    split = make_split(LINES, ORDERS, catalog_size=10, name="test")

    def always_a_then_b(history, users):
        assert history.order_date.max() < pd.Timestamp("2026-10-01")  # never the target orders
        return {user: ["A", "B"] for user in users}

    _, summary = evaluate(always_a_then_b, split)
    assert summary["catalog_coverage"] == pytest.approx(2 / 10)
    # In the history, A was bought by both villagers, B by V1 only: (1 + 1/2) / 2 per shown product.
    assert summary["popularity"] == pytest.approx(0.75)
