"""Request and response bodies of CONTRACT.md § 2 to § 6. Unknown fields are ignored (§ 1)."""

from datetime import datetime
from enum import StrEnum
from typing import Annotated, Literal
from uuid import UUID

from pydantic import AfterValidator, BaseModel, ConfigDict, Field, StringConstraints

from reco.filters import ALLERGENS, DIETS

Id = Annotated[str, StringConstraints(pattern=r"^[A-Za-z0-9-]{1,64}$")]  # "FS-0001", "V-0001", "V-<uuid>"


def _one_of(kind: str, allowed: frozenset[str]):
    # A token of the closed lists of CONTRACT.md § 1. Refused otherwise: a misspelt allergen
    # ("peanut" for "peanuts") would silently filter nothing.
    def check(token: str) -> str:
        if token not in allowed:
            raise ValueError(f"unknown {kind} {token!r}: one of {', '.join(sorted(allowed))}")
        return token

    return check


Allergen = Annotated[str, AfterValidator(_one_of("allergen", ALLERGENS))]
Diet = Annotated[str, AfterValidator(_one_of("diet", DIETS))]


class RecommendationType(StrEnum):
    POPULAR = "POPULAR"
    COLD_START = "COLD_START"
    BUY_AGAIN = "BUY_AGAIN"
    USUAL = "USUAL"
    SIMILAR = "SIMILAR"
    REPLACE = "REPLACE"
    FOR_YOU = "FOR_YOU"
    SEARCH_RERANK = "SEARCH_RERANK"


# The types that need a villager, so the PERSONALIZATION consent (§ 3, column "Without consent").
PERSONAL_TYPES = {RecommendationType.BUY_AGAIN, RecommendationType.USUAL, RecommendationType.FOR_YOU}


class Preferences(BaseModel):
    # Only what the villager declared (§ 2); empty lists when nothing is declared.
    model_config = ConfigDict(extra="ignore")
    diets: list[Diet]
    allergens: list[Allergen]
    favoriteCategoryIds: list[Id]


class RecommendationRequest(BaseModel):
    model_config = ConfigDict(extra="ignore")
    villagerId: Id | None  # required, null without consent or for a visitor
    sessionId: str = Field(min_length=1, max_length=100)
    preferences: Preferences
    limit: int = Field(10, ge=1, le=50)
    excludeProductIds: list[Id] = Field(default_factory=list, max_length=500)


class ProductRequest(RecommendationRequest):
    productId: Id  # SIMILAR: the product shown; REPLACE: the product to replace


class SearchRerankRequest(RecommendationRequest):
    query: str = Field(min_length=1, max_length=200)
    productIds: list[Id] = Field(min_length=1, max_length=100)  # the candidates to reorder


class RecommendationItem(BaseModel):
    # productId is the contract; the other fields are the AI team's proposal (§ 9, question 1).
    productId: str
    score: float | None = None
    reasonCode: str | None = None
    reasonParams: dict[str, int] | None = None
    reason: str | None = None


EmptyReason = Literal["insufficient_history", "no_eligible_product", "not_confident_enough"]


class RecommendationData(BaseModel):
    type: RecommendationType
    modelVersion: str
    items: list[RecommendationItem]
    emptyReason: EmptyReason | None = None  # proposal: why the list is empty, null otherwise


class Event(BaseModel):
    # One event of CONTRACT.md § 4.1. The type and the payload are checked per event (app/events.py):
    # a wrong one is "rejected", not a 400 for the whole batch.
    model_config = ConfigDict(extra="ignore")
    id: UUID
    type: str = Field(min_length=1, max_length=50)
    contractVersion: str
    occurredAt: datetime
    sessionId: str | None
    villagerId: Id | None
    simulated: bool
    payload: dict


class EventBatch(BaseModel):
    events: list[Event] = Field(min_length=1, max_length=100)  # at most 100 per call (§ 4.1)


class RejectedEvent(BaseModel):
    id: str
    reason: str


class EventsData(BaseModel):
    accepted: list[str]
    rejected: list[RejectedEvent]


class ErasureData(BaseModel):
    villagerId: str
    erased: bool


class HealthData(BaseModel):
    contractVersion: str
    modelVersion: str | None  # kept for compatibility: the first type of `models`, null when none is loaded
    modelReady: bool  # at least one model is loaded
    models: dict[str, str]  # version per loaded recommendation type; a type not listed answers 503
