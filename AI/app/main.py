"""The recommendation API (CONTRACT.md). Run: cd AI && uv run uvicorn app.main:app --reload"""

from contextlib import asynccontextmanager

from fastapi import FastAPI

from app.config import CONTRACT_VERSION, load_settings
from app.erasure import ErasureRegistry
from app.errors import install_error_handlers
from app.models.buy_again import load_buy_again
from app.routes import events, health, recommendations, villagers


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Settings, erasures and models are loaded once, at startup: no request ever loads a file.
    app.state.settings = load_settings()
    app.state.erasure = ErasureRegistry(app.state.settings.state_dir)
    # Each loaded model, by feature. A feature without files is absent: its route answers 503.
    buy_again = load_buy_again(app.state.settings.models_dir, app.state.erasure.ids)
    app.state.models = {"buy_again": buy_again} if buy_again else {}
    yield


app = FastAPI(title="Flowshopper recommendation API", version=CONTRACT_VERSION, lifespan=lifespan)
install_error_handlers(app)
app.include_router(health.router)
app.include_router(recommendations.router)
app.include_router(events.router)
app.include_router(villagers.router)
