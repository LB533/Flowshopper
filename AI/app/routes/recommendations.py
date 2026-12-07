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
from reco.cold_start.features import FAVORITE_WEIGHT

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
    today = pd.Timestamp.now(tz="UTC").normalize().tz_localize(None)  # "N days ago" counts from today
    items, empty_reason = model.recommend(body.villagerId, body.preferences.allergens, body.limit,
                                          set(body.excludeProductIds), today)
    return ok({"type": "BUY_AGAIN", "modelVersion": model.version, "items": items, "emptyReason": empty_reason})


@router.post("/popular", response_model=Envelope[RecommendationData], summary="POPULAR recommendations")
def recommend_popular(body: RecommendationRequest, request: Request) -> dict:
    # The island's best sellers of the last 30 days, the same for everyone: no consent needed.
    check_consent(RecommendationType.POPULAR, body)
    model = request.app.state.models.get("popular")
    if model is None:
        raise ApiError(503, "Model not ready: POPULAR is not loaded")
    items, empty_reason = model.recommend(body.preferences.allergens, body.preferences.diets, body.limit,
                                          set(body.excludeProductIds))
    return ok({"type": "POPULAR", "modelVersion": model.version, "items": items, "emptyReason": empty_reason})


@router.post("/cold-start", response_model=Envelope[RecommendationData], summary="COLD_START recommendations")
def recommend_cold_start(body: RecommendationRequest, request: Request) -> dict:
    # A villager without any order: the best sellers, favorite categories first (notebooks/05_cold_start).
    # From one order on, the site asks usual and buy-again instead. No consent needed: only what the
    # villager declared, sent with the request.
    check_consent(RecommendationType.COLD_START, body)
    model = request.app.state.models.get("popular")
    if model is None:
        raise ApiError(503, "Model not ready: COLD_START is not loaded")
    items, empty_reason = model.recommend(body.preferences.allergens, body.preferences.diets, body.limit,
                                          set(body.excludeProductIds), body.preferences.favoriteCategoryIds,
                                          FAVORITE_WEIGHT)
    return ok({"type": "COLD_START", "modelVersion": model.version, "items": items, "emptyReason": empty_reason})


@router.post("/usual", response_model=Envelope[RecommendationData], summary="USUAL recommendations")
def recommend_usual(body: RecommendationRequest, request: Request) -> dict:
    # "Vos produits habituels": what the villager buys often, recent habits first.
    check_consent(RecommendationType.USUAL, body)
    model = request.app.state.models.get("usual")
    if model is None:
        raise ApiError(503, "Model not ready: USUAL is not loaded")
    today = pd.Timestamp.now(tz="UTC").normalize().tz_localize(None)  # "N days ago" counts from today
    items, empty_reason = model.recommend(body.villagerId, body.preferences.allergens, body.limit,
                                          set(body.excludeProductIds), today)
    return ok({"type": "USUAL", "modelVersion": model.version, "items": items, "emptyReason": empty_reason})


@router.post("/for-you", response_model=Envelope[RecommendationData], summary="FOR_YOU recommendations")
def recommend_for_you(body: RecommendationRequest, request: Request) -> dict:
    # "Picked for you": products the villager never bought, from what similar villagers buy.
    check_consent(RecommendationType.FOR_YOU, body)
    model = request.app.state.models.get("for_you")
    if model is None:
        raise ApiError(503, "Model not ready: FOR_YOU is not loaded")
    items, empty_reason = model.recommend(body.villagerId, body.preferences.allergens, body.preferences.diets,
                                          body.limit, set(body.excludeProductIds))
    return ok({"type": "FOR_YOU", "modelVersion": model.version, "items": items, "emptyReason": empty_reason})


def similar_items(kind: RecommendationType, body: ProductRequest, request: Request) -> dict:
    # SIMILAR and REPLACE follow the same rules (notebooks/03_similar_products § 7 and § 8): only the
    # type in the answer differs. emptyReason stays in the answer, null when the list is served.
    check_consent(kind, body)
    model = request.app.state.models.get("similar")
    if model is None:
        raise ApiError(503, f"Model not ready: {kind} is not loaded")
    items, empty_reason = model.recommend(body.productId, body.preferences.allergens, body.preferences.diets,
                                          body.limit, set(body.excludeProductIds))
    return ok({"type": kind, "modelVersion": model.version, "items": items, "emptyReason": empty_reason})


@router.post("/similar", response_model=Envelope[RecommendationData], summary="SIMILAR recommendations")
def recommend_similar(body: ProductRequest, request: Request) -> dict:
    # Products like the one shown, on its page.
    return similar_items(RecommendationType.SIMILAR, body, request)


@router.post("/replace", response_model=Envelope[RecommendationData], summary="REPLACE recommendations")
def recommend_replace(body: ProductRequest, request: Request) -> dict:
    # Alternatives to a product out of stock or with a declared allergen. That product may itself be
    # out of stock (CONTRACT.md § 3); it is never among the items.
    return similar_items(RecommendationType.REPLACE, body, request)


# The features not built yet: one route each, all answering 503 for now.
for _path, _kind, _body in [
    ("/search-rerank", RecommendationType.SEARCH_RERANK, SearchRerankRequest),
]:
    _route(_path, _kind, _body)
