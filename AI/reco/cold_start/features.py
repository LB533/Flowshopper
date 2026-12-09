"""Cold start: the choices of notebooks/05_cold_start.ipynb, shared by training and serving.

A villager without any order gets the best sellers of the last 30 days (reco/popular), where a
product of a declared favorite category gets a bonus of 0.5 on its popularity (1 for the first
product): the favorites go up without hiding every best seller. From one order on, Usual is better.
"""

import re

FAVORITE_WEIGHT = 0.5


def slugify(name: str) -> str:
    # The same rule as backend/src/seed/parse.ts: "Dairy & Eggs" -> "dairy-eggs".
    return re.sub(r"^-+|-+$", "", re.sub(r"[^a-z0-9]+", "-", name.lower()))


def category_ids(category: str, subcategory: str) -> frozenset[str]:
    # The ids the site gives this product's categories (CONTRACT.md § 2, favoriteCategoryIds): its
    # category and its subcategory ("food", "food-bakery"); "Baby" / "Baby" is the category itself.
    parent = slugify(category)
    child = parent if slugify(subcategory) == parent else f"{parent}-{slugify(subcategory)}"
    return frozenset({parent, child})
