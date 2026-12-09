# Architecture

How Flowshopper is built: its parts, how data moves between them, what the site stores, the
choices made and their measured performance. The interface with the recommendation system is in
[CONTRACT.md](../CONTRACT.md), the payment in [PAYMENT.md](PAYMENT.md), and the decisions of both
teams in [DECISIONS.md](../DECISIONS.md).

## Overview

```mermaid
flowchart LR
    browser["Browser<br/>(villager)"]
    site["Store<br/>Next.js · site · :3000"]
    server["Site server<br/>Express + Socket.IO · server · :4000"]
    db[("PostgreSQL 17<br/>db · :5432")]
    reco["Recommendation API<br/>FastAPI · reco · :8000"]
    mock["Recommendation API mock<br/>reco-mock · :8000"]
    stripe["Stripe<br/>(test mode)"]
    data[/"Data/*.csv"/]
    models[/"AI/models/"/]

    browser -- "pages" --> site
    site -- "reads with the session cookie" --> server
    browser -- "changes (cart, login, payment), WebSocket" --> server
    server -- "Prisma" --> db
    server -- "recommendations, events, erasures<br/>Bearer key, 800 ms" --> reco
    server -. "instead of reco" .-> mock
    server -- "checkout session" --> stripe
    browser -- "pays on Stripe's page" --> stripe
    stripe -- "signed webhook" --> server
    data -- "seed (migrate)" --> db
    data -- "training" --> models
    models -- "read at startup" --> reco
```

- **One command starts it all**: `docker compose up --build` (README.md § Launch) starts `db`,
  then `migrate` (migrations and seed), then `server`, `site` and `reco`. The mock, the Stripe CLI
  and the test database are compose profiles, started on request.
- **The site server is the only door to the data**: the store never reads the database or calls
  the recommendation API itself, and the recommendation API never reads the site database.
- **The site works without the AI**: every recommendation has a fallback computed by the site
  server (§ Data flows).

## Components

| Component | Folder | Technology | Role |
|---|---|---|---|
| Store | `frontend/` | Next.js 16 (App Router), React, Tailwind CSS 4, zod | The pages of the villagers: the island, the places, products, search, comparison, cart, payment, account and preferences. Its server reads the site server with the villager's cookie; the browser sends the changes |
| Site server | `backend/` | Node.js 24, Express 5, Prisma 7, Socket.IO, pino, zod | The store's API (`/auth`, `/products`, `/cart`, `/checkout`, `/orders`, `/me/*`, `/recommendations`, `/analytics`), the back-office API (`/backoffice*`), Stripe's webhook (`/stripe/webhook`), the real-time messages, the events and erasures sent to the AI |
| Database | `backend/prisma/` | PostgreSQL 17 | Catalog, stock, villagers, accounts, carts, orders, payments, consents, events (§ Data model) |
| Migrations and seed | `backend/prisma/`, `backend/src/seed/` | Prisma Migrate, `csv-parse` | The `migrate` service: applies the migrations, then fills the database from `Data/` (idempotent) |
| Recommendation API | `AI/` | Python 3.13, FastAPI, models trained on `Data/` | `POST /v1/recommendations/<type>`, `POST /v1/events`, `DELETE /v1/villagers/{id}`, `GET /health` (CONTRACT.md) |
| Recommendation API mock | `mocks/reco-mock/` | Node.js | The same routes from fixed rules on `Data/`, and four modes to test the fallback (README.md § Launch) |
| Traffic simulator | `backend/scripts/simulator/` | Node.js | Villagers that browse, fill a cart and order through the site API, marked as simulated ([SIMULATOR.md](SIMULATOR.md)) |
| Payment | `backend/src/modules/payment/` | Stripe Checkout, test mode | [PAYMENT.md](PAYMENT.md) |
| Back-office | `frontend/src/features/backoffice/` (`/backoffice`), API in `backend/src/modules/backoffice*` | — | Sales, stock, villager data, data flow to the AI and use of the suggestions, each for its roles |

## Data flows

### Recommendations (#41)

The store never calls the recommendation API itself: it asks the site server, which is the only
client of the API (`backend/src/lib/reco.ts`, CONTRACT.md § 3).

```text
store ──GET /recommendations/:type──▶ site server ──POST /v1/recommendations/<type>──▶ reco
      ◀── products, reason, fallback ──            ◀── product ids, reason codes ──────
```

