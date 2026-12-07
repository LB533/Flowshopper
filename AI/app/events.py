"""The events the site sends (CONTRACT.md § 4), stored in state/events.sqlite3.

Every event is checked on its own: a wrong one is rejected with its reason (the site marks it
REJECTED and never sends it again), the others are stored. An event received twice is accepted and
stored once (its `id`). Two kinds of events change the answers at once:

- `reco_dismissed`: the villager does not want this product suggested again; it is left out of every
  list for them (not of their own search results).
- `stock_changed`: a product whose stock falls to 0 is left out of every list until a later event
  brings it back. The stock of the training is used otherwise.

The other events are kept for the evaluation of the recommendations and for the next trainings. An
erasure deletes every event of the villager (§ 5); later events about an erased villager are rejected.
"""

import json
import sqlite3
import threading
from pathlib import Path

EVENTS_FILE = "events.sqlite3"
# The payload fields each type needs (§ 4.2 to 4.4).
PAYLOAD = {
    "product_upserted": {"product"},
    "stock_changed": {"productId", "quantity"},
    "product_viewed": {"productId", "source"},
    "search_performed": {"query", "resultCount"},
    "cart_item_added": {"productId", "quantity"},
    "cart_item_removed": {"productId", "quantity"},
    "order_confirmed": {"orderId", "items", "totalCents"},
    "preferences_updated": {"preferences"},
    "reco_shown": {"type", "productIds", "fallback"},
    "reco_clicked": {"type", "productId"},
    "reco_dismissed": {"type", "productId"},
    "reco_added_to_cart": {"type", "productId", "quantity"},
}
CATALOG = {"product_upserted", "stock_changed"}  # not linked to a villager (§ 4.2)


class EventStore:
    def __init__(self, state_dir: Path):
        state_dir.mkdir(parents=True, exist_ok=True)
        self.lock = threading.Lock()
        self.db = sqlite3.connect(state_dir / EVENTS_FILE, check_same_thread=False)
        self.db.executescript("""
            CREATE TABLE IF NOT EXISTS events (id TEXT PRIMARY KEY, type TEXT, villager_id TEXT,
                occurred_at TEXT, simulated INTEGER, payload TEXT);
            CREATE INDEX IF NOT EXISTS events_villager ON events (villager_id);
            CREATE TABLE IF NOT EXISTS stock (product_id TEXT PRIMARY KEY, quantity INTEGER, occurred_at TEXT);
        """)
        # What changes the answers, kept in memory: dismissed products per villager, live stock.
        self.dismissed: dict[str, set[str]] = {}
        for villager, product in self.db.execute(
                "SELECT villager_id, json_extract(payload, '$.productId') FROM events WHERE type = 'reco_dismissed'"):
            self.dismissed.setdefault(villager, set()).add(product)
        self.out_of_stock = {p for p, q in self.db.execute("SELECT product_id, quantity FROM stock") if q <= 0}

    def check(self, event, erased: set[str]) -> str | None:
        # Why this event is rejected, or None when it is valid.
        if event.type not in PAYLOAD:
            return f'unknown type "{event.type}"'
        missing = sorted(PAYLOAD[event.type] - set(event.payload))
        if missing:
            return f"payload misses {', '.join(missing)}"
        if event.type not in CATALOG and event.villagerId is None:
            return "villagerId is required for this type"
        if event.villagerId in erased:
            return "villager erased"
        if event.type == "stock_changed" and not (isinstance(event.payload["quantity"], int)
                                                  and event.payload["quantity"] >= 0):
            return "quantity must be an integer, 0 or more"
        return None

    def add(self, events: list, erased: set[str]) -> tuple[list[str], list[dict]]:
        # Stores the valid events in one transaction; answers which are accepted and which rejected.
        accepted, rejected = [], []
        with self.lock, self.db:
            for event in events:
                reason = self.check(event, erased)
                if reason:
                    rejected.append({"id": str(event.id), "reason": reason})
                    continue
                accepted.append(str(event.id))
                occurred = event.occurredAt.isoformat()
                inserted = self.db.execute(
                    "INSERT OR IGNORE INTO events VALUES (?, ?, ?, ?, ?, ?)",
                    (str(event.id), event.type, event.villagerId, occurred, int(event.simulated),
                     json.dumps(event.payload))).rowcount
                if not inserted:
                    continue  # received before: counted once
                if event.type == "reco_dismissed":
                    self.dismissed.setdefault(event.villagerId, set()).add(event.payload["productId"])
                elif event.type == "stock_changed":
                    self._stock(event.payload["productId"], event.payload["quantity"], occurred)
        return accepted, rejected

    def _stock(self, product_id: str, quantity: int, occurred: str) -> None:
        # Batches are not sorted: only an event newer than the one known changes the stock.
        self.db.execute("""
            INSERT INTO stock VALUES (?, ?, ?) ON CONFLICT (product_id) DO UPDATE
            SET quantity = excluded.quantity, occurred_at = excluded.occurred_at
            WHERE excluded.occurred_at > stock.occurred_at""", (product_id, quantity, occurred))
        (current,) = self.db.execute("SELECT quantity FROM stock WHERE product_id = ?", (product_id,)).fetchone()
        (self.out_of_stock.add if current <= 0 else self.out_of_stock.discard)(product_id)

    def forget(self, villager_id: str) -> None:
        # Erasure (§ 5): every event of the villager is deleted before the API answers 200.
        with self.lock, self.db:
            self.db.execute("DELETE FROM events WHERE villager_id = ?", (villager_id,))
        self.dismissed.pop(villager_id, None)

    def count(self, villager_id: str | None = None) -> int:
        query, args = ("SELECT COUNT(*) FROM events WHERE villager_id = ?", (villager_id,)) if villager_id \
            else ("SELECT COUNT(*) FROM events", ())
        with self.lock:
            return self.db.execute(query, args).fetchone()[0]
