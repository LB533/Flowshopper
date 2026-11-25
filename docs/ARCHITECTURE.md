# Architecture

<!-- TODO: the full structure of this document is set by the project brief. Only the
"Data model" and "Technical choices" sections are written for now. -->

## Data model

The site database is PostgreSQL, managed with Prisma 7 from `backend/`. The schema is in
[`backend/prisma/schema.prisma`](../backend/prisma/schema.prisma) and the migrations in
`backend/prisma/migrations/`. It only holds what the site needs to run the store, the back-office
and the event pipeline. Models, features and the full purchase history used for training stay on
the AI side.

```mermaid
erDiagram
    Category ||--o{ Category : "parent of"
    Category ||--o{ Product : contains
    Product ||--o| Stock : has
    Product ||--o{ StockMovement : "moves"
    Order |o--o{ StockMovement : causes

    Villager ||--o| VillagerPreference : declares
    Villager ||--o{ Consent : gives
    Villager ||--o| Cart : owns
    Cart ||--o{ CartItem : contains
    Product ||--o{ CartItem : "is in"

    Villager |o--o{ Order : places
    Order ||--o{ OrderItem : contains
    Product ||--o{ OrderItem : "is in"
    Order ||--o| Payment : "is paid by"

    Villager |o--o{ SiteSession : browses
    SiteSession |o--o{ OutboxEvent : emits
    Villager |o--o{ OutboxEvent : concerns
    SiteSession ||--o{ AnalyticsEvent : records

    WebhookEvent {
        string id PK "Stripe event id"
    }
    ErasureRequest {
        string villagerPseudonym "no personal data"
    }
    StaffUser {
        enum role "ADMIN, STORE_MANAGER, DATA_STEWARD, PRODUCT_ANALYST"
    }
```

`WebhookEvent`, `ErasureRequest` and `StaffUser` have no foreign key on purpose: they must
survive the deletion of what they refer to.

**Catalog and stock.** `Category` is a two-level tree built from the catalog's `category` and
`subcategory` columns (identifiers are generated from the names: `food`, `food-bakery`).
`Product.id` is the catalog identifier (`FS-0001`), shared with the AI team. Amounts are integers
in hundredths of a bell (`priceCents`). `quantity` + `unit` (`KG`, `L`, `PIECE`) give
`unitPriceCents`, the price per kilogram, litre or piece, computed at import: unit prices are only
compared between products of the same unit. `allergenStatus` is `KNOWN` (the `allergens` list is
complete, possibly empty) or `UNKNOWN` (the catalog says nothing). An `UNKNOWN` product is never
treated as safe for a villager who declared an allergen: with the provided catalog, 603 products
out of 896 are `UNKNOWN`. `Stock` is one row per product, apart from `Product` because it changes
on every order; `StockMovement` is the audit trail of the "Sales and stock" view.

**Villagers and declared data.** `Villager.id` is the identifier of the purchase history
(`V-0001`), shared with the AI team, or generated at signup. The back-office only shows
`pseudonym`, an HMAC-SHA256 of the id with `PSEUDONYM_SECRET` (`Villager-7F3A9C1B`): stable,
unique, and the id cannot be read from it (`backend/src/lib/pseudonym.ts`, used by the seed and
the signup). `VillagerPreference` only holds what the villager declared (diets, allergens,
favorite categories, accessibility needs): nothing is inferred, in particular not from the
purchase history. `Consent` is append-only: the latest row per purpose is the current choice, and
the history proves when a consent was given or withdrawn.

**Cart and orders.** One `Cart` per villager, with `CartItem.addedFrom` telling which
recommendation feature (if any) led to the addition. `Order` keeps `unitPriceCents` per line at
the time of the order. Orders of the provided history are imported with `source = HISTORY` and
`status = CONFIRMED`, at today's catalog prices (the history does not give the price paid), with
no payment and no stock movement.

**Payment.** `Payment` links an order to its Stripe checkout session. An order becomes
`CONFIRMED` only through the webhook. `WebhookEvent.id` is the Stripe event id as primary key: an
event received twice cannot be stored, hence processed, twice.

**Events.** `SiteSession` groups a browsing session; `simulated` marks the simulator's traffic so
the back-office can leave it out of product decisions, and `deviceClass` keeps only "desktop" or
"phone", never the user agent. `OutboxEvent` holds the events for the recommendation service in
the contract's format: they are stored first and sent in batches (outbox pattern), so browsing
never waits for the AI, and the "Data flow" view reads this table. `AnalyticsEvent` records how
the store's features are used; it requires the ANALYTICS consent and is never sent to the AI.

**Erasure.** Deleting a `Villager` deletes, by `ON DELETE CASCADE`, their preferences, consents,
cart, sessions and events. Their orders are kept for accounting (`villagerId` becomes null,
`ON DELETE SET NULL`). `ErasureRequest` tracks the propagation to the recommendation service, with
retries, and only keeps the pseudonym; the AI-side id is cleared once the AI confirmed. The seed
skips villagers whose pseudonym has an erasure request, so re-running it never brings them back.

## Technical choices

**Database: option "B — Hybrid".**

- **Relational core.** Catalog, stock, villagers, cart, orders, payments and consents are tables
  with foreign keys. The rules that must never break are enforced by the database itself:
  integer amounts, the `KNOWN`/`UNKNOWN` allergen status, unique pseudonyms, the webhook event id
  as primary key, and `CASCADE`/`SET NULL` for erasure.
- **`String[]` for simple lists** (labels, allergens, declared diets, favorite categories): they
  are always read with their row and never queried on their own, so a join table would add cost
  without benefit. PostgreSQL arrays can still be filtered and indexed (GIN) if needed.
- **JSONB for free-form contents**: nutrition values as given by the catalog, the payload of the
  events sent to the AI (whose format belongs to `CONTRACT.md` and changes with its version), and
  analytics properties. A few payload fields are copied into typed columns (`recoFeature`,
  `productId`, `simulated`) for the back-office indicators.
- **Outbox table for the AI**: events are to be written in the same transaction as the action,
  then sent in batches, so an AI outage only delays them. Only the table exists so far: writing
  and sending the events is not implemented yet.

Alternatives considered and set aside:

- **Everything relational** (one table per event type, join tables for every list): strict, but
  every contract change becomes a migration, and the event volume multiplies tables for no
  query that needs them.
- **One PostgreSQL schema per domain** (shop, events, privacy): clearer boundaries, but
  cross-schema foreign keys and Prisma's multi-schema support make erasure cascades and
  migrations harder, for a project of this size.

Limits of the chosen option:

- JSONB contents are not checked by the database: event payloads must be validated against the
  contract in the code before they are stored.
- Arrays have no foreign key: `favoriteCategoryIds` may point to a category that no longer exists,
  and the code must tolerate it.
- Imported history orders use today's prices, not the prices paid.

**Seed.** `backend/prisma/seed.ts` (logic in `backend/src/seed/`) reads the CSV files with
`csv-parse`, stops if a file or a column is missing, and sets aside a product whose unit cannot
be determined (with the reason in its report) instead of guessing. It is idempotent: a re-run
creates no duplicate and only refreshes catalog fields; stock, preferences and orders already in
the database are never overwritten. In Docker it runs on every start, after the migrations.
