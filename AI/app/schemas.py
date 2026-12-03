"""Request and response bodies of CONTRACT.md § 2, § 3 and § 6. Unknown fields are ignored (§ 1)."""

from enum import StrEnum
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, StringConstraints

Token = Annotated[str, StringConstraints(pattern=r"^[a-z][a-z0-9_]*$", max_length=40)]  # "gluten_free"
Id = Annotated[str, StringConstraints(pattern=r"^[A-Za-z0-9-]{1,64}$")]  # "FS-0001", "V-0001", "V-<uuid>"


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
    diets: list[Token]
    allergens: list[Token]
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


class HealthData(BaseModel):
    contractVersion: str
    modelVersion: str | None  # null while no model is loaded
    modelReady: bool
