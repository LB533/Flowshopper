"""Erasure (CONTRACT.md § 5): recorded on disk before the 200, repeatable, used by the training."""

from fastapi.testclient import TestClient

from reco.buy_again.features import load_data
from reco.erasure import ERASED_FILE, read_erased


def erased_file(client: TestClient):
    return client.app.state.settings.state_dir / ERASED_FILE


def test_erasure_answers_200_in_the_contract_format(client, auth):
    response = client.delete("/v1/villagers/V-0001", headers=auth)
    assert response.status_code == 200
    assert response.json() == {"success": True, "code": 200, "data": {"villagerId": "V-0001", "erased": True}}
    assert read_erased(client.app.state.settings.state_dir) == {"V-0001"}


def test_unknown_villager_also_gets_200(client, auth):
    assert client.delete("/v1/villagers/V-never-seen", headers=auth).status_code == 200


def test_erasure_can_be_repeated_safely(client, auth):
    for _ in range(2):
        assert client.delete("/v1/villagers/V-0002", headers=auth).status_code == 200
    assert erased_file(client).read_text().split() == ["V-0002"]  # recorded once


def test_erasure_survives_a_restart(client, auth):
    client.delete("/v1/villagers/V-0003", headers=auth)
    client.__exit__(None, None, None)  # stop the API, then start it again on the same state folder
    with TestClient(client.app) as restarted:
        assert "V-0003" in restarted.app.state.erasure.ids


def test_erasure_needs_the_key(client):
    assert client.delete("/v1/villagers/V-0001").status_code == 401


def test_invalid_villager_id_is_400(client, auth):
    response = client.delete("/v1/villagers/V 0001!", headers=auth)
    assert response.status_code == 400
    assert response.json()["success"] is False


def test_training_leaves_out_the_orders_of_erased_villagers(tmp_path):
    # A two-villager history: once V-0001 is erased, none of its orders reaches the features.
    (tmp_path / "flowshopper_orders.csv").write_text(
        "order_id,user_id,order_number,order_date,product_id,quantity\n"
        "O-000001,V-0001,1,2025-11-01,FS-0001,1\n"
        "O-000002,V-0002,1,2025-11-02,FS-0001,1\n"
        "O-000003,V-0001,2,2025-11-09,FS-0002,1\n")
    (tmp_path / "flowshopper_catalog.csv").write_text("id,allergens\nFS-0001,\nFS-0002,milk\n")
    lines, orders, _ = load_data(tmp_path, exclude={"V-0001"})
    assert set(lines.user_id) == {"V-0002"}
    assert set(orders.user_id) == {"V-0002"}
