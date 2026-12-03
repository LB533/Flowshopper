"""Shared fixtures: an API started with a test key, an empty models folder and a fresh state folder."""

import pytest
from fastapi.testclient import TestClient

KEY = "k" * 40  # a test key, never a real one


@pytest.fixture
def client(monkeypatch, tmp_path):
    monkeypatch.setenv("RECO_API_KEY", KEY)
    monkeypatch.setenv("MODELS_DIR", str(tmp_path / "models"))
    monkeypatch.setenv("STATE_DIR", str(tmp_path / "state"))  # erasures of one test never leak into another
    from app.main import app

    with TestClient(app) as test_client:  # the `with` runs the startup (lifespan)
        yield test_client


@pytest.fixture
def auth() -> dict:
    return {"Authorization": f"Bearer {KEY}"}


@pytest.fixture
def body() -> dict:
    # A valid request of CONTRACT.md § 3.
    return {"villagerId": "V-0001", "sessionId": "s-1",
            "preferences": {"diets": [], "allergens": [], "favoriteCategoryIds": []}}
