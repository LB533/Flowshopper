"""The allergen rule shared by every feature (CONTRACT.md § 3): an unknown field is never safe."""

from reco.filters import is_safe, product_allergens, tokens_of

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
