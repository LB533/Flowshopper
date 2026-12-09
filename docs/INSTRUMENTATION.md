# Instrumentation

What the site records about its own use, how, what happens when a part fails, and what the
back-office computes from it. Who may be recorded is in [PRIVACY.md](PRIVACY.md); the format of
the events sent to the AI is in [CONTRACT.md](../CONTRACT.md) § 4.

## 1. Purposes

| Purpose | Data | Needs |
|---|---|---|
| Recommendations: the AI learns what villagers do | Events for the AI (`OutboxEvent`) | `PERSONALIZATION` consent, except the stock |
| Knowing which store features are used, and whether the suggestions help | Usage events (`AnalyticsEvent`), events for the AI | `ANALYTICS` consent for the usage events |
| Running the store: sales, stock, alerts | Confirmed orders, `Stock`, `StockMovement` | Nothing more: they exist for the sale |
| Telling real traffic from the simulator's | `simulated` on `SiteSession`, `OutboxEvent`, `AnalyticsEvent` | The `X-Simulator-Key` header ([SIMULATOR.md](SIMULATOR.md)) |

Nothing is recorded to profile a villager beyond what they declared and did in the store, and the
usage events are never sent to the AI.

## 2. Event catalog

### Events for the AI

| Event | Written when | Condition |
|---|---|---|
| `order_confirmed` | Stripe's webhook confirms the payment | `PERSONALIZATION` |
| `stock_changed` | A paid order takes products out of the stock, one per product | Always: it is about the catalog |
| `cart_item_added`, `cart_item_removed` | The cart changes (`PUT`, `DELETE /cart/items/:id`, `DELETE /cart`, `POST /cart/usual`), with the difference in units | `PERSONALIZATION` |
| `reco_added_to_cart` | A product is added from a suggestion list (`addedFrom`) or by "Redo my usual cart" | `PERSONALIZATION` |
| `preferences_updated` | The declared diets, allergens or favorite categories change; never the display needs | `PERSONALIZATION` |
| `reco_shown`, `reco_clicked`, `reco_dismissed` | A suggestion list is shown, one of its products opened, or "Not interested" | `PERSONALIZATION` |
| `product_viewed` | A product page is opened, with where from: `search`, `category` (a place of the island), `recommendation`, or `direct` (any other way in) | `PERSONALIZATION` |
| `search_performed` | The search shows results for some words, with how many products it found (changing page is not a new search) | `PERSONALIZATION` |

The last five are sent by the browser in batches to `POST /recommendations/reactions` (up to
20 a call, every 500 ms at most); the product links say where they are with `?from=`. Defined by
the contract but **not sent**: `product_upserted` (no screen changes the catalog; the AI reads it
from the CSV files).

### Usage events

`POST /analytics` takes up to 100 events `{ id, name, feature, props }`. The names used today are
those of the traffic simulator: `feature_used` with `product_search`, `recommendation_list`,
`cart_add`, `redo_usual_cart` or `checkout`. **The store does not send any yet** (§ 6).

## 3. Collection

- **Events for the AI: outbox.** Each event is written in the same transaction as the action
  (no action without its event, no event without its action), checked with zod against the
  contract (`backend/src/modules/outbox/`), then sent later: an action never waits for the AI.
  Every 10 s, the server sends the 100 oldest events waiting to `POST /v1/events`; a full batch is
  followed at once by the next. Each event keeps its `id`: the AI counts it once, even sent twice.
- **Usage events.** The browser opens a session (`POST /analytics/session`: a `SiteSession` with
  the device class only), then sends its events in batches to `POST /analytics`. The server checks
  that the session belongs to the villager and the `ANALYTICS` consent, and stores each event once
  (its `id`).
- **Simulated traffic.** A request with the right `X-Simulator-Key` is marked `simulated` on
  everything it writes; the indicators choose to show or leave it out.
- **Consent read at the time of the action.** Withdrawing `PERSONALIZATION` also deletes the
  villager's events not sent yet.

## 4. Failure behavior

