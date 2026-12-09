"""POST /v1/recommendations/* (CONTRACT.md § 3). Every route needs the key.

A route whose model files are not loaded answers 503 "model not ready": the site then shows its own
fallback (§ 3, Rules for the site), and never takes an empty list for a real answer.
"""

import pandas as pd
from fastapi import APIRouter, Depends, Request

from app.auth import require_key
from app.models.search_rerank import rerank
from app.responses import ApiError, Envelope, ok
from app.schemas import (PERSONAL_TYPES, ProductRequest, RecommendationData, RecommendationRequest,
                         RecommendationType, SearchRerankRequest)
from reco.cold_start.features import FAVORITE_WEIGHT

router = APIRouter(prefix="/v1/recommendations", dependencies=[Depends(require_key)])


def excluded(body: RecommendationRequest, request: Request, dismissed: bool = True) -> set[str]:
    # Never shown: the site's exclusions, the products out of stock now (stock_changed events) and,
    # unless the list is the villager's own search, the products they dismissed (reco_dismissed).
    events = request.app.state.events
    out = set(body.excludeProductIds) | events.out_of_stock
    if dismissed and body.villagerId:
        out |= events.dismissed.get(body.villagerId, set())
    return out


def check_consent(kind: RecommendationType, body: RecommendationRequest) -> None:
    # A personal type without a villager (no consent, or a visitor): the site should not ask.
    if kind in PERSONAL_TYPES and body.villagerId is None:
        raise ApiError(400, "Invalid request", [{"field": "villagerId",
                       "message": f"{kind} needs a villager (PERSONALIZATION consent)"}])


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
                                          excluded(body, request), today)
    return ok({"type": "BUY_AGAIN", "modelVersion": model.version, "items": items, "emptyReason": empty_reason})


@router.post("/popular", response_model=Envelope[RecommendationData], summary="POPULAR recommendations")
def recommend_popular(body: RecommendationRequest, request: Request) -> dict:
    # The island's best sellers of the last 30 days, the same for everyone: no consent needed.
    check_consent(RecommendationType.POPULAR, body)
    model = request.app.state.models.get("popular")
    if model is None:
        raise ApiError(503, "Model not ready: POPULAR is not loaded")
    items, empty_reason = model.recommend(body.preferences.allergens, body.preferences.diets, body.limit,
                                          excluded(body, request))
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
                                          excluded(body, request), body.preferences.favoriteCategoryIds,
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
                                          excluded(body, request), today)
    return ok({"type": "USUAL", "modelVersion": model.version, "items": items, "emptyReason": empty_reason})


@router.post("/for-you", response_model=Envelope[RecommendationData], summary="FOR_YOU recommendations")
def recommend_for_you(body: RecommendationRequest, request: Request) -> dict:
    # "Picked for you": products the villager never bought, from what similar villagers buy.
    check_consent(RecommendationType.FOR_YOU, body)
    model = request.app.state.models.get("for_you")
    if model is None:
        raise ApiError(503, "Model not ready: FOR_YOU is not loaded")
    items, empty_reason = model.recommend(body.villagerId, body.preferences.allergens, body.preferences.diets,
                                          body.limit, excluded(body, request))
    return ok({"type": "FOR_YOU", "modelVersion": model.version, "items": items, "emptyReason": empty_reason})


@router.post("/search-rerank", response_model=Envelope[RecommendationData], summary="SEARCH_RERANK recommendations")
def recommend_search_rerank(body: SearchRerankRequest, request: Request) -> dict:
    # The site's search results in a better order for this villager (notebooks/07_search_rerank).
    # Without a villager (visitor, no consent), the site order is kept, minus what the rules forbid.
    check_consent(RecommendationType.SEARCH_RERANK, body)
    models = request.app.state.models
    if "popular" not in models:  # its product table carries the rules (allergens, stock)
        raise ApiError(503, "Model not ready: SEARCH_RERANK is not loaded")
    today = pd.Timestamp.now(tz="UTC").normalize().tz_localize(None)
    items, empty_reason = rerank(body.productIds, body.villagerId, body.preferences.allergens, body.limit,
                                 excluded(body, request, dismissed=False), today, models["popular"],
                                 models.get("usual"), models.get("for_you"))
    return ok({"type": "SEARCH_RERANK", "modelVersion": models["popular"].version, "items": items,
               "emptyReason": empty_reason})


def similar_items(kind: RecommendationType, body: ProductRequest, request: Request) -> dict:
    # SIMILAR and REPLACE follow the same rules (notebooks/03_similar_products § 7 and § 8): only the
    # type in the answer differs. emptyReason stays in the answer, null when the list is served.
    check_consent(kind, body)
    model = request.app.state.models.get("similar")
    if model is None:
        raise ApiError(503, f"Model not ready: {kind} is not loaded")
    items, empty_reason = model.recommend(body.productId, body.preferences.allergens, body.preferences.diets,
                                          body.limit, excluded(body, request))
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
