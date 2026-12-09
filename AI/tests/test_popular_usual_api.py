"""POST /v1/recommendations/popular and /usual on small fictitious files (notebooks/04_popular_usual.ipynb)."""

import json
import re

import joblib
import pandas as pd
import pytest
from fastapi.testclient import TestClient

from tests.conftest import KEY

# Words a reason must never contain: health, diets, allergies (CONTRACT.md § 3, Rules for the AI).
FORBIDDEN = re.compile(r"health|allerg|diet|gluten|lactose|vegan|vegetarian|sick|ill|medic|weight", re.IGNORECASE)

# FS-0001 milk, FS-0002 unknown allergens, FS-0003 out of stock, FS-0004 meat (Food, no vegan label),
# FS-0005 vegan food, FS-0006 soap (no diet applies).
PRODUCTS = pd.DataFrame({
    "product_id": [f"FS-000{i}" for i in range(1, 7)],
    "allergens": [frozenset({"milk"}), None, frozenset({"eggs"}), frozenset({"celery"}), frozenset({"soy"}),
                  frozenset({"nuts"})],
    "labels": [frozenset(), frozenset(), frozenset(), frozenset(), frozenset({"vegan"}), frozenset()],
    "category": ["Food", "Food", "Food", "Food", "Food", "Household"],
    "stock": [10, 10, 0, 10, 10, 10],
})
# Popular: best first, as reco/popular/train.py writes it.
RANKING = pd.DataFrame({"product_id": ["FS-0003", "FS-0001", "FS-0002", "FS-0004", "FS-0005", "FS-0006"],
                        "purchases": [500, 400, 300, 200, 100, 50]})
RANKING["score"] = RANKING.purchases / 500
FACTS = {"streak": 4, "recent_count": 9, "recent_window": 10, "purchases": 12, "gap_days_mean": 11.0,
         "gap_days_std": 2.0, "last_purchase": pd.Timestamp("2026-10-20"), "in_last_order": True}
# Usual: V-0001 bought five products; FS-0003 is the best but out of stock.
CANDIDATES = pd.DataFrame([
    {"villager_id": "V-0001", "product_id": p, "score": s, **FACTS}
    for p, s in [("FS-0003", 0.95), ("FS-0001", 0.90), ("FS-0002", 0.60), ("FS-0004", 0.40), ("FS-0006", 0.10)]
])


@pytest.fixture
def served(monkeypatch, tmp_path):
    # The API started on fictitious files, written as reco.popular.train and reco.usual.train write them.
    for name, serving, meta in [
        ("popular", {"ranking": RANKING, "products": PRODUCTS}, {"model_version": "popular-test", "window_days": 30}),
        ("usual", {"candidates": CANDIDATES, "products": PRODUCTS.drop(columns=["labels", "category"])},
         {"model_version": "usual-test", "half_life_days": 30}),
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


def ask(client: TestClient, auth: dict, route: str, villager: str | None = "V-0001", allergens=(), diets=(),
        **changes) -> dict:
    body = {"villagerId": villager, "sessionId": "s-1",
            "preferences": {"diets": list(diets), "allergens": list(allergens), "favoriteCategoryIds": []},
            **changes}
    response = client.post(f"/v1/recommendations/{route}", json=body, headers=auth)
    assert response.status_code == 200, response.json()
    return response.json()["data"]


def ids(data: dict) -> list[str]:
    return [item["productId"] for item in data["items"]]


@pytest.mark.parametrize("route, kind", [("popular", "POPULAR"), ("usual", "USUAL")])
def test_no_files_is_503(client, auth, body, route, kind):
    response = client.post(f"/v1/recommendations/{route}", json=body, headers=auth)
    assert response.status_code == 503
    assert response.json()["message"] == f"Model not ready: {kind} is not loaded"


def test_health_lists_both_types(served):
    models = served.get("/health").json()["data"]["models"]
    assert models["POPULAR"] == "popular-test" and models["USUAL"] == "usual-test"


def test_popular_works_without_a_villager_and_skips_out_of_stock(served, auth):
    data = ask(served, auth, "popular", villager=None)
    assert data["type"] == "POPULAR" and data["modelVersion"] == "popular-test" and data["emptyReason"] is None
    assert ids(data) == ["FS-0001", "FS-0002", "FS-0004", "FS-0005", "FS-0006"]
    first = data["items"][0]
    assert first["score"] == 0.8
    assert first["reasonCode"] == "BEST_SELLER" and first["reasonParams"] == {"count": 400, "days": 30}


def test_popular_follows_allergens_unknown_never_safe_and_diets(served, auth):
    assert ids(ask(served, auth, "popular", allergens=["milk"])) == ["FS-0004", "FS-0005", "FS-0006"]
    # Vegan: a food without the label is left out, a soap is not concerned.
    assert ids(ask(served, auth, "popular", diets=["vegan"])) == ["FS-0005", "FS-0006"]


def test_popular_limit_exclusions_and_nothing_left(served, auth):
    assert ids(ask(served, auth, "popular", limit=2, excludeProductIds=["FS-0001"])) == ["FS-0002", "FS-0004"]
    data = ask(served, auth, "popular", diets=["vegan"], excludeProductIds=["FS-0005", "FS-0006"])
    assert data["items"] == [] and data["emptyReason"] == "no_eligible_product"


def test_usual_needs_a_villager(served, auth):
    response = served.post("/v1/recommendations/usual", headers=auth, json={
        "villagerId": None, "sessionId": "s-1",
        "preferences": {"diets": [], "allergens": [], "favoriteCategoryIds": []}})
    assert response.status_code == 400


def test_usual_ranks_the_villager_products_and_gives_their_reasons(served, auth):
    data = ask(served, auth, "usual")
    assert data["type"] == "USUAL" and data["emptyReason"] is None
    assert ids(data) == ["FS-0001", "FS-0002", "FS-0004", "FS-0006"]  # FS-0003 is out of stock
    assert data["items"][0]["score"] == 0.9 and data["items"][0]["reasonCode"] == "STREAK"
    assert not any(FORBIDDEN.search(item["reason"]) for item in data["items"])


def test_usual_follows_allergens_but_not_diets(served, auth):
    assert ids(ask(served, auth, "usual", allergens=["celery"])) == ["FS-0001", "FS-0006"]
    assert ids(ask(served, auth, "usual", diets=["vegan"])) == ["FS-0001", "FS-0002", "FS-0004", "FS-0006"]


def test_usual_unknown_villager_or_nothing_left(served, auth):
    assert ask(served, auth, "usual", villager="V-9999")["emptyReason"] == "insufficient_history"
    data = ask(served, auth, "usual", excludeProductIds=["FS-0001", "FS-0002", "FS-0004", "FS-0006"])
    assert data["items"] == [] and data["emptyReason"] == "no_eligible_product"


def test_usual_forgets_an_erased_villager_at_once(served, auth):
    assert served.delete("/v1/villagers/V-0001", headers=auth).status_code == 200
    assert ask(served, auth, "usual")["emptyReason"] == "insufficient_history"
