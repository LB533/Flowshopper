"""Popular: the short reason shown with each suggestion, from the island's purchases only."""


def explain(purchases: int, days: int) -> dict:
    # The text is in English, the store's language (CONTRACT.md § 3); the code and its numbers let
    # the site write its own text.
    return {"reasonCode": "BEST_SELLER", "reasonParams": {"count": purchases, "days": days},
            "reason": f"Bought {purchases} times on the island in the last {days} days"}
