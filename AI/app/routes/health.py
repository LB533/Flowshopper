"""GET /health (CONTRACT.md § 6): no key, read by Docker and the back-office."""

from fastapi import APIRouter, Request

from app.config import CONTRACT_VERSION
from app.responses import Envelope, ok
from app.schemas import HealthData

router = APIRouter()


@router.get("/health", response_model=Envelope[HealthData])
def health(request: Request) -> dict:
    # Buy it again is the only model built so far: its version is the one reported.
    buy_again = request.app.state.models.get("buy_again")
    return ok({"contractVersion": CONTRACT_VERSION,
               "modelVersion": buy_again.version if buy_again else None, "modelReady": buy_again is not None})
