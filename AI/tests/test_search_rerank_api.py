"""POST /v1/recommendations/search-rerank on small fictitious files (notebooks/07_search_rerank.ipynb)."""

import json
import time

import joblib
import pandas as pd
import pytest
from fastapi.testclient import TestClient

from tests.conftest import KEY

URL = "/v1/recommendations/search-rerank"
# FS-0001 milk, FS-0005 unknown allergens, FS-0007 out of stock, the others safe.
PRODUCTS = pd.DataFrame({
    "product_id": [f"FS-000{i}" for i in range(1, 8)],
    "name": ["Whole milk", "Rye bread", "Tofu", "Coral Bay Baguette", "Mystery jam", "Apple juice", "Rare cheese"],
    "allergens": [frozenset({"milk"}), frozenset({"gluten"}), frozenset({"soy"}), frozenset({"gluten"}), None,
                  frozenset({"celery"}), frozenset({"milk"})],
    "labels": [frozenset()] * 7,
    "category": ["Food"] * 7,
    "categories": [frozenset({"food"})] * 7,
    "stock": [10, 10, 10, 10, 10, 10, 0],
})
RANKING = pd.DataFrame({"product_id": ["FS-0006", "FS-0005"], "purchases": [400, 300], "score": [1.0, 0.75]})
FACTS = {"streak": 4, "recent_count": 9, "recent_window": 10, "purchases": 12, "gap_days_mean": 11.0,
         "gap_days_std": 2.0, "last_purchase": pd.Timestamp("2026-10-20"), "in_last_order": True}
USUAL = pd.DataFrame([{"villager_id": "V-0001", "product_id": p, "score": s, **FACTS}
                      for p, s in [("FS-0004", 0.9), ("FS-0002", 0.5)]])
FOR_YOU = pd.DataFrame([{"villager_id": "V-0001", "product_id": "FS-0003", "score": 1.0, "because": "FS-0004",
                         "together": 12}])
# The site's search, in its order: a duplicate, an out-of-stock product and an unknown one included.
SEARCH = ["FS-0001", "FS-0002", "FS-0003", "FS-0005", "FS-0006", "FS-0004", "FS-0007", "FS-9999", "FS-0002"]


@pytest.fixture
def served(monkeypatch, tmp_path):
    for name, serving, meta in [
        ("popular", {"ranking": RANKING, "products": PRODUCTS}, {"model_version": "popular-test", "window_days": 30}),
        ("usual", {"candidates": USUAL, "products": PRODUCTS}, {"model_version": "usual-test"}),
        ("for_you", {"candidates": FOR_YOU, "products": PRODUCTS}, {"model_version": "for-you-test"}),
    ]:
        folder = tmp_path / "models" / name
        folder.mkdir(parents=True)
        joblib.dump(serving, folder / "serving.joblib")
        (folder / "meta.json").write_text(json.dumps(meta))
    monkeypatch.setenv("RECO_API_KEY", KEY)
    monkeypatch.setenv("MODELS_DIR", str(tmp_path / "models"))
    monkeypatch.setenv("STATE_DIR", str(tmp_path / "state"))
    from app.main import app

    with TestClient(app) as client:
        yield client


def ask(client: TestClient, auth: dict, villager: str | None = "V-0001", product_ids=SEARCH, allergens=(),
        **changes) -> dict:
    body = {"villagerId": villager, "sessionId": "s-1", "query": "bread", "productIds": list(product_ids),
            "preferences": {"diets": [], "allergens": list(allergens), "favoriteCategoryIds": []}, "limit": 50,
            **changes}
    response = client.post(URL, json=body, headers=auth)
    assert response.status_code == 200, response.json()
    return response.json()["data"]


def ids(data: dict) -> list[str]:
    return [item["productId"] for item in data["items"]]


def test_the_villager_products_first_then_for_you_then_best_sellers_then_the_site_order(served, auth):
    data = ask(served, auth)
    assert data["type"] == "SEARCH_RERANK" and data["emptyReason"] is None
    assert ids(data) == ["FS-0004", "FS-0002", "FS-0003", "FS-0006", "FS-0005", "FS-0001"]
    reasons = [item.get("reasonCode") for item in data["items"]]
    assert reasons == ["STREAK", "STREAK", "ALSO_BOUGHT", "BEST_SELLER", "BEST_SELLER", None]
    assert data["items"][0]["score"] == round(2.9 / 3, 3)
    assert data["items"][2]["reason"] == "Villagers who buy Coral Bay Baguette also buy this"
    assert data["items"][-1]["score"] is None  # not moved up: no score, no reason


def test_a_visitor_keeps_the_site_order_minus_what_the_rules_forbid(served, auth):
    data = ask(served, auth, villager=None)
    assert ids(data) == ["FS-0001", "FS-0002", "FS-0003", "FS-0005", "FS-0006", "FS-0004"]
    assert all(item["score"] is None and item["reasonCode"] is None for item in data["items"])
    assert ids(ask(served, auth, villager="V-9999")) == ids(data)  # unknown villager: the same


def test_declared_allergens_and_unknown_allergens_are_removed(served, auth):
    assert ids(ask(served, auth, allergens=["milk"])) == ["FS-0004", "FS-0002", "FS-0003", "FS-0006"]


def test_limit_exclusions_and_nothing_left(served, auth):
    assert ids(ask(served, auth, limit=2, excludeProductIds=["FS-0004"])) == ["FS-0002", "FS-0003"]
    data = ask(served, auth, product_ids=["FS-0007", "FS-9999"])
    assert data["items"] == [] and data["emptyReason"] == "no_eligible_product"


def test_100_products_in_under_100_ms(served, auth):
    search = [f"FS-{i:04d}" for i in range(1, 101)]
    ask(served, auth, product_ids=search)  # warm-up
    start = time.perf_counter()
    ask(served, auth, product_ids=search)
    assert time.perf_counter() - start < 0.1


def test_health_lists_search_rerank_with_popular(served):
    assert served.get("/health").json()["data"]["models"]["SEARCH_RERANK"] == "popular-test"