| Failure | What happens | What the villager sees |
|---|---|---|
| The AI is down, slow or answers `503` | The batch becomes `FAILED` with `attempts` and `lastError`; the wait doubles after each failure, up to 5 minutes; nothing is lost | Nothing: the store works the same |
| The AI rejects an event | `REJECTED` with its reason, never sent again | Nothing |
| `RECO_API_URL` or `RECO_API_KEY` is not set | The sender does not run; the events wait in `PENDING` | Nothing |
| An erasure is waiting for the AI | It is sent before the events at each pass; the villager's new events wait behind it | Nothing |
| A usage event without the `ANALYTICS` consent | `403`, nothing stored | Nothing: the store must not send it |
| A usage event with an unknown or foreign session | `401` | Nothing |
| A usage event sent twice | Stored once | Nothing |

The sender logs the cause of a failure, never the events (they may hold preferences).

## 5. Indicators (the 4 views)

The back-office has four views, each with its own role (PRIVACY.md § 4). Their routes are on the
site server, their screens in the store under `/backoffice` (`frontend/src/features/backoffice/`).
Every chart dataset has an equivalent table dataset, both from the same service result, so the
values shown always agree; each screen shows the table under its chart.

### Sales and stock (`STORE_MANAGER`, `ADMIN`)

`GET /backoffice/sales`, `GET /backoffice/stock`, `GET /backoffice/stock/alerts`.

**Sales** are computed from confirmed orders only, the history's and the site's. The period is two
ISO 8601 dates: `from` (included) and `to` (excluded); an order belongs to it by its
`confirmedAt`.

- Units sold, per product: `SUM(OrderItem.quantity)`.
- Revenue, per product: `SUM(OrderItem.quantity × OrderItem.unitPriceCents)`, in hundredths of a
  bell, never in floating point.
- Best sellers: by units sold, descending; products without sales in the period left out; ties by
  name.
- Worst sellers: active products by units sold, ascending; products without sales included; ties
  by name.
- Totals: units sold and revenue of every confirmed line of the period.

The simulator never confirms an order (it never pays), so the sales hold no simulated traffic.

**Stock** is read from `Stock`: the level is `Stock.quantity`, the alert threshold
`Stock.alertThreshold`. A product is in alert when `quantity <= alertThreshold`:

- `MISSING_STOCK`: the product has no stock row;
- `OUT_OF_STOCK`: the quantity is 0 or lower;
- `LOW_STOCK`: the quantity is positive but at or below the threshold.

### Villager data (`DATA_STEWARD`, `ADMIN`)

`GET /backoffice-data/customers` (search by pseudonym) and
`GET /backoffice-data/customers/:pseudonym`: the villager's declared preferences, consent
history and purchases, found by pseudonym, without the account (no email) and without the
villager id.

### Data flow (`DATA_STEWARD`, `ADMIN`)

`GET /backoffice-data/flow?simulated=false` (the default; `true` for the simulator's events): what
was sent to the AI, and what is waiting or failed, from `OutboxEvent` (counts by status and by
type, the 20 latest failed or refused events with their attempts and cause, the date of the oldest
event not sent yet), and the erasures by status from `ErasureRequest`. Never a villager id nor an
event's content.

### Recommendations and usage (`PRODUCT_ANALYST`, `ADMIN`)

`GET /backoffice-data/usage?simulated=false` (the default; `true` for the simulator's visits): the
number of usage events per feature and name. The use of each suggestion type can be read from
`CartItem.addedFrom` and the `reco_added_to_cart` events (`OutboxEvent.recoFeature`), which are
indexed for it.

## 6. Decisions taken from the data

**From the measures (#54).** The load measures showed that login blocked the site server and
that the store's own best sellers cost more than the AI. Two changes followed: native bcrypt, and
the best sellers kept a minute. Login p95 went from 5.4 s to 0.8 s under load
([ARCHITECTURE.md](ARCHITECTURE.md) § Performance).

**From real sessions (#53): not taken yet.** It needs, first, the store sending its usage
events (the `ANALYTICS` consent can be given on `/account` since #43): today only the simulator
records usage. The browsing events for the AI are sent (§ 2).

Then real sessions, read with `simulated=false`, and the decision written here and in
DECISIONS.md.
