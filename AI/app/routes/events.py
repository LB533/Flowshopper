"""POST /v1/events (CONTRACT.md § 4).

The AI does not store events yet. It checks the batch, then answers 503: the site keeps the events
FAILED and sends them again later, so none is lost. Accepting them without storing them would make
the site mark them SENT and lose them for good.
"""

from fastapi import APIRouter, Depends

from app.auth import require_key
from app.responses import ApiError
from app.schemas import EventBatch

router = APIRouter(prefix="/v1", dependencies=[Depends(require_key)])


@router.post("/events")
def receive_events(batch: EventBatch) -> dict:
    raise ApiError(503, f"Events are not stored yet: keep the {len(batch.events)} events and send them again later")
