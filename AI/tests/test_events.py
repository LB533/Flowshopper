"""Events (CONTRACT.md § 4): checked, then refused with 503 until the AI stores them."""

import uuid


def event() -> dict:
    return {"id": str(uuid.uuid4()), "type": "product_viewed", "contractVersion": "1.0.0",
            "occurredAt": "2026-11-25T10:15:00Z", "sessionId": "s-1", "villagerId": "V-0001",
            "simulated": False, "payload": {"productId": "FS-0001", "source": "search"}}


def test_valid_batch_is_503_so_the_site_keeps_it(client, auth):
    response = client.post("/v1/events", json={"events": [event(), event()]}, headers=auth)
    assert response.status_code == 503
    assert response.json() == {"success": False, "code": 503,
                               "message": "Events are not stored yet: keep the 2 events and send them again later"}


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
