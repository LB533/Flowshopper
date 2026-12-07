"""Cold start: the reason of a product of a favorite category, from the island's purchases only."""


def explain(purchases: int, days: int) -> dict:
    # Only for a product of a category the villager declared as a favorite; the others get the reason
    # of Popular (reco/popular/reasons.py).
    return {"reasonCode": "FAVORITE_CATEGORY", "reasonParams": {"count": purchases, "days": days},
            "reason": f"Popular in a category you like: bought {purchases} times in the last {days} days"}
