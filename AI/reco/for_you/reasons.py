"""Picked for you: the short reason shown with each suggestion, from the villagers' purchases only."""

import re

# A product name may itself name a diet or an allergen ("Lactose-free milk"): a reason never does
# (CONTRACT.md § 3), so such a name is not quoted.
SENSITIVE = re.compile(r"allerg|diet|gluten|lactose|vegan|vegetarian|sugar-free|free from|health", re.IGNORECASE)


def explain(because_name: str, villagers: int) -> dict:
    # The text is in English, the store's language; the code and its number let the site write its own.
    params = {"villagers": villagers}
    if SENSITIVE.search(because_name):
        return {"reasonCode": "ALSO_BOUGHT", "reasonParams": params,
                "reason": "Often bought with what you usually buy"}
    return {"reasonCode": "ALSO_BOUGHT", "reasonParams": params,
            "reason": f"Villagers who buy {because_name} also buy this"}
