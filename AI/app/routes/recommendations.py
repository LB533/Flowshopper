"""POST /v1/recommendations/* (CONTRACT.md § 3). Every route needs the key.

The features that are not built yet answer 503 "model not ready": the site then shows its own
fallback (§ 3, Rules for the site), and never takes an empty list for a real answer.
"""

import pandas as pd
from fastapi import APIRouter, Depends, Request

from app.auth import require_key
from app.responses import ApiError, Envelope, ok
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


@router.post("/buy-again", response_model=Envelope[RecommendationData], summary="BUY_AGAIN recommendations")
def recommend_buy_again(body: RecommendationRequest, request: Request) -> dict:
    # "N'oubliez pas…": products the villager already bought (docs/BUY_AGAIN.md). emptyReason stays
    # in the answer, null when the list is served.
    check_consent(RecommendationType.BUY_AGAIN, body)
    model = request.app.state.models.get("buy_again")
    if model is None:
        raise ApiError(503, "Model not ready: BUY_AGAIN is not loaded")
    today = pd.Timestamp.now(tz="UTC").normalize().tz_localize(None)  # "il y a N jours" counts from today
    items, empty_reason = model.recommend(body.villagerId, body.preferences.allergens, body.limit,
                                          set(body.excludeProductIds), today)
    return ok({"type": "BUY_AGAIN", "modelVersion": model.version, "items": items, "emptyReason": empty_reason})


# The features not built yet: one route each, all answering 503 for now.
for _path, _kind, _body in [
    ("/popular", RecommendationType.POPULAR, RecommendationRequest),
    ("/cold-start", RecommendationType.COLD_START, RecommendationRequest),
    ("/usual", RecommendationType.USUAL, RecommendationRequest),
    ("/similar", RecommendationType.SIMILAR, ProductRequest),
    ("/replace", RecommendationType.REPLACE, ProductRequest),
    ("/for-you", RecommendationType.FOR_YOU, RecommendationRequest),
    ("/search-rerank", RecommendationType.SEARCH_RERANK, SearchRerankRequest),
]:
    _route(_path, _kind, _body)