| Store action         | Site server                                                                                                   | Type asked      | Without the AI           |
| -------------------- | ------------------------------------------------------------------------------------------------------------- | --------------- | ------------------------ |
| A suggestion list    | `GET /recommendations/:type` (`popular`, `cold-start`, `buy-again`, `usual`, `for-you`, `similar`, `replace`) | the same        | The store's best sellers |
| A search             | `GET /products?q=`                                                                                            | `SEARCH_RERANK` | The store's order        |
| "Redo my usual cart" | `POST /cart/usual`                                                                                            | `USUAL`         | The last confirmed order |

**What is sent.** With the `PERSONALIZATION` consent: the villager's id, their declared diets,
allergens and favorite categories, and the products already in their cart (`excludeProductIds`).
Without it, or for a visitor: `villagerId: null` and empty preferences, and the personal types
(`BUY_AGAIN`, `USUAL`, `FOR_YOU`, `SEARCH_RERANK`) are not asked at all. Each call gets a new
random `sessionId`: the lists are never tied to a visit or to the analytics session. Nothing else
leaves the site: no name, no email, no order.

**What comes back is checked again.** The server keeps only products that exist, are active, in
stock, not in the cart, and safe for the villager's declared allergens; a product whose allergens
are `UNKNOWN` is never safe for someone who declared any. The allergens are filtered by the site
with or without consent. The AI's order and reasons are kept; a product twice is shown once.

**When the AI does not answer.** It is optional (`RECO_API_URL` and `RECO_API_KEY`): without
them, the server never calls it. Otherwise each call stops after 800 ms (the contract allows
1 s). After 3 failures in a row, no call is made for 30 s, so the pages never wait for a service
that is down. A `503` (model not loaded) gives the fallback but is not a failure. On any failure,
or when no item is left after the checks, the store shows its fallback (table above). For
suggestion lists it is the best sellers of the confirmed orders, filtered the same way, of the
same subcategory for `similar` and `replace`. The answer says `"fallback": true`, and a fallback
shows no reason, since none would be personal. The contract asks for this fallback rather than
hiding the sections (CONTRACT.md § 3, rules for the site).

**Logs.** A failure logs the type and its cause, never the request: it holds the villager's
preferences.

### Events for the AI (#101)

The AI learns what happens on the site from events (CONTRACT.md § 4). The server writes each one
in `OutboxEvent`, in the same transaction as the action it describes (no action without its
event, no event without its action), then sends them later: an action never waits for the AI.

