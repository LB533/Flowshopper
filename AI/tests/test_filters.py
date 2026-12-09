"""The allergen rule shared by every feature (CONTRACT.md § 3): an unknown field is never safe."""

from reco.filters import fits_diets, is_safe, product_allergens, tokens_of

MILK = frozenset({"milk"})


def test_nothing_declared_every_product_is_safe():
    assert is_safe(frozenset({"milk", "gluten"}), [])
    assert is_safe(None, [])  # unknown allergens only matter to a villager who declared one


def test_unknown_allergens_are_never_safe_for_a_declared_allergy():
    assert not is_safe(None, ["milk"])


def test_a_declared_allergen_in_the_product_is_excluded():
    assert not is_safe(frozenset({"eggs", "milk"}), ["milk"])
    assert not is_safe(MILK, ["nuts", "milk"])  # one of several declared allergens is enough


def test_other_known_allergens_are_safe():
    assert is_safe(frozenset({"gluten"}), ["milk"])


def test_empty_allergen_cell_means_unknown_not_none():
    assert product_allergens("") is None
    assert product_allergens("eggs|gluten") == frozenset({"eggs", "gluten"})


def test_tokens_of_splits_on_pipes_and_ignores_empty_parts():
    assert tokens_of("eggs|gluten|milk") == frozenset({"eggs", "gluten", "milk"})
    assert tokens_of("") == frozenset()
    assert tokens_of("milk|") == MILK


# Declared diets (used by the features that filter on them; Buy it again does not).
NO_LABEL = frozenset()


def test_no_declared_diet_everything_fits():
    assert fits_diets(NO_LABEL, "Food", [])


def test_a_diet_says_nothing_about_non_food_products():
    assert fits_diets(NO_LABEL, "Household", ["vegan"])


def test_a_missing_label_is_not_a_yes():
    assert not fits_diets(NO_LABEL, "Food", ["vegetarian"])


def test_a_vegan_product_suits_a_vegetarian():
    assert fits_diets(frozenset({"vegan"}), "Food", ["vegetarian"])
    assert not fits_diets(frozenset({"vegetarian"}), "Food", ["vegan"])


def test_every_declared_diet_must_fit():
    assert fits_diets(frozenset({"vegan", "gluten_free"}), "Beverages", ["vegan", "gluten_free"])
    assert not fits_diets(frozenset({"vegan"}), "Food", ["vegan", "gluten_free"])


def test_closed_allergen_list_matches_the_catalog():
    # CONTRACT.md § 1: the allergen tokens are exactly those of the catalog (skipped without the CSV).
    from pathlib import Path

    import pytest

    from reco.filters import ALLERGENS

    catalog = Path(__file__).resolve().parents[2] / "Data" / "flowshopper_catalog.csv"
    if not catalog.exists():
        pytest.skip("the provided catalog is not in Data/")
    import pandas as pd

    cells = pd.read_csv(catalog, dtype=str, keep_default_na=False).allergens
    assert frozenset().union(*(tokens_of(cell) for cell in cells)) == ALLERGENS
