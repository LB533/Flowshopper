"""Picked for you (reco/for_you), on a matrix small enough to count by hand."""

import pandas as pd

from reco.for_you.features import candidates
from reco.for_you.reasons import explain


def lines_of(baskets: dict[str, list[str]]) -> pd.DataFrame:
    # One order per villager, with these products.
    return pd.DataFrame([{"order_id": f"O-{v}", "user_id": v, "product_id": p}
                         for v, products in baskets.items() for p in products])


def test_candidates_come_from_villagers_who_buy_the_same_products():
    # V2 buys A, B and C: C is close to A and B, so V1 (A, B) gets C; D is bought only with C, so V1
    # never gets it. V3 (C, D) gets A and B, tied, by product id.
    found = candidates(lines_of({"V1": ["A", "B"], "V2": ["A", "B", "C"], "V3": ["C", "D"]}), list("ABCD"))
    v1 = found[found.villager_id == "V1"]
    assert v1.product_id.tolist() == ["C"]
    assert v1.iloc[0].score == 1 and v1.iloc[0].because == "A" and v1.iloc[0].together == 1
    v3 = found[found.villager_id == "V3"]
    assert v3.product_id.tolist() == ["A", "B"] and v3.score.tolist() == [1, 1]
    assert set(v3.because) == {"C"}  # D is bought with C only: never the source for A or B


def test_never_a_product_already_bought():
    found = candidates(lines_of({"V1": ["A", "B"], "V2": ["A", "B", "C"], "V3": ["C", "D"]}), list("ABCD"))
    v2 = found[found.villager_id == "V2"]
    assert set(v2.product_id) == {"D"}


def test_the_reason_quotes_the_product_unless_its_name_names_a_diet():
    assert explain("Coral Bay Baguette", 42) == {
        "reasonCode": "ALSO_BOUGHT", "reasonParams": {"villagers": 42},
        "reason": "Villagers who buy Coral Bay Baguette also buy this"}
    assert explain("Lactose-free milk 1 L", 42)["reason"] == "Often bought with what you usually buy"
