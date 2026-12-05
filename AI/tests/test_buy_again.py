"""POST /v1/recommendations/buy-again on a small fictitious model (docs/BUY_AGAIN.md § Rules)."""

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

URL = "/v1/recommendations/buy-again"
REAL_MODELS = Path(__file__).resolve().parents[1] / "models"
# Words a reason must never contain: health, diets, allergies (CONTRACT.md § 3, Rules for the AI).
FORBIDDEN = re.compile(r"health|allerg|diet|gluten|lactose|vegan|vegetarian|sick|ill|medic|weight", re.IGNORECASE)

# Products: FS-0001 milk, FS-0002 unknown allergens, FS-0005 out of stock, the others known and safe for milk.
PRODUCTS = pd.DataFrame({
    "product_id": [f"FS-000{i}" for i in range(1, 9)],
    "allergens": [frozenset({"milk"}), None, frozenset({"gluten"}), frozenset({"eggs"}), frozenset({"soy"}),
                  frozenset({"fish"}), frozenset({"nuts"}), frozenset({"celery"})],
    "stock": [10, 10, 10, 10, 0, 10, 10, 10],
})
FACTS = {"streak": 4, "recent_count": 9, "recent_window": 10, "purchases": 12, "gap_days_mean": 11.0,
         "gap_days_std": 2.0, "last_purchase": pd.Timestamp("2026-10-20"), "in_last_order": True}


def candidate(villager: str, product: str, proba: float, orders: int) -> dict:
    return {"villager_id": villager, "product_id": product, "u_orders": orders, "score": proba, "proba": proba, **FACTS}


CANDIDATES = pd.DataFrame([
    # V-0001, 10 orders: FS-0005 has the best score but is out of stock; FS-0008 is under the threshold.
    candidate("V-0001", "FS-0005", 0.95, 10), candidate("V-0001", "FS-0001", 0.90, 10),
    candidate("V-0001", "FS-0002", 0.85, 10), candidate("V-0001", "FS-0003", 0.80, 10),
    candidate("V-0001", "FS-0004", 0.75, 10), candidate("V-0001", "FS-0006", 0.70, 10),
    candidate("V-0001", "FS-0007", 0.68, 10), candidate("V-0001", "FS-0008", 0.30, 10),
    candidate("V-0002", "FS-0001", 0.90, 1),  # a single order: insufficient history
    candidate("V-0003", "FS-0002", 0.20, 5),  # only a weak product with unknown allergens
])


@pytest.fixture
def served(monkeypatch, tmp_path):
    # The API started on the fictitious model files, written as reco.buy_again.train writes them.
    folder = tmp_path / "models" / "buy_again"
    folder.mkdir(parents=True)
    joblib.dump({"candidates": CANDIDATES, "products": PRODUCTS}, folder / "serving.joblib")
    (folder / "meta.json").write_text(json.dumps(
        {"model_version": "buy-again-test", "threshold": 0.66, "max_k": 5, "min_orders": 2}))
    monkeypatch.setenv("RECO_API_KEY", KEY)
    monkeypatch.setenv("MODELS_DIR", str(tmp_path / "models"))
    monkeypatch.setenv("STATE_DIR", str(tmp_path / "state"))
    from app.main import app

    with TestClient(app) as client:
        yield client


def ask(client: TestClient, auth: dict, villager: str = "V-0001", **changes) -> dict:
    body = {"villagerId": villager, "sessionId": "s-1",
            "preferences": {"diets": [], "allergens": changes.pop("allergens", []), "favoriteCategoryIds": []},
            **changes}
    response = client.post(URL, json=body, headers=auth)
    assert response.status_code == 200, response.json()
    return response.json()["data"]


def ids(data: dict) -> list[str]:
    return [item["productId"] for item in data["items"]]


def test_no_model_is_503_and_health_says_not_ready(client, auth, body):
    response = client.post(URL, json=body, headers=auth)
    assert response.status_code == 503
    assert response.json()["message"] == "Model not ready: BUY_AGAIN is not loaded"
    assert client.get("/health").json()["data"]["modelReady"] is False


def test_health_reports_the_loaded_model(served):
    data = served.get("/health").json()["data"]
    assert data == {"contractVersion": "1.0.0", "modelVersion": "buy-again-test", "modelReady": True,
                    "models": {"BUY_AGAIN": "buy-again-test"}}


