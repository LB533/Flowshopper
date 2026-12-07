"""The rules of CONTRACT.md § 3 on every route, with the real files and real villagers (#47).

For a sample of villagers with their declared preferences (`flowshopper_users.csv`), every list
route is called and every item is checked against the catalog: no declared allergen, no unknown
allergen field when allergens are declared, the declared diets (where the route follows them), in
stock, never excluded, never twice, at most `limit`, a reason without health, diet or allergy words.
Then the empty answers, the errors and the response times (p95).

Needs the CSV files and every trained file (`python -m reco.train`): skipped otherwise, as in the CI.
The files are read from MODELS_DIR, or `AI/models/`.
"""

import os
import re
import time
from pathlib import Path

import numpy as np
import pandas as pd
import pytest
from fastapi.testclient import TestClient

from reco.cold_start.features import category_ids
from reco.filters import fits_diets, is_safe, product_allergens, tokens_of
from tests.conftest import KEY

AI_DIR = Path(__file__).resolve().parents[1]
DATA_DIR = Path(os.environ.get("DATA_DIR", AI_DIR.parent / "Data"))
MODELS_DIR = Path(os.environ.get("MODELS_DIR", AI_DIR / "models"))
FEATURES = ["buy_again", "similar", "popular", "usual", "for_you"]
READY = (DATA_DIR / "flowshopper_users.csv").exists() and all(
    (MODELS_DIR / f / "serving.joblib").exists() for f in FEATURES)
pytestmark = pytest.mark.skipif(not READY, reason="needs the CSV files and every trained file (python -m reco.train)")

# Words a reason must never contain (CONTRACT.md § 3). "ill" as a whole word: "Villagers" is fine.
FORBIDDEN = re.compile(r"health|allerg|diet|gluten|lactose|vegan|vegetarian|sick|\bill\b|medic|weight|pregnan|diabet",
                       re.IGNORECASE)
ITEM_FIELDS = {"productId", "score", "reasonCode", "reasonParams", "reason"}
# The routes that follow the declared diets. Buy it again, Usual and the search show what the
# villager chose themselves: allergens only (CONTRACT.md § 3, DECISIONS.md).
DIET_ROUTES = {"popular", "cold-start", "for-you", "similar", "replace"}
LIST_ROUTES = ["popular", "cold-start", "buy-again", "usual", "for-you", "similar", "replace", "search-rerank"]
SAMPLE = 60
LIMIT = 10
AUTH = {"Authorization": f"Bearer {KEY}"}


@pytest.fixture(scope="module")
def catalog() -> pd.DataFrame:
    c = pd.read_csv(DATA_DIR / "flowshopper_catalog.csv", dtype=str, keep_default_na=False).set_index("id")
    c["allergen_set"] = [product_allergens(cell) for cell in c.allergens]
    c["label_set"] = [tokens_of(cell) for cell in c.labels]
    return c


