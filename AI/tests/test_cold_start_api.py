"""POST /v1/recommendations/cold-start on small fictitious files (notebooks/05_cold_start.ipynb)."""

import json

import joblib
import pandas as pd
import pytest
from fastapi.testclient import TestClient

from tests.conftest import KEY

# FS-0001 the best seller (Pantry), FS-0002 bakery, FS-0003 bakery out of stock, FS-0004 bakery with
# milk, FS-0005 a pantry product sold a little.
PRODUCTS = pd.DataFrame({
    "product_id": [f"FS-000{i}" for i in range(1, 6)],
    "allergens": [frozenset({"soy"}), frozenset({"gluten"}), frozenset({"gluten"}), frozenset({"milk"}),
                  frozenset({"nuts"})],
    "labels": [frozenset()] * 5,
    "category": ["Food"] * 5,
    "categories": [frozenset({"food", "food-pantry"}), frozenset({"food", "food-bakery"}),
                   frozenset({"food", "food-bakery"}), frozenset({"food", "food-bakery"}),
                   frozenset({"food", "food-pantry"})],
    "stock": [10, 10, 0, 10, 10],
})
RANKING = pd.DataFrame({"product_id": ["FS-0001", "FS-0003", "FS-0005", "FS-0002", "FS-0004"],
                        "purchases": [400, 300, 200, 100, 80]})
RANKING["score"] = RANKING.purchases / 400


@pytest.fixture
def served(monkeypatch, tmp_path):
    folder = tmp_path / "models" / "popular"
    folder.mkdir(parents=True)
    joblib.dump({"ranking": RANKING, "products": PRODUCTS}, folder / "serving.joblib")
    (folder / "meta.json").write_text(json.dumps({"model_version": "popular-test", "window_days": 30}))
    monkeypatch.setenv("RECO_API_KEY", KEY)
    monkeypatch.setenv("MODELS_DIR", str(tmp_path / "models"))
    monkeypatch.setenv("STATE_DIR", str(tmp_path / "state"))
    from app.main import app

    with TestClient(app) as client:
        yield client


def ask(client: TestClient, auth: dict, favorites=(), allergens=(), **changes) -> dict:
    body = {"villagerId": None, "sessionId": "s-1",
            "preferences": {"diets": [], "allergens": list(allergens), "favoriteCategoryIds": list(favorites)},
            **changes}
    response = client.post("/v1/recommendations/cold-start", json=body, headers=auth)
    assert response.status_code == 200, response.json()
    return response.json()["data"]


def ids(data: dict) -> list[str]:
    return [item["productId"] for item in data["items"]]


def test_no_files_is_503(client, auth, body):
    response = client.post("/v1/recommendations/cold-start", json=body, headers=auth)
    assert response.status_code == 503
    assert response.json()["message"] == "Model not ready: COLD_START is not loaded"


def test_without_favorites_it_is_popular(served, auth):
    data = ask(served, auth)
    assert data["type"] == "COLD_START" and data["modelVersion"] == "popular-test"
    assert ids(data) == ["FS-0001", "FS-0005", "FS-0002", "FS-0004"]  # FS-0003 is out of stock
    assert {item["reasonCode"] for item in data["items"]} == {"BEST_SELLER"}


def test_favorites_go_up_without_hiding_the_first_best_seller(served, auth):
    # Popularity 1, 0.5, 0.25, 0.2: with the bonus 0.5, the bakery products reach 0.75 and 0.7.
    data = ask(served, auth, favorites=["food-bakery"])
    assert ids(data) == ["FS-0001", "FS-0002", "FS-0004", "FS-0005"]
    assert [item["score"] for item in data["items"]] == [round(1 / 1.5, 3), 0.5, round(0.7 / 1.5, 3), round(0.5 / 1.5, 3)]
    assert [item["reasonCode"] for item in data["items"]] == ["BEST_SELLER", "FAVORITE_CATEGORY",
                                                              "FAVORITE_CATEGORY", "BEST_SELLER"]
    assert data["items"][1]["reasonParams"] == {"count": 100, "days": 30}


def test_a_parent_category_is_a_favorite_too_and_allergens_still_apply(served, auth):
    data = ask(served, auth, favorites=["food"], allergens=["milk"], limit=2)
    assert ids(data) == ["FS-0001", "FS-0005"]
    assert {item["reasonCode"] for item in data["items"]} == {"FAVORITE_CATEGORY"}


def test_health_lists_cold_start_with_popular(served):
    models = served.get("/health").json()["data"]["models"]
    assert models["COLD_START"] == models["POPULAR"] == "popular-test"
