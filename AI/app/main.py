"""The recommendation API (CONTRACT.md). Run: cd AI && uv run uvicorn app.main:app --reload"""

from contextlib import asynccontextmanager

from fastapi import FastAPI

from app.config import CONTRACT_VERSION, load_settings
from app.errors import install_error_handlers
from app.routes import health, recommendations


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Settings and models are loaded once, at startup: no request ever loads a file.
    app.state.settings = load_settings()
    app.state.models = {}  # step C loads the Buy it again files here
    yield


app = FastAPI(title="Flowshopper recommendation API", version=CONTRACT_VERSION, lifespan=lifespan)
install_error_handlers(app)
app.include_router(health.router)
app.include_router(recommendations.router)
