"""The reasons of Similar products: English, from catalog facts only (reco/similar/reasons.py)."""

import math

import pytest

from reco.similar.reasons import NUTRIENTS, explain

BASE = {"unit_price": 100.0, "unit_price_basis": "per kg", "nutriscore": 2.0, **dict.fromkeys(NUTRIENTS, 0.0)}


@pytest.mark.parametrize("changes, text, params", [
    ({"unit_price": 57.0}, "Same shelf, 43% cheaper, Nutri-Score B, like this product",
     {"priceChange": -43, "nutriScore": 2, "productNutriScore": 2}),
    ({"unit_price": 112.0}, "Same shelf, 12% more expensive, Nutri-Score B, like this product",
     {"priceChange": 12, "nutriScore": 2, "productNutriScore": 2}),
    # Under a 5 % gap, the price is the same.
    ({"unit_price": 98.0, "nutriscore": 1.0}, "Same shelf, same price, Nutri-Score A instead of B",
     {"priceChange": -2, "nutriScore": 1, "productNutriScore": 2}),
    # Never per kg with per piece; no Nutri-Score for one of them.
    ({"unit_price_basis": "per piece", "nutriscore": math.nan}, "Same shelf", {}),
    # The nutrient that changes the most, from half a standard deviation on.
    ({"z_salt_g": -1.2, "z_sugars_g": 0.6}, "Same shelf, same price, Nutri-Score B, like this product, less salt",
     {"priceChange": 0, "nutriScore": 2, "productNutriScore": 2}),
    ({"z_energy_kcal": -0.8}, "Same shelf, same price, Nutri-Score B, like this product, fewer calories",
     {"priceChange": 0, "nutriScore": 2, "productNutriScore": 2}),
    ({"z_protein_g": 0.4}, "Same shelf, same price, Nutri-Score B, like this product",
     {"priceChange": 0, "nutriScore": 2, "productNutriScore": 2}),
])
def test_reason_texts_and_params(changes, text, params):
    assert explain(BASE, {**BASE, **changes}) == {"reasonCode": "SAME_KIND", "reasonParams": params, "reason": text}


def test_unknown_nutrition_is_left_out():
    # Household products have no nutrition: nothing is said about it.
    other = {**BASE, **dict.fromkeys(NUTRIENTS, math.nan), "nutriscore": math.nan}
    assert explain(BASE, other)["reason"] == "Same shelf, same price"
