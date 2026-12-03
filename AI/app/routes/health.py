"""GET /health (CONTRACT.md § 6): no key, read by Docker and the back-office."""

from fastapi import APIRouter, Request

from app.config import CONTRACT_VERSION
from app.responses import Envelope, ok
from app.schemas import HealthData

router = APIRouter()


@router.get("/health", response_model=Envelope[HealthData])
def health(request: Request) -> dict:
    models = request.app.state.models  # filled at startup; empty until a model is built (step C)
    return ok({"contractVersion": CONTRACT_VERSION,
               "modelVersion": models.get("version"), "modelReady": bool(models)})
