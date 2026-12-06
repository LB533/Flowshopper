"""POST /v1/recommendations/for-you on small fictitious files (notebooks/06_for_you.ipynb)."""

import json
import re

import joblib
import pandas as pd
import pytest
from fastapi.testclient import TestClient

from tests.conftest import KEY

URL = "/v1/recommendations/for-you"
# Words a reason must never contain: health, diets, allergies (CONTRACT.md § 3, Rules for the AI). "ill"
# as a whole word: these reasons say "Villagers".
FORBIDDEN = re.compile(r"health|allerg|diet|gluten|lactose|vegan|vegetarian|sick|\bill\b|medic|weight", re.IGNORECASE)

# FS-0001 milk, FS-0002 unknown allergens, FS-0003 out of stock, FS-0004 meat (no vegan label),
# FS-0005 vegan, FS-0009 "Lactose-free milk" (only a source of reasons).
PRODUCTS = pd.DataFrame({
    "product_id": ["FS-0001", "FS-0002", "FS-0003", "FS-0004", "FS-0005", "FS-0008", "FS-0009"],
    "name": ["Whole milk", "Mystery jam", "Rare cheese", "Beef steak", "Tofu", "Coral Bay Baguette", "Lactose-free milk"],
    "allergens": [frozenset({"milk"}), None, frozenset({"milk"}), frozenset({"celery"}), frozenset({"soy"}),
                  frozenset({"gluten"}), frozenset({"milk"})],
    "labels": [frozenset(), frozenset(), frozenset(), frozenset(), frozenset({"vegan"}), frozenset({"vegan"}), frozenset()],
    "category": ["Food"] * 7,
    "stock": [10, 10, 0, 10, 10, 10, 10],
})
CANDIDATES = pd.DataFrame([
    {"villager_id": "V-0001", "product_id": p, "score": s, "because": b, "together": n}
    for p, s, b, n in [("FS-0003", 1.0, "FS-0008", 50), ("FS-0001", 0.9, "FS-0008", 40), ("FS-0002", 0.8, "FS-0008", 30),
                       ("FS-0004", 0.7, "FS-0009", 20), ("FS-0005", 0.6, "FS-0008", 10)]
])


@pytest.fixture
def served(monkeypatch, tmp_path):
    folder = tmp_path / "models" / "for_you"
    folder.mkdir(parents=True)
    joblib.dump({"candidates": CANDIDATES, "products": PRODUCTS}, folder / "serving.joblib")
    (folder / "meta.json").write_text(json.dumps({"model_version": "for-you-test"}))
    monkeypatch.setenv("RECO_API_KEY", KEY)
    monkeypatch.setenv("MODELS_DIR", str(tmp_path / "models"))
    monkeypatch.setenv("STATE_DIR", str(tmp_path / "state"))
    from app.main import app

    with TestClient(app) as client:
        yield client


def ask(client: TestClient, auth: dict, villager: str = "V-0001", allergens=(), diets=(), **changes) -> dict:
    body = {"villagerId": villager, "sessionId": "s-1",
            "preferences": {"diets": list(diets), "allergens": list(allergens), "favoriteCategoryIds": []}, **changes}
    response = client.post(URL, json=body, headers=auth)
    assert response.status_code == 200, response.json()
    return response.json()["data"]


def ids(data: dict) -> list[str]:
    return [item["productId"] for item in data["items"]]


def test_no_files_is_503(client, auth, body):
    response = client.post(URL, json=body, headers=auth)
    assert response.status_code == 503
    assert response.json()["message"] == "Model not ready: FOR_YOU is not loaded"


def test_needs_a_villager(served, auth, body):
    assert served.post(URL, json={**body, "villagerId": None}, headers=auth).status_code == 400


def test_ranks_the_candidates_and_explains_them(served, auth):
    data = ask(served, auth)
    assert data["type"] == "FOR_YOU" and data["modelVersion"] == "for-you-test" and data["emptyReason"] is None
    assert ids(data) == ["FS-0001", "FS-0002", "FS-0004", "FS-0005"]  # FS-0003 is out of stock
    first = data["items"][0]
    assert first["score"] == 0.9 and first["reasonCode"] == "ALSO_BOUGHT" and first["reasonParams"] == {"villagers": 40}
    assert first["reason"] == "Villagers who buy Coral Bay Baguette also buy this"
    assert not any(FORBIDDEN.search(item["reason"]) for item in data["items"])  # FS-0004 comes from lactose-free milk


def test_follows_allergens_unknown_never_safe_and_diets(served, auth):
    assert ids(ask(served, auth, allergens=["milk"])) == ["FS-0004", "FS-0005"]
    assert ids(ask(served, auth, diets=["vegan"])) == ["FS-0005"]


def test_limit_exclusions_unknown_villager_and_nothing_left(served, auth):
    assert ids(ask(served, auth, limit=1, excludeProductIds=["FS-0001"])) == ["FS-0002"]
    assert ask(served, auth, villager="V-9999")["emptyReason"] == "insufficient_history"
    data = ask(served, auth, diets=["vegan"], excludeProductIds=["FS-0005"])
    assert data["items"] == [] and data["emptyReason"] == "no_eligible_product"


def test_forgets_an_erased_villager_at_once(served, auth):
    assert served.delete("/v1/villagers/V-0001", headers=auth).status_code == 200
    assert ask(served, auth)["emptyReason"] == "insufficient_history"


def test_health_lists_for_you(served):
    assert served.get("/health").json()["data"]["models"]["FOR_YOU"] == "for-you-test"
