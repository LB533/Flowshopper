"""Settings of the recommendation API: the only module that reads the environment."""

import os
from dataclasses import dataclass
from pathlib import Path

CONTRACT_VERSION = "1.0.0"  # the version of CONTRACT.md this API implements
AI_DIR = Path(__file__).resolve().parents[1]


@dataclass(frozen=True)
class Settings:
    api_key: str  # RECO_API_KEY, shared with the site server, never committed
    models_dir: Path  # where the training wrote its files (read-only in Docker)
    state_dir: Path  # what the API writes itself, such as the erased villagers (writable)


def load_settings() -> Settings:
    # Read once at startup. A missing or short key stops the API: it must never run without one.
    key = os.environ.get("RECO_API_KEY", "")
    if len(key) < 32:
        raise RuntimeError("RECO_API_KEY must be set, with at least 32 characters")
    return Settings(api_key=key, models_dir=Path(os.environ.get("MODELS_DIR", AI_DIR / "models")),
                    state_dir=Path(os.environ.get("STATE_DIR", AI_DIR / "state")))