def test_model_order_without_out_of_stock_and_at_most_5(served, auth):
    data = ask(served, auth, limit=10)  # the request may ask for 10: Buy it again stays short
    assert data["type"] == "BUY_AGAIN" and data["modelVersion"] == "buy-again-test"
    assert ids(data) == ["FS-0001", "FS-0002", "FS-0003", "FS-0004", "FS-0006"]  # FS-0005 is out of stock
    assert data["emptyReason"] is None


def test_limit_is_respected(served, auth):
    assert ids(ask(served, auth, limit=2)) == ["FS-0001", "FS-0002"]


def test_declared_allergen_removes_it_and_every_unknown_field(served, auth):
    shown = ids(ask(served, auth, allergens=["milk"]))
    assert "FS-0001" not in shown  # contains milk
    assert "FS-0002" not in shown  # unknown allergens: never safe
    assert shown == ["FS-0003", "FS-0004", "FS-0006", "FS-0007"]  # FS-0008 stays under the threshold


def test_site_exclusions_are_never_returned(served, auth):
    assert "FS-0001" not in ids(ask(served, auth, excludeProductIds=["FS-0001"]))


@pytest.mark.parametrize("villager, allergens, reason", [
    ("V-0002", [], "insufficient_history"),  # a single order
    ("V-9999", [], "insufficient_history"),  # unknown villager: a 200, not an error
    ("V-0003", [], "not_confident_enough"),  # nothing reaches the threshold
    ("V-0003", ["milk"], "no_eligible_product"),  # its only product has unknown allergens
])
def test_empty_lists_always_carry_their_reason(served, auth, villager, allergens, reason):
    data = ask(served, auth, villager, allergens=allergens)
    assert data["items"] == [] and data["emptyReason"] == reason


def test_every_item_has_a_score_and_a_reason_without_health_words(served, auth):
    for item in ask(served, auth)["items"]:
        assert 0 <= item["score"] <= 1
        assert item["reasonCode"] and item["reason"] and not FORBIDDEN.search(item["reason"])
    assert ask(served, auth)["items"][0]["reason"] == "You bought it in your last 4 orders"


@pytest.mark.parametrize("field, token", [("allergens", "peanut"), ("allergens", "Milk"), ("diets", "keto")])
def test_unknown_allergen_or_diet_token_is_400(served, auth, field, token):
    # Closed lists of CONTRACT.md § 1: a misspelt allergen would silently filter nothing.
    body = {"villagerId": "V-0001", "sessionId": "s-1",
            "preferences": {"diets": [], "allergens": [], "favoriteCategoryIds": [], field: [token]}}
    response = served.post(URL, json=body, headers=auth)
    assert response.status_code == 400
    assert response.json()["errors"][0]["field"] == f"preferences.{field}.0"


def test_every_catalog_token_is_accepted(served, auth):
    data = ask(served, auth, allergens=["peanuts", "molluscs", "sulphites"])
    assert data["type"] == "BUY_AGAIN"


def test_erased_villager_is_forgotten_now_and_after_a_restart(served, auth):
    assert served.delete("/v1/villagers/V-0001", headers=auth).status_code == 200
    assert ask(served, auth)["emptyReason"] == "insufficient_history"
    served.__exit__(None, None, None)
    with TestClient(served.app) as restarted:
        assert ask(restarted, auth)["emptyReason"] == "insufficient_history"


@pytest.mark.skipif(not (REAL_MODELS / "buy_again" / "serving.joblib").exists(),
                    reason="the real model is not trained on this machine (python -m reco.buy_again.train)")
def test_latency_with_the_real_model(monkeypatch, tmp_path, auth):
    # 200 calls on the real files, through the whole HTTP stack: p95 under the 100 ms target.
    monkeypatch.setenv("RECO_API_KEY", KEY)
    monkeypatch.setenv("MODELS_DIR", str(REAL_MODELS))
    monkeypatch.setenv("STATE_DIR", str(tmp_path / "state"))
    from app.main import app

    with TestClient(app) as client:
        villagers = [f"V-{i:04d}" for i in range(1, 201)]
        timings = []
        for villager in villagers:
            start = time.perf_counter()
            ask(client, auth, villager, allergens=["milk"])
            timings.append(time.perf_counter() - start)
    p95 = float(np.quantile(timings, 0.95)) * 1000
    print(f"buy-again latency: median {np.median(timings) * 1000:.2f} ms, p95 {p95:.2f} ms")
    assert p95 < 100
