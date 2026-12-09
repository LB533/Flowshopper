"""The API skeleton: response format, key, validation errors, consent and routes (CONTRACT.md)."""

import pytest
from fastapi.testclient import TestClient

ROUTES = ["popular", "cold-start", "buy-again", "usual", "similar", "replace", "for-you", "search-rerank"]


def test_health_needs_no_key_and_follows_the_format(client):
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json() == {"success": True, "code": 200,
                               "data": {"contractVersion": "1.0.0", "modelVersion": None, "modelReady": False, "models": {}}}


@pytest.mark.parametrize("headers", [{}, {"Authorization": "Bearer wrong"}, {"Authorization": "Basic abc"}])
def test_missing_or_wrong_key_is_401(client, body, headers):
    response = client.post("/v1/recommendations/popular", json=body, headers=headers)
    assert response.status_code == 401
    assert response.json() == {"success": False, "code": 401, "message": "Missing or wrong key"}


def test_invalid_field_is_400_with_its_name(client, auth, body):
    response = client.post("/v1/recommendations/popular", json={**body, "limit": 0}, headers=auth)
    assert response.status_code == 400
    payload = response.json()
    assert payload["success"] is False and payload["message"] == "Invalid request"
    assert payload["errors"][0]["field"] == "limit"


def test_malformed_json_is_400(client, auth):
    response = client.post("/v1/recommendations/popular", content=b"{not json",
                           headers={**auth, "Content-Type": "application/json"})
    assert response.status_code == 400
    assert response.json()["success"] is False


def test_unknown_path_is_404_in_the_format(client, auth):
    response = client.get("/v1/nothing", headers=auth)
    assert response.status_code == 404
    assert response.json() == {"success": False, "code": 404, "message": "Not found"}


def test_personal_type_without_villager_is_400(client, auth, body):
    response = client.post("/v1/recommendations/buy-again", json={**body, "villagerId": None}, headers=auth)
    assert response.status_code == 400
    assert response.json()["errors"][0]["field"] == "villagerId"


def test_non_personal_type_without_villager_is_not_a_consent_error(client, auth, body):
    # SEARCH_RERANK works without consent: without its files it gets 503, not a 400.
    response = client.post("/v1/recommendations/search-rerank",
                           json={**body, "villagerId": None, "query": "milk", "productIds": ["FS-0001"]}, headers=auth)
    assert response.status_code == 503


@pytest.mark.parametrize("route", ROUTES)
def test_every_route_without_its_files_is_503_model_not_ready(client, auth, body, route):
    extra = {"productId": "FS-0001"} if route in ("similar", "replace") else {}
    if route == "search-rerank":
        extra = {"query": "milk", "productIds": ["FS-0001"]}
    response = client.post(f"/v1/recommendations/{route}", json={**body, **extra}, headers=auth)
    assert response.status_code == 503
    assert response.json()["message"].startswith("Model not ready:")


def test_similar_needs_a_product_id(client, auth, body):
    response = client.post("/v1/recommendations/similar", json=body, headers=auth)
    assert response.status_code == 400
    assert response.json()["errors"][0]["field"] == "productId"


def test_search_rerank_takes_at_most_100_candidates(client, auth, body):
    request = {**body, "query": "bread", "productIds": [f"FS-{i:04d}" for i in range(101)]}
    response = client.post("/v1/recommendations/search-rerank", json=request, headers=auth)
    assert response.status_code == 400
    assert response.json()["errors"][0]["field"] == "productIds"


def test_unknown_fields_are_ignored(client, auth, body):
    # CONTRACT.md § 1: adding an optional field must not break the receiver.
    response = client.post("/v1/recommendations/popular", json={**body, "newField": 1}, headers=auth)
    assert response.status_code == 503  # not a 400


def test_openapi_lists_every_route_of_the_contract(client):
    paths = client.get("/openapi.json").json()["paths"]
    assert "/health" in paths
    for route in ROUTES:
        assert "post" in paths[f"/v1/recommendations/{route}"]


def test_api_refuses_to_start_without_a_key(monkeypatch):
    monkeypatch.delenv("RECO_API_KEY", raising=False)
    from app.main import app

    with pytest.raises(RuntimeError, match="RECO_API_KEY"):
        with TestClient(app):
            pass