| Event                                  | Written when                                                                                                                      | Condition                       |
| -------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- | ------------------------------- |
| `order_confirmed`                      | Stripe's webhook confirms the payment                                                                                             | `PERSONALIZATION` consent       |
| `stock_changed`                        | A paid order takes products out of the stock (one per product, never below 0)                                                     | Always: it is about the catalog |
| `cart_item_added`, `cart_item_removed` | The cart changes (`PUT`, `DELETE /cart/items/:id`, `DELETE /cart`, `POST /cart/usual`); the payload holds the difference in units | `PERSONALIZATION` consent       |
| `reco_added_to_cart`                   | A product is added from a recommendation list (`addedFrom`, or the AI's usual cart)                                               | `PERSONALIZATION` consent       |
| `preferences_updated`                  | The declared diets, allergens or favorite categories change; never the display needs                                              | `PERSONALIZATION` consent       |

The consent is read at the time of the action. Each payload is checked with zod before it is
stored (`backend/src/modules/outbox/`). Events are not tied to a visit (`sessionId: null`).

**Sending.** Every 10 s, the server sends the 100 oldest events waiting (`PENDING` or `FAILED`)
to `POST /v1/events`, one batch at a time, and a full batch is followed at once by the next. The
AI's answer sets each one `SENT`, or `REJECTED` with its reason (never sent again). When the
batch is not received (AI down, slow, `503`), the events become `FAILED` with `attempts` and
`lastError`, and the wait doubles after each failure, up to 5 minutes. An event sent again
keeps its `id`, so the AI counts it once. The sender (events and erasures) only runs when
`RECO_API_URL` and `RECO_API_KEY` are set, and logs the cause of a failure, never the events.

**Erasure.** When a villager erases their data (`DELETE /me/data`) or withdraws the
`PERSONALIZATION` consent, the server writes an `ErasureRequest` in the same transaction, and
the sender sends it before the events, at each pass (`DELETE /v1/villagers/{id}`, CONTRACT.md
§ 5). Until the AI confirms, the request keeps the villager's id and is sent again at each pass
(`attempts`); once confirmed it becomes `COMPLETED` and keeps only the pseudonym. A withdrawal
also deletes the villager's events not sent yet; the ones already `SENT` stay on the site for
the back-office, and the AI erases its copy. While an erasure waits, the villager's new events
wait too: sent before it, the erasure would delete them.

**Not done yet.** The events that need the store (`product_viewed`, `search_performed`,
`reco_shown`, `reco_clicked`, `reco_dismissed`) come with the recommendation sections (#39).
`product_upserted` is not sent: no screen changes the catalog, and the AI reads it from the CSV
files.

### Payment (#33)

The store sends `POST /checkout`; the site server checks the cart (stock, products still sold,
at least 50 bells), creates a `PENDING` order and a Stripe Checkout session, and returns its URL.
The villager pays on Stripe's page. Only Stripe's signed webhook confirms the order: it is
checked, stored once (`WebhookEvent`), then the order becomes `CONFIRMED`, the stock goes down
and the cart is emptied, in one transaction. The order page of the store asks for the status
until it changes. Details, sequence diagram and failure cases: [PAYMENT.md](PAYMENT.md).

### Real time (#44)

The site server holds a Socket.IO server on the same port. A connection is accepted with the
same cookie as the API (a villager, or a member of the staff for the back-office). It then
receives `order.confirmed` for its own orders (administrators and store managers: every order),
`stock.updated` after a paid order (administrators and store managers only), and
`state.sync.required` on every connection that could not recover the messages it missed, so it
reads the data again. The back-office's Sales and Stock views listen to it and read themselves
again (`frontend/src/features/backoffice/live-updates.tsx`); the store's pages do not yet (§ Known
limits).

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

    Villager ||--o| Account : "logs in with"
    Account ||--o{ AuthSession : opens

    WebhookEvent {
        string id PK "Stripe event id"
    }
    ErasureRequest {
        string villagerPseudonym "no personal data"
    }
    StaffUser {
        enum role "replaced by Account, removed later"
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

**Accounts.** `Account` holds the login of a villager (role `CUSTOMER`, linked to its `Villager`)
or of a member of Nook's team (roles `ADMIN`, `STORE_MANAGER`, `DATA_STEWARD`,
`PRODUCT_ANALYST`, no villager). The email is stored lowercase and unique; the password only as a
bcrypt hash. `AuthSession` is one login session: the cookie holds a signed JWT that carries its
id, so deleting the row ends the session at once. `StaffUser` is no longer used and will be
removed by a later migration.

**Erasure.** Deleting a `Villager` deletes, by `ON DELETE CASCADE`, their preferences, consents,
cart, sessions and events, and their account with its login sessions. Their orders are kept for accounting (`villagerId` becomes null,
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
- **Outbox table for the AI**: events are written in the same transaction as the action, then
  sent in batches by the server (§ Data flows > Events for the AI), so an AI outage only delays
  them.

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
- The sender runs inside the site server: with several server instances, two of them could send
  the same batch. The AI counts an event once (same `id`), but a single instance is assumed.

**Login: email + password, JWT in a cookie, session in the database.** (Issue #26.)

- A villager signs up and logs in with an email and a password of at least 12 characters, with no
  complexity rule. Villagers of the purchase history get a demo account from the seed
  (`v-0001@nook.test`…, password `SEED_DEMO_PASSWORD`), as do the 4 staff accounts.
- Passwords are hashed with **bcrypt** (cost 12, a random salt stored in the hash) after an
  **HMAC-SHA256 with a server secret** (the pepper, `PASSWORD_PEPPER`), so a copy of the database
  is not enough to test passwords, and bcrypt's 72-byte limit never cuts a password.
- The session cookie (`fs_store`, httpOnly, `SameSite=Lax`, `Secure` in production) holds a
  **JWT** (HS256, library `jose`, audience `store`) with the account id and the id of an
  `AuthSession` row. The server checks the signature, then that the row still exists: logout and
  erasure revoke the session at once. A session lasts 30 days after the last visit (extended at
  most once a day, with a new JWT). The store's own server reads with the browser's cookie and
  sends `X-Session-Renewal: skip`, since a new cookie would never reach the browser from there;
  the browser renews the session itself with `POST /auth/renew`, at most once an hour (#117).
  The back-office will have its own cookie and audience.
- Rights come from the account's **role** (`requireRole`); the store only accepts `CUSTOMER`.
- Writes are refused unless they come from the store's origin (`SITE_ORIGIN`): with
  `SameSite=Lax`, this protects against CSRF. CORS only allows that origin. Sign-up and login are
  limited to 5 attempts per minute per IP address and email, and a wrong email or password give
  the same answer, in the same time.

Alternatives considered and set aside:

- **Villager identifier only, without password** (the team's first plan): simplest for the
  customers, but anyone who knows or guesses an identifier could read a villager's data.
- **A JWT alone, without a database row**: no revocation, so a copied JWT would stay valid until
  it expires, even after logout or erasure.
- **A short JWT + a refresh token**: revocable too, but two cookies, a refresh route and more
  cases to test, for no need at our size.
- **`express-session` with a PostgreSQL store**: its table lives outside Prisma; **Better Auth**:
  its own schema and response format; **Redis** sessions: one more service.

Limits:

- No "forgotten password" and no email check yet.
- Expired sessions are refused but not deleted: a cleanup will be needed if the table grows.
- The attempts limit is kept in the server's memory: it is reset when the server restarts and is
  not shared between several server instances.

**Seed.** `backend/prisma/seed.ts` (logic in `backend/src/seed/`) reads the CSV files with
`csv-parse`, stops if a file or a column is missing, and sets aside a product whose unit cannot
be determined (with the reason in its report) instead of guessing. It is idempotent: a re-run
creates no duplicate and only refreshes catalog fields; stock, preferences and orders already in
the database are never overwritten. In Docker it runs on every start, after the migrations.

## Performance

Measured before and after optimization (#54), on the machines of both teams, with the same
commands on the Docker stack (`docker compose up`, seeded database, trained AI).

### How to measure

| What | Command | Gives |
|---|---|---|
| Each route of the AI, called directly | `cd backend && npm run perf:reco` | p50, p95 and max of each `/v1/recommendations/*` route, 200 calls, 4 at once, after 5 warm-up calls |
| The site API under load, with CPU and RAM | `cd backend && npm run perf:load -- --sessions 200 --concurrency 20 --speed fast --seed 54` | the simulator's summary (p50, p95 of each route, docs/SIMULATOR.md), then the mean and peak CPU and RAM of each container (`docker stats` every 2 s) |
| The main pages | `cd frontend && npm run perf:lighthouse` | Lighthouse performance and accessibility scores, LCP, TBT and CLS of `/`, `/place/market`, a product page and `/cart`, mobile and desktop, median of 3 runs |

`perf:load` needs `SIMULATOR_KEY` in `backend/.env` (docs/SIMULATOR.md); `perf:lighthouse` uses the
Chromium of Playwright (`npx playwright install chromium`). Close other heavy programs first: the
numbers move with the load of the machine.

### Machines

| | Machine 1 (Web) | Machine 2 |
|---|---|---|
| System | Linux, Docker Desktop | TODO |
| CPU / RAM | 16 threads / 14 GiB | TODO |

### Before optimization (2026-12-08, `dev` at `e8ba6e4`)

**AI routes** (ms, `perf:reco`)

| Route | p50 | p95 | Machine 2 p50 | Machine 2 p95 |
|---|---|---|---|---|
| popular | 4.6 | 7.1 | | |
| cold-start | 4.8 | 7.0 | | |
| buy-again | 3.5 | 5.3 | | |
| usual | 3.4 | 4.9 | | |
| for-you | 3.2 | 5.5 | | |
| similar | 14.8 | 26.0 | | |
| replace | 14.5 | 22.7 | | |
| search-rerank | 4.0 | 5.8 | | |

**Site API under load** (ms, `perf:load`, 200 sessions in 14 s, no error): the slowest routes.

| Route | p50 | p95 | Machine 2 p50 | Machine 2 p95 |
|---|---|---|---|---|
| POST /auth/login | 2 863 | 5 453 | | |
| POST /auth/signup | 2 489 | 4 118 | | |
| GET /recommendations/buy-again | 107 | 286 | | |
| GET /recommendations/usual | 106 | 163 | | |
| GET /recommendations/for-you | 103 | 135 | | |
| PUT /cart/items/:id | 81 | 122 | | |
| GET /products | 53 | 95 | | |
| GET /recommendations/popular | 46 | 96 | | |

**Containers during that load** (`perf:load`)

| Container | CPU mean | CPU peak | RAM peak | Machine 2 CPU peak | Machine 2 RAM peak |
|---|---|---|---|---|---|
| db | 141 % | 423 % | 107 MiB | | |
| server | 114 % | 129 % | 174 MiB | | |
| reco | 16 % | 42 % | 239 MiB | | |
| site | 0 % | 0 % | 47 MiB | | |

The simulator calls the site API, not the pages: the store's own server stays idle.

**Pages** (`perf:lighthouse`, performance / accessibility, LCP)

| Page | Mobile | Desktop | Machine 2 mobile | Machine 2 desktop |
|---|---|---|---|---|
| `/` | 92 / 100, 3.3 s | 100 / 100, 0.65 s | | |
| `/place/market` | 91 / 100, 3.5 s | 100 / 100, 0.73 s | | |
| `/product/<id>` | 95 / 100, 2.9 s | 100 / 100, 0.56 s | | |
| `/cart` | 95 / 100, 2.9 s | 100 / 100, 0.62 s | | |

CLS 0 to 0.017, TBT under 90 ms everywhere.

### What the measures show

- **The AI is not the bottleneck**: its models are loaded once at startup, and every route answers
  in under 26 ms at p95. A cache on that side would save little.
- **Login and sign-up block the site server under load.** `bcryptjs` hashes in JavaScript, on
  Node's main thread (cost 12, about a quarter of a second each): 20 logins at once run one after
  the other, and every other request waits behind them.
- **The store's fallback for the recommendations is the costly part**, not the AI: a villager
  without history gets an empty list from the AI, and the site server then ranks its best sellers
  over all the order lines (421 226 rows, about 60 ms each time). That is the 100 ms of
  `buy-again`, `usual` and `for-you`, and the peaks of the database.
- **Pages on mobile**: the island picture is already served as WebP (106 KiB); the LCP of the
  island pages comes mostly from the time before the picture is drawn (load and render delay,
  about 1.1 s and 1.5 s). A lead for the island, not changed here.

### After optimization (2026-12-08)

Two changes, chosen from the measures above:

- **Native bcrypt** (`@node-rs/bcrypt` instead of `bcryptjs`, `src/lib/password.ts`): the hashes
  run on Node's worker threads, so a login no longer blocks the other requests. Same cost (12),
  and the hashes made before stay valid.
- **The best sellers kept a minute** (`src/modules/recommendations/best-sellers.ts`): the ranking
  of all the order lines is computed once a minute and shared; each request only filters it
  (allergens, stock, cart, subcategory). A paid order shows in the fallback within a minute.

**Site API under load** (ms, same command; the accounts of the simulator existed, so no sign-up)

| Route | p50 before | p50 after | p95 before | p95 after |
|---|---|---|---|---|
| POST /auth/login | 2 863 | 504 | 5 453 | 838 |
| GET /recommendations/buy-again | 107 | 54 | 286 | 117 |
| GET /recommendations/usual | 106 | 54 | 163 | 83 |
| GET /recommendations/for-you | 103 | 52 | 135 | 73 |
| GET /recommendations/popular | 46 | 43 | 96 | 76 |
| PUT /cart/items/:id | 81 | 80 | 122 | 103 |

The 200 sessions took 7.7 s instead of 14.0 s.

**Containers** (`perf:load`)

| Container | CPU mean before → after | CPU peak before → after | RAM peak before → after |
|---|---|---|---|
| db | 141 % → 90 % | 423 % → 94 % | 107 → 108 MiB |
| server | 114 % → 130 % | 129 % → 143 % | 174 → 309 MiB |
| reco | 16 % → 23 % | 42 % → 24 % | 239 → 226 MiB |

The database no longer ranks the order lines at every request; the site server does more work
per second (the same sessions in half the time) and holds the native threads and the ranking.

**AI routes**: unchanged (no change on that side); measured again, within 1 ms of the numbers
above.

**Pages** (`perf:lighthouse`, performance / accessibility, LCP): unchanged, as expected (no change
in the store).

| Page | Mobile | Desktop |
|---|---|---|
| `/` | 92 / 100, 3.3 s | 100 / 100, 0.69 s |
| `/place/market` | 91 / 100, 3.5 s | 100 / 100, 0.69 s |
| `/product/<id>` | 96 / 100, 2.8 s | 100 / 100, 0.60 s |
| `/cart` | 96 / 100, 2.7 s | 100 / 100, 0.58 s |

Machine 2: TODO, the same commands before and after (`git checkout e8ba6e4` for before).

## Known limits

| Limit | Consequence | Next step |
|---|---|---|
| The store's pages do not listen to the real-time messages (the back-office does) | The order page asks for the status every 2 s instead (at most 15 times) | Connect the store to Socket.IO |
| The events of the store's browsing (`product_viewed`, `search_performed`, `reco_shown`, `reco_clicked`, `reco_dismissed`) are not sent | The AI learns only from carts, orders and preferences | § Data flows > Events for the AI |
| One site server instance is assumed | The attempts limit and the best sellers cache are in memory; two instances could send the same batch of events | A shared store (PostgreSQL or Redis) before scaling |
| Imported history orders use today's prices | The history's amounts are not the amounts paid | — |
| No "forgotten password", no email check | A villager who forgets their password needs the team | — |
| Expired login sessions are refused but not deleted | The `AuthSession` table grows | A periodic cleanup |
| Performance measured on one machine only | The numbers may differ elsewhere | § Performance, Machine 2 |
