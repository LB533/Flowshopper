"""POST /v1/recommendations/{similar, replace} on a small fictitious model (notebooks/03_similar_products).

The model files are written by hand, as reco.similar.train writes them, so that the tests need
neither the CSV files nor scikit-learn (the CI installs neither).
"""

import json
import re
import time
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
import pytest
from fastapi.testclient import TestClient

from tests.conftest import KEY

REAL_MODELS = Path(__file__).resolve().parents[1] / "models"
# Words a reason must never contain: health, diets, allergies (CONTRACT.md § 3, Rules for the AI).
FORBIDDEN = re.compile(r"health|allerg|diet|gluten|lactose|vegan|vegetarian|sick|ill|medic|weight", re.IGNORECASE)
NUTRITION = ["z_energy_kcal", "z_fat_g", "z_saturated_fat_g", "z_sugars_g", "z_salt_g", "z_protein_g", "z_fiber_g"]


def product(pid, base_name, subcategory, *, category="Food", labels=(), allergens=None, stock=10, price=100.0,
            nutriscore=2.0, salt=0.0):
    # One row of the product table (reco.similar.features.product_table). allergens None = unknown.
    edible = category != "Household"
    return {"product_id": pid, "base_name": base_name, "category": category, "subcategory": subcategory,
            "labels": frozenset(labels), "allergens": None if allergens is None else frozenset(allergens),
            "stock": stock, "unit_price": price, "unit_price_basis": "per L",
            "nutriscore": nutriscore if edible else np.nan, "edible": edible,
            **{c: (salt if c == "z_salt_g" else 0.0) if edible else np.nan for c in NUTRITION}}


PRODUCTS = pd.DataFrame([
    product("FS-0001", "Alpha Whole milk", "Dairy", labels={"vegetarian"}, allergens={"milk"}, stock=0),
    product("FS-0002", "Alpha Whole milk", "Dairy", labels={"vegetarian"}, allergens={"milk"}),  # 0001, 2 L
    product("FS-0003", "Beta Whole milk", "Dairy", labels={"vegetarian"}, allergens={"milk"}, price=57.0),
    product("FS-0004", "Beta Oat drink", "Dairy", labels={"vegan"}, allergens={"gluten"}, salt=1.0),
    product("FS-0005", "Gamma Soy drink", "Dairy", labels={"vegan"}),  # unknown allergens
    product("FS-0006", "Gamma Semi-skimmed milk", "Dairy", allergens={"milk"}, stock=0),  # out of stock
    product("FS-0007", "Delta Skimmed milk", "Dairy", allergens={"milk"}),  # no label
    product("FS-0008", "Delta Skimmed milk", "Dairy", allergens={"milk"}),  # another format of 0007
    product("FS-0009", "Alpha Baguette", "Bakery", labels={"vegan"}, allergens={"gluten"}),
    product("FS-0010", "Alpha Washing-up liquid", "Cleaning", category="Household"),
    product("FS-0011", "Beta Washing-up liquid", "Cleaning", category="Household"),
])
N = len(PRODUCTS)
# Text and numeric similarities: what the training precomputes. Close to FS-0001, best first:
# 0003, then 0007, then 0004 and 0005 (tied), 0008 lower than its other format 0007.
TEXT = np.full((N, N), 0.1, dtype=np.float32)
np.fill_diagonal(TEXT, 1.0)
for j, value in {2: 0.9, 6: 0.7, 7: 0.6, 3: 0.5, 4: 0.5, 8: 0.9}.items():
    TEXT[0, j] = TEXT[j, 0] = value
NUMERIC = np.full((N, N), 0.5, dtype=np.float32)


@pytest.fixture
def served(monkeypatch, tmp_path):
    # The API started on the fictitious model files, written as reco.similar.train writes them.
    folder = tmp_path / "models" / "similar"
    folder.mkdir(parents=True)
    joblib.dump({"products": PRODUCTS, "text": TEXT, "numeric": NUMERIC}, folder / "serving.joblib")
    (folder / "meta.json").write_text(json.dumps({"model_version": "similar-test", "weights": {
        "text": 0.4, "subcategory": 0.3, "numeric": 0.2, "labels": 0.1}}))
    monkeypatch.setenv("RECO_API_KEY", KEY)
    monkeypatch.setenv("MODELS_DIR", str(tmp_path / "models"))
    monkeypatch.setenv("STATE_DIR", str(tmp_path / "state"))
    from app.main import app

    with TestClient(app) as client:
        yield client


def ask(client: TestClient, auth: dict, product_id: str = "FS-0001", kind: str = "replace", **changes) -> dict:
    preferences = {"diets": changes.pop("diets", []), "allergens": changes.pop("allergens", []),
                   "favoriteCategoryIds": []}
    body = {"villagerId": None, "sessionId": "s-1", "preferences": preferences, "productId": product_id,
            **changes}
    response = client.post(f"/v1/recommendations/{kind}", json=body, headers=auth)
    assert response.status_code == 200, response.json()
    return response.json()["data"]


