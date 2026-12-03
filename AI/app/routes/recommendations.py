"""POST /v1/recommendations/* (CONTRACT.md § 3). Every route needs the key.

The features that are not built yet answer 503 "model not ready": the site then shows its own
fallback (§ 3, Rules for the site), and never takes an empty list for a real answer.
"""

from fastapi import APIRouter, Depends

from app.auth import require_key
from app.responses import ApiError, Envelope
from app.schemas import (PERSONAL_TYPES, ProductRequest, RecommendationData, RecommendationRequest,
                         RecommendationType, SearchRerankRequest)

router = APIRouter(prefix="/v1/recommendations", dependencies=[Depends(require_key)])


def check_consent(kind: RecommendationType, body: RecommendationRequest) -> None:
    # A personal type without a villager (no consent, or a visitor): the site should not ask.
    if kind in PERSONAL_TYPES and body.villagerId is None:
        raise ApiError(400, "Invalid request", [{"field": "villagerId",
                       "message": f"{kind} needs a villager (PERSONALIZATION consent)"}])


def not_built(kind: RecommendationType) -> ApiError:
    return ApiError(503, f"Model not ready: {kind} is not built yet")


def _route(path: str, kind: RecommendationType, body_type: type[RecommendationRequest]) -> None:
    # One POST route per type, all with the same behaviour until their feature is built.
    def handler(body: body_type) -> dict:  # type: ignore[valid-type]
        check_consent(kind, body)
        raise not_built(kind)

    handler.__name__ = f"recommend_{kind.lower()}"
    router.add_api_route(path, handler, methods=["POST"], response_model=Envelope[RecommendationData],
                         response_model_exclude_none=True, summary=f"{kind} recommendations")


for _path, _kind, _body in [
    ("/popular", RecommendationType.POPULAR, RecommendationRequest),
    ("/cold-start", RecommendationType.COLD_START, RecommendationRequest),
    ("/buy-again", RecommendationType.BUY_AGAIN, RecommendationRequest),  # built in step C
    ("/usual", RecommendationType.USUAL, RecommendationRequest),
    ("/similar", RecommendationType.SIMILAR, ProductRequest),
    ("/replace", RecommendationType.REPLACE, ProductRequest),
    ("/for-you", RecommendationType.FOR_YOU, RecommendationRequest),
    ("/search-rerank", RecommendationType.SEARCH_RERANK, SearchRerankRequest),
]:
    _route(_path, _kind, _body)
