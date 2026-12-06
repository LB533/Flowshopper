"""Cold start (reco/cold_start, hide_history of reco/eval/protocol.py), counted by hand."""

import pandas as pd

from reco.cold_start.features import category_ids, slugify
from reco.cold_start.reasons import explain
from reco.eval.protocol import Split, hide_history


def test_category_ids_follow_the_seed_of_the_site():
    assert slugify("Dairy & Eggs") == "dairy-eggs"
    assert category_ids("Food", "Dairy & Eggs") == {"food", "food-dairy-eggs"}
    assert category_ids("Baby", "Baby") == {"baby"}  # the product belongs to the category itself


def test_hide_history_keeps_the_n_most_recent_orders_of_the_evaluated_villagers_only():
    history = pd.DataFrame({"user_id": ["V1", "V1", "V1", "V2", "V2"], "order_number": [1, 2, 3, 1, 2],
                            "order_id": ["O-1", "O-2", "O-3", "O-4", "O-5"], "product_id": list("ABCDE")})
    split = Split("valid", history, {"V1": {"A"}}, catalog_size=5)  # V2 is not evaluated
    assert set(hide_history(split, 0).order_id) == {"O-4", "O-5"}
    assert set(hide_history(split, 2).order_id) == {"O-2", "O-3", "O-4", "O-5"}
    assert set(hide_history(split, 9).order_id) == set(history.order_id)


def test_the_favorite_reason_gives_its_numbers():
    assert explain(120, 30) == {"reasonCode": "FAVORITE_CATEGORY", "reasonParams": {"count": 120, "days": 30},
                                "reason": "Popular in a category you like: bought 120 times in the last 30 days"}
