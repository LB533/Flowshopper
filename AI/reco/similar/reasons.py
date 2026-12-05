"""Similar products: the short reason shown with each suggestion (notebooks/03_similar_products § 5).

Built only from catalog facts of the two products: shelf, unit price, Nutri-Score and nutrition.
Never a label, an allergen or anything about the villager, so a reason never hints at a diet or a
health condition (CONTRACT.md § 3). No scikit-learn here: the API imports this module.
"""

import math
from collections.abc import Mapping

# Standardised nutrition columns of the product table (features.product_table), as shown.
NUTRIENTS = {
    "z_energy_kcal": "calories", "z_fat_g": "fat", "z_saturated_fat_g": "saturated fat",
    "z_sugars_g": "sugar", "z_salt_g": "salt", "z_protein_g": "protein", "z_fiber_g": "fiber",
}
COUNTABLE = {"calories"}  # "fewer calories", but "less salt"
NUTRISCORE_LETTERS = {1: "A", 2: "B", 3: "C", 4: "D", 5: "E"}
SAME_PRICE = 0.05  # below a 5 % gap, the price is "the same"
NUTRIENT_GAP = 0.5  # half a standard deviation: a gap worth saying


def explain(product: Mapping, other: Mapping) -> dict:
    # Why `other` is suggested for `product` (the product shown, or the one to replace). The text is
    # English (the store's language); the code and its numbers let the site write its own text.
    params: dict[str, int] = {}
    parts = ["Same shelf"]

    if product["unit_price_basis"] == other["unit_price_basis"]:  # never per kg with per piece
        change = other["unit_price"] / product["unit_price"] - 1
        params["priceChange"] = round(100 * change)
        if abs(change) < SAME_PRICE:
            parts.append("same price")
        else:
            parts.append(f"{abs(round(100 * change))}% {'cheaper' if change < 0 else 'more expensive'}")

    if _known(product["nutriscore"]) and _known(other["nutriscore"]):
        mine, theirs = int(product["nutriscore"]), int(other["nutriscore"])
        params |= {"nutriScore": theirs, "productNutriScore": mine}
        same = ", like this product" if theirs == mine else f" instead of {NUTRISCORE_LETTERS[mine]}"
        parts.append(f"Nutri-Score {NUTRISCORE_LETTERS[theirs]}{same}")

    gaps = {c: other[c] - product[c] for c in NUTRIENTS if _known(product[c]) and _known(other[c])}
    if gaps:
        column = max(gaps, key=lambda c: abs(gaps[c]))  # the nutrient that changes the most
        if abs(gaps[column]) > NUTRIENT_GAP:
            name = NUTRIENTS[column]
            fewer = "fewer" if name in COUNTABLE else "less"
            parts.append(f"{'more' if gaps[column] > 0 else fewer} {name}")

    return {"reasonCode": "SAME_KIND", "reasonParams": params, "reason": ", ".join(parts)}


def _known(value) -> bool:
    # A number of the catalog: NaN (or None) when the catalog does not give it.
    return value is not None and not (isinstance(value, float) and math.isnan(value))
