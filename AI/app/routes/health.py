"""GET /health (CONTRACT.md § 6): no key, read by Docker and the back-office."""

from fastapi import APIRouter, Request

from app.config import CONTRACT_VERSION
from app.responses import Envelope, ok
from app.schemas import HealthData

router = APIRouter()
# The recommendation types each loaded model serves.
TYPES = {"buy_again": ["BUY_AGAIN"], "similar": ["SIMILAR", "REPLACE"], "popular": ["POPULAR", "COLD_START", "SEARCH_RERANK"], "usual": ["USUAL"], "for_you": ["FOR_YOU"]}


@router.get("/health", response_model=Envelope[HealthData])
def health(request: Request) -> dict:
    # One version per recommendation type whose model is loaded (CONTRACT.md § 6).
    models = {kind: model.version for name, model in request.app.state.models.items() for kind in TYPES[name]}
    return ok({"contractVersion": CONTRACT_VERSION, "modelVersion": next(iter(models.values()), None),
               "modelReady": bool(models), "models": models})
