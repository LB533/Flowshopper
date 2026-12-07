"""The recommendation API (CONTRACT.md). Run: cd AI && uv run uvicorn app.main:app --reload"""

from contextlib import asynccontextmanager

from fastapi import FastAPI

from app.config import CONTRACT_VERSION, load_settings
from app.erasure import ErasureRegistry
from app.events import EventStore
from app.errors import install_error_handlers
from app.models.buy_again import load_buy_again
from app.models.for_you import load_for_you
from app.models.popular import load_popular
from app.models.similar import load_similar
from app.models.usual import load_usual
from app.routes import events, health, recommendations, villagers


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Settings, erasures and models are loaded once, at startup: no request ever loads a file.
    app.state.settings = load_settings()
    app.state.erasure = ErasureRegistry(app.state.settings.state_dir)
    app.state.events = EventStore(app.state.settings.state_dir)
    # Each loaded model, by feature. A feature without files is absent: its route answers 503.
    models_dir = app.state.settings.models_dir
    models = {"buy_again": load_buy_again(models_dir, app.state.erasure.ids),
              "similar": load_similar(models_dir),
              "popular": load_popular(models_dir),
              "usual": load_usual(models_dir, app.state.erasure.ids),
              "for_you": load_for_you(models_dir, app.state.erasure.ids)}
    app.state.models = {name: model for name, model in models.items() if model}
    yield


app = FastAPI(title="Flowshopper recommendation API", version=CONTRACT_VERSION, lifespan=lifespan)
install_error_handlers(app)
app.include_router(health.router)
app.include_router(recommendations.router)
app.include_router(events.router)
app.include_router(villagers.router)
