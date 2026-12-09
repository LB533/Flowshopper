"""Rules shared by every recommendation feature (CONTRACT.md § 3, Rules for the AI)."""

from collections.abc import Iterable

# The only allergen and diet tokens both sides use (CONTRACT.md § 1): those of the catalog. A token
# outside these lists is refused by the API, since a misspelt allergen would filter nothing.
ALLERGENS = frozenset({"milk", "gluten", "eggs", "nuts", "soy", "fish", "celery", "mustard", "sulphites",
                       "peanuts", "sesame", "crustaceans", "molluscs"})
DIETS = frozenset({"vegetarian", "vegan", "gluten_free"})


def tokens_of(cell: str) -> frozenset[str]:
    # A "|"-separated cell of the CSV files as a set of tokens ("" gives an empty set).
    return frozenset(t for t in cell.split("|") if t)


def product_allergens(cell: str) -> frozenset[str] | None:
    # An empty allergen cell means UNKNOWN (None), never "no allergen".
    return tokens_of(cell) or None


def is_safe(allergens: frozenset[str] | None, declared: Iterable[str]) -> bool:
    # A product may be shown to a villager who declared these allergens. Nothing declared: every
    # product is safe. Something declared: an unknown field is never safe, and no declared allergen
    # may be in the product.
    declared = frozenset(declared)
    if not declared:
        return True
    if allergens is None:
        return False
    return not (allergens & declared)


DIET_CATEGORIES = {"Food", "Beverages"}  # a diet says nothing about soap or pet food
# The labels that satisfy each declared diet: a vegan product also suits a vegetarian.
DIET_LABELS = {"vegetarian": {"vegetarian", "vegan"}, "vegan": {"vegan"}, "gluten_free": {"gluten_free"}}


def fits_diets(labels: frozenset[str], category: str, declared: Iterable[str]) -> bool:
    # A food or drink fits the declared diets only if its labels say so: a missing label is not a
    # yes. Used by the features that filter on diets; Buy it again does not (team decision).
    declared = frozenset(declared)
    if not declared or category not in DIET_CATEGORIES:
        return True
    return all(labels & DIET_LABELS.get(diet, {diet}) for diet in declared)