@pytest.fixture(scope="module")
def villagers(catalog) -> list[dict]:
    # Half who declared allergens or diets (the cases the rules are about), half who did not.
    users = pd.read_csv(DATA_DIR / "flowshopper_users.csv", dtype=str, keep_default_na=False)
    declared = users[(users.declared_allergens != "") | (users.declared_diets != "")]
    sample = pd.concat([declared.head(SAMPLE // 2), users[~users.user_id.isin(declared.user_id)].head(SAMPLE // 2)])
    subcategory_id = {s: max(category_ids(c, s), key=len) for c, s in zip(catalog.category, catalog.subcategory)}
    return [{"id": row.user_id, "allergens": sorted(tokens_of(row.declared_allergens)),
             "diets": sorted(tokens_of(row.declared_diets)),
             "favorites": sorted(subcategory_id[s] for s in tokens_of(row.favorite_categories))}
            for row in sample.itertuples()]


@pytest.fixture(scope="module")
def client(tmp_path_factory):
    patch = pytest.MonkeyPatch()
    patch.setenv("RECO_API_KEY", KEY)
    patch.setenv("MODELS_DIR", str(MODELS_DIR))
    patch.setenv("STATE_DIR", str(tmp_path_factory.mktemp("state")))
    from app.main import app

    with TestClient(app) as test_client:
        yield test_client
    patch.undo()


def request(route: str, villager: dict, catalog: pd.DataFrame, **changes) -> dict:
    body = {"villagerId": villager["id"], "sessionId": "s-1", "limit": LIMIT,
            "preferences": {"diets": villager["diets"], "allergens": villager["allergens"],
                            "favoriteCategoryIds": villager["favorites"]}}
    n = int(villager["id"][2:])
    if route in ("similar", "replace"):
        body["productId"] = catalog.index[n % len(catalog)]  # one product per villager
    if route == "search-rerank":
        shelf = catalog.subcategory.iloc[n % len(catalog)]  # a search: one shelf, in the site's order
        body |= {"query": shelf, "productIds": catalog.index[catalog.subcategory == shelf].tolist()[:100]}
    return body | changes


def call(client, route: str, body: dict) -> tuple[dict, float]:
    start = time.perf_counter()
    response = client.post(f"/v1/recommendations/{route}", json=body, headers=AUTH)
    elapsed = time.perf_counter() - start
    assert response.status_code == 200, (route, response.json())
    return response.json()["data"], elapsed


@pytest.mark.parametrize("route", LIST_ROUTES)
def test_every_item_follows_the_rules(client, catalog, villagers, route):
    excluded = catalog.index[:3].tolist()
    served = 0
    for villager in villagers:
        data, _ = call(client, route, request(route, villager, catalog, excludeProductIds=excluded))
        ids = [item["productId"] for item in data["items"]]
        assert len(ids) <= LIMIT and len(ids) == len(set(ids)), (route, villager["id"])
        assert (data["emptyReason"] is None) == bool(ids), (route, villager["id"])
        served += bool(ids)
        for item in data["items"]:
            p = catalog.loc[item["productId"]]
            where = (route, villager["id"], item["productId"])
            assert set(item) <= ITEM_FIELDS, where
            assert item["productId"] not in excluded and int(p.stock) > 0, where
            assert is_safe(p.allergen_set, villager["allergens"]), where  # unknown = never safe
            if route in DIET_ROUTES:
                assert fits_diets(p.label_set, p.category, villager["diets"]), where
            if item.get("reason") is not None:
                assert not FORBIDDEN.search(item["reason"]), where
                assert all(isinstance(v, int) for v in item["reasonParams"].values()), where
    assert served > len(villagers) // 2, f"{route}: most villagers should get a list"


def test_a_new_villager_gets_a_list_from_cold_start_and_an_empty_reason_elsewhere(client, catalog):
    newcomer = {"id": "V-9999", "allergens": ["milk"], "diets": ["vegan"], "favorites": ["food-bakery"]}
    data, _ = call(client, "cold-start", request("cold-start", newcomer, catalog))
    assert data["items"] and data["emptyReason"] is None
    for route in ("buy-again", "usual", "for-you"):
        data, _ = call(client, route, request(route, newcomer, catalog))
        assert data["items"] == [] and data["emptyReason"] == "insufficient_history"


@pytest.mark.parametrize("route", ["buy-again", "usual", "for-you"])
def test_a_personal_route_without_consent_is_400(client, catalog, villagers, route):
    response = client.post(f"/v1/recommendations/{route}", headers=AUTH,
                           json=request(route, villagers[0], catalog, villagerId=None))
    assert response.status_code == 400 and response.json()["errors"][0]["field"] == "villagerId"


def test_no_file_holds_a_health_characteristic():
    # The trained files hold purchases, catalog facts and scores: no column may describe a person's
    # health, inferred or declared.
    import joblib

    health = re.compile(r"health|condition|pregnan|diabet|disease|illness|bmi|weight", re.IGNORECASE)
    for feature in FEATURES:
        serving = joblib.load(MODELS_DIR / feature / "serving.joblib")
        for name, value in serving.items():
            columns = value.columns if isinstance(value, pd.DataFrame) else []
            assert not [c for c in columns if health.search(c)], (feature, name)


def test_p95_of_every_route_is_under_100_ms(client, catalog, villagers):
    timings = {}
    for route in LIST_ROUTES:
        call(client, route, request(route, villagers[0], catalog))  # warm-up
        timings[route] = [call(client, route, request(route, v, catalog))[1] for v in villagers]
    p95 = {route: float(np.quantile(t, 0.95)) * 1000 for route, t in timings.items()}
    print("\n" + "\n".join(f"{route:>14}: p95 {ms:.1f} ms" for route, ms in p95.items()))
    assert max(p95.values()) < 100, p95
