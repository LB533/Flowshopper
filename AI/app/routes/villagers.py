"""DELETE /v1/villagers/{villagerId} (CONTRACT.md § 5): erase everything the AI holds."""

from typing import Annotated

from fastapi import APIRouter, Depends, Path, Request

from app.auth import require_key
from app.responses import Envelope, ok
from app.schemas import ErasureData

router = APIRouter(prefix="/v1/villagers", dependencies=[Depends(require_key)])


@router.delete("/{villager_id}", response_model=Envelope[ErasureData])
def erase_villager(villager_id: Annotated[str, Path(pattern=r"^[A-Za-z0-9-]{1,64}$")], request: Request) -> dict:
    # Recorded on disk first (never used again, training included), then their events deleted and
    # the villager forgotten by every loaded model. An unknown villager also gets 200, so the site can repeat the call safely.
    request.app.state.erasure.erase(villager_id)
    request.app.state.events.forget(villager_id)
    for model in request.app.state.models.values():
        model.forget(villager_id)
    return ok({"villagerId": villager_id, "erased": True})