def ids(data: dict) -> list[str]:
    return [item["productId"] for item in data["items"]]


@pytest.mark.parametrize("kind", ["similar", "replace"])
def test_no_model_is_503(client, auth, body, kind):
    response = client.post(f"/v1/recommendations/{kind}", json={**body, "productId": "FS-0001"}, headers=auth)
    assert response.status_code == 503


@pytest.mark.parametrize("kind, expected", [("similar", "SIMILAR"), ("replace", "REPLACE")])
def test_both_routes_give_their_type_and_the_model_version(served, auth, kind, expected):
    data = ask(served, auth, kind=kind)
    assert data["type"] == expected and data["modelVersion"] == "similar-test"
    assert data["emptyReason"] is None


def test_best_first_ties_by_id_one_format_each_and_only_in_stock(served, auth):
    # FS-0001 is out of stock, as a product to replace may be. Never itself, nor its other format
    # 0002; 0006 is out of stock; 0008 is the other format of 0007; the baguette is another shelf.
    assert ids(ask(served, auth)) == ["FS-0003", "FS-0007", "FS-0004", "FS-0005"]


def test_limit_is_respected(served, auth):
    assert ids(ask(served, auth, limit=2)) == ["FS-0003", "FS-0007"]


def test_site_exclusions_are_never_returned(served, auth):
    assert "FS-0003" not in ids(ask(served, auth, excludeProductIds=["FS-0003"]))


def test_declared_allergen_removes_it_and_every_unknown_field(served, auth):
    # Milk is in 0003 and 0007, and 0005 says nothing: only the oat drink is known to be safe.
    assert ids(ask(served, auth, allergens=["milk"])) == ["FS-0004"]


def test_a_diet_needs_its_label_and_vegan_is_also_vegetarian(served, auth):
    assert ids(ask(served, auth, diets=["vegan"])) == ["FS-0004", "FS-0005"]
    assert ids(ask(served, auth, diets=["vegetarian"])) == ["FS-0003", "FS-0004", "FS-0005"]  # 0007: no label


def test_diets_leave_household_products_alone(served, auth):
    assert ids(ask(served, auth, "FS-0010", diets=["vegan"])) == ["FS-0011"]


@pytest.mark.parametrize("product_id, allergens", [
    ("FS-0010", ["milk"]),  # household allergens are unknown: never safe with an allergy
    ("FS-0009", []),  # alone on its shelf
    ("FS-9999", []),  # a product the catalog does not know
])
def test_empty_lists_carry_their_reason(served, auth, product_id, allergens):
    data = ask(served, auth, product_id, allergens=allergens)
    assert data["items"] == [] and data["emptyReason"] == "no_eligible_product"


def test_every_item_has_a_score_and_a_reason_without_health_words(served, auth):
    for item in ask(served, auth)["items"]:
        assert 0 <= item["score"] <= 1 and item["reasonCode"] == "SAME_KIND"
        assert all(isinstance(value, int) for value in item["reasonParams"].values())
        assert not FORBIDDEN.search(item["reason"])


def test_unknown_allergen_token_is_400(served, auth, body):
    body = {**body, "productId": "FS-0001", "preferences": {**body["preferences"], "allergens": ["peanut"]}}
    assert served.post("/v1/recommendations/replace", json=body, headers=auth).status_code == 400


def test_health_lists_the_similar_and_replace_types(served):
    # Only Similar products is loaded: ready, with its version for both types.
    data = served.get("/health").json()["data"]
    assert data == {"contractVersion": "1.0.0", "modelVersion": "similar-test", "modelReady": True,
                    "models": {"SIMILAR": "similar-test", "REPLACE": "similar-test"}}


def test_erasure_works_with_the_model_loaded(served, auth):
    # The model holds no villager data, but the erasure route asks every loaded model to forget.
    assert served.delete("/v1/villagers/V-0001", headers=auth).status_code == 200


@pytest.mark.skipif(not (REAL_MODELS / "similar" / "serving.joblib").exists(),
                    reason="the real model is built by reco.similar.train")
def test_latency_with_the_real_model(monkeypatch, tmp_path, auth, body):
    monkeypatch.setenv("RECO_API_KEY", KEY)
    monkeypatch.setenv("MODELS_DIR", str(REAL_MODELS))
    monkeypatch.setenv("STATE_DIR", str(tmp_path / "state"))
    from app.main import app

    with TestClient(app) as client:
        start = time.perf_counter()
        for i in range(1, 101):
            response = client.post("/v1/recommendations/replace", headers=auth,
                                   json={**body, "productId": f"FS-{i:04d}"})
            assert response.status_code == 200
        assert (time.perf_counter() - start) / 100 < 0.2  # far below the site's 1 s timeout
