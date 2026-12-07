"""POST /v1/events (CONTRACT.md § 4): each event accepted and stored, or rejected with its reason."""

from fastapi import APIRouter, Depends, Request

from app.auth import require_key
from app.responses import Envelope, ok
from app.schemas import EventBatch, EventsData

router = APIRouter(prefix="/v1", dependencies=[Depends(require_key)])


@router.post("/events", response_model=Envelope[EventsData])
def receive_events(batch: EventBatch, request: Request) -> dict:
    # Stored before the answer: the site marks the accepted events SENT and never sends them again.
    accepted, rejected = request.app.state.events.add(batch.events, request.app.state.erasure.ids)
    return ok({"accepted": accepted, "rejected": rejected})
