"""Events (CONTRACT.md § 4): each one accepted and stored, or rejected with its reason."""

import json
import uuid

import joblib
import pandas as pd
import pytest
from fastapi.testclient import TestClient

from tests.conftest import KEY


def event(type_: str = "product_viewed", villager: str | None = "V-0001", occurred: str = "2026-11-25T10:15:00Z",
          **payload) -> dict:
    return {"id": str(uuid.uuid4()), "type": type_, "contractVersion": "1.0.0", "occurredAt": occurred,
            "sessionId": "s-1" if villager else None, "villagerId": villager, "simulated": False,
            "payload": payload or {"productId": "FS-0001", "source": "search"}}


def send(client, auth, *events) -> dict:
    response = client.post("/v1/events", json={"events": list(events)}, headers=auth)
    assert response.status_code == 200, response.json()
    return response.json()["data"]


def test_valid_events_are_accepted_and_stored_once(client, auth):
    first, second = event(), event("search_performed", query="milk", resultCount=12)
    assert send(client, auth, first, second) == {"accepted": [first["id"], second["id"]], "rejected": []}
    assert send(client, auth, first)["accepted"] == [first["id"]]  # received twice: accepted, counted once
    assert client.app.state.events.count() == 2


def test_each_wrong_event_is_rejected_with_its_reason_and_the_others_are_kept(client, auth):
    good = event()
    unknown = event("product_seen")
    incomplete = event("cart_item_added", productId="FS-0001")
    anonymous = event("reco_clicked", villager=None, type="BUY_AGAIN", productId="FS-0001")
    negative = event("stock_changed", villager=None, productId="FS-0001", quantity=-1)
    data = send(client, auth, good, unknown, incomplete, anonymous, negative)
    assert data["accepted"] == [good["id"]]
    assert data["rejected"] == [
        {"id": unknown["id"], "reason": 'unknown type "product_seen"'},
        {"id": incomplete["id"], "reason": "payload misses quantity"},
        {"id": anonymous["id"], "reason": "villagerId is required for this type"},
        {"id": negative["id"], "reason": "quantity must be an integer, 0 or more"},
    ]


def test_an_erasure_deletes_the_events_and_later_ones_are_rejected(client, auth):
    send(client, auth, event(), event(villager="V-0002"))
    assert client.delete("/v1/villagers/V-0001", headers=auth).status_code == 200
    assert client.app.state.events.count("V-0001") == 0 and client.app.state.events.count("V-0002") == 1
    late = event()
    assert send(client, auth, late)["rejected"] == [{"id": late["id"], "reason": "villager erased"}]


def test_more_than_100_events_is_400(client, auth):
    response = client.post("/v1/events", json={"events": [event() for _ in range(101)]}, headers=auth)
    assert response.status_code == 400
    assert response.json()["errors"][0]["field"] == "events"


def test_event_id_must_be_a_uuid(client, auth):
    response = client.post("/v1/events", json={"events": [{**event(), "id": "not-a-uuid"}]}, headers=auth)
    assert response.status_code == 400
    assert response.json()["errors"][0]["field"] == "events.0.id"


def test_events_need_the_key(client):
    assert client.post("/v1/events", json={"events": [event()]}).status_code == 401


# The events that change the answers, on Popular's fictitious files: FS-0001 to FS-0003, best first.
PRODUCTS = pd.DataFrame({"product_id": ["FS-0001", "FS-0002", "FS-0003"], "allergens": [frozenset({"soy"})] * 3,
                         "labels": [frozenset()] * 3, "category": ["Food"] * 3, "categories": [frozenset()] * 3,
                         "stock": [10, 10, 10]})
RANKING = pd.DataFrame({"product_id": ["FS-0001", "FS-0002", "FS-0003"], "purchases": [3, 2, 1],
                        "score": [1, 2 / 3, 1 / 3]})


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


def popular(client, auth, villager: str | None = "V-0001", route: str = "popular") -> list[str]:
    body = {"villagerId": villager, "sessionId": "s-1", "preferences": {"diets": [], "allergens": [],
            "favoriteCategoryIds": []}}
    if route == "search-rerank":
        body |= {"query": "x", "productIds": ["FS-0001", "FS-0002", "FS-0003"]}
    response = client.post(f"/v1/recommendations/{route}", json=body, headers=auth)
    return [item["productId"] for item in response.json()["data"]["items"]]


def test_a_dismissed_product_is_no_longer_suggested_to_that_villager(served, auth):
    send(served, auth, event("reco_dismissed", type="POPULAR", productId="FS-0001"))
    assert popular(served, auth) == ["FS-0002", "FS-0003"]
    assert popular(served, auth, villager="V-0002") == ["FS-0001", "FS-0002", "FS-0003"]
    assert popular(served, auth, route="search-rerank") == ["FS-0001", "FS-0002", "FS-0003"]  # their own search


def test_a_product_out_of_stock_now_is_left_out_until_it_is_back(served, auth):
    send(served, auth, event("stock_changed", villager=None, occurred="2026-12-01T10:00:00Z",
                             productId="FS-0002", quantity=0))
    assert popular(served, auth, villager=None) == ["FS-0001", "FS-0003"]
    # An older event, received late, changes nothing; a newer one brings the product back.
    send(served, auth, event("stock_changed", villager=None, occurred="2026-11-30T10:00:00Z",
                             productId="FS-0002", quantity=5))
    assert popular(served, auth, villager=None) == ["FS-0001", "FS-0003"]
    send(served, auth, event("stock_changed", villager=None, occurred="2026-12-02T10:00:00Z",
                             productId="FS-0002", quantity=5))
    assert popular(served, auth, villager=None) == ["FS-0001", "FS-0002", "FS-0003"]


def test_what_changes_the_answers_survives_a_restart(served, auth, monkeypatch):
    send(served, auth, event("reco_dismissed", type="POPULAR", productId="FS-0001"),
         event("stock_changed", villager=None, productId="FS-0003", quantity=0))
    from app.events import EventStore
    again = EventStore(served.app.state.settings.state_dir)
    assert again.dismissed == {"V-0001": {"FS-0001"}} and again.out_of_stock == {"FS-0003"}
