# Interface contract: site ↔ recommendation system

**Version: 1.0.0-draft** — not agreed yet: see § 9 (Open questions) and § 10 (Changelog).

This document is the only agreement between the site (`backend/`, Web team) and the
recommendation system (`AI/`, AI team). Each team builds and tests its side against it, and
against the other team's mock (§ 8). Anything not written here is not part of the agreement.

To change it, follow [CONTRIBUTING.md § Changing the interface contract](CONTRIBUTING.md): issue,
`docs(contract): ...` PR approved by both teams, new version, entry in `DECISIONS.md`.

---

## 1. General rules

### Who calls whom

Only the **site server** talks to the recommendation system. The store (browser) never calls it.

| Call | Direction | § |
|---|---|---|
| Ask for recommendations | site → AI | 3 |
| Send events (catalog, browsing, cart, orders, reactions) | site → AI | 4 |
| Erase a villager | site → AI | 5 |
| Health | site, Docker, back-office → AI | 6 |

There is no call from the AI to the site.

### Transport

- HTTP + JSON (`Content-Type: application/json`, UTF-8).
- Base URL: `RECO_API_URL` (in `backend/.env`, `http://reco:8000` inside Docker).
- Every path starts with `/v1`, the **MAJOR** version of this contract (except `/health`).
- Every call except `/health` sends `Authorization: Bearer <RECO_API_KEY>`. The key is shared by
  both sides through their `.env` files and never committed. A wrong or missing key gets `401`.

### Response format

The same format as the site's own API ([backend/CODING.md § 5](backend/CODING.md)). `code` is
the HTTP status.

```json
{ "success": true, "code": 200, "data": {} }
```

```json
{ "success": false, "code": 400, "message": "Invalid request" }
```

A validation error adds one entry per invalid field:

```json
{
  "success": false,
  "code": 400,
  "message": "Invalid request",
  "errors": [{ "field": "limit", "message": "Must be between 1 and 50" }]
}
```

### Values

| Value | Format | Example |
|---|---|---|
| Product id | `Product.id`, the `id` of the catalog CSV | `"FS-0001"` |
| Villager id | `Villager.id`, the `user_id` of the CSV files | `"V-0001"` |
| Session id | UUID, created by the site | `"6f1c…"` |
| Date and time | ISO 8601, UTC | `"2026-11-25T10:15:00Z"` |
| Price | integer, hundredths of a bell | `1250` (12.50 bells) |
| Allergen | one of the 13 tokens of the catalog: `milk`, `gluten`, `eggs`, `nuts`, `soy`, `fish`, `celery`, `mustard`, `sulphites`, `peanuts`, `sesame`, `crustaceans`, `molluscs` | `"peanuts"` |
| Diet | `vegetarian`, `vegan` or `gluten_free` | `"gluten_free"` |
| Label | lowercase token of the catalog, `_` instead of spaces | `"organic"` |
| Recommendation type | one of the values of § 3 | `"BUY_AGAIN"` |

Unknown fields are ignored by the receiver, so adding an optional field is a MINOR change.

---

## 2. Villager data

### Declared preferences

Only what the villager **declared**. Nothing is inferred (no health inference, ever).

```json
{
  "diets": ["vegetarian"],
  "allergens": ["peanuts", "milk"],
  "favoriteCategoryIds": ["food-bakery"]
}
```

The site sends the preferences **with every recommendation request** (§ 3), so the AI always has
the current ones. They are also sent as a `preferences_updated` event (§ 4) when they change.

The display needs a villager declares (larger text, stronger contrast, larger buttons, one
question per screen) stay in the site and are never sent. When the villager asked for fewer
products, the site asks for them with `limit` (§ 3).

### Consent

The site only sends data linked to a villager when the villager gave the **PERSONALIZATION**
consent:

| | With consent | Without consent |
|---|---|---|
| `villagerId` in requests | yes | `null` |
| Events about the villager (§ 4.2–4.4) | sent | **not sent** |
| Recommendation types | all | only the non-personal ones (§ 3, column "Without consent") |

When a villager withdraws the consent, the site stops sending events and asks the AI to erase the
villager (§ 5).

---

## 3. Recommendation API

One URL per recommendation type. All of them are `POST` (the request holds the preferences).

| Type | Path | Extra fields | Without consent |
|---|---|---|---|
| `POPULAR` | `/v1/recommendations/popular` | — | yes |
| `COLD_START` | `/v1/recommendations/cold-start` | — | yes |
| `BUY_AGAIN` | `/v1/recommendations/buy-again` | — | no |
| `USUAL` | `/v1/recommendations/usual` | — | no |
| `SIMILAR` | `/v1/recommendations/similar` | `productId` | yes |
| `REPLACE` | `/v1/recommendations/replace` | `productId` (the product to replace) | yes |
| `FOR_YOU` | `/v1/recommendations/for-you` | — | no |
| `SEARCH_RERANK` | `/v1/recommendations/search-rerank` | `query`, `productIds` (candidates, up to 100) | yes |

### Request

```json
{
  "villagerId": "V-0001",
  "sessionId": "6f1c2a3e-…",
  "preferences": { "diets": [], "allergens": ["peanuts"], "favoriteCategoryIds": [] },
  "limit": 10,
  "excludeProductIds": ["FS-0042"]
}
```

| Field | Required | Rule |
|---|---|---|
| `villagerId` | yes | `null` without consent, or for a visitor |
| `sessionId` | yes | |
| `preferences` | yes | § 2; empty lists when nothing is declared |
| `limit` | no | 1 to 50, default 10 |
| `excludeProductIds` | no | never returned (for example: already in the cart) |

### Response

```json
{
  "success": true,
  "code": 200,
  "data": {
    "type": "BUY_AGAIN",
    "modelVersion": "buy-again-2026-11-01",
    "items": [
      {
        "productId": "FS-0006",
        "score": 0.77,
        "reasonCode": "FREQUENT",
        "reasonParams": { "count": 9, "orders": 10 },
        "reason": "In 9 of your last 10 orders"
      }
    ],
    "emptyReason": null
  }
}
```

| Field | Required | Rule |
|---|---|---|
| `items[].productId` | yes | |
| `items[].score` | no | Confidence between 0 and 1. For `BUY_AGAIN`, a calibrated probability that the product is in the next order. For `POPULAR`, the purchases of the product divided by those of the first product. For `USUAL`, the share of the villager's orders that contain the product, recent orders weighing more. For `COLD_START`, the popularity plus 0.5 for a product of a favorite category, divided by 1.5. For `FOR_YOU`, the closeness to what the villager buys, 1 for the first product. For `SEARCH_RERANK`, (tier + score in the tier) / 3, the tiers being the villager's products, then `FOR_YOU`, then the best sellers; no score for a product that does not move up |
| `items[].reasonCode` | no | Why this product, as a code of the type (below) |
| `items[].reasonParams` | no | The numbers of the reason (integers), so that the site can write its own text |
| `items[].reason` | no | The reason as a short text in English, ready to show |
| `emptyReason` | no | `null` when `items` is not empty; otherwise why it is empty (below) |

Reason codes of `BUY_AGAIN` and `USUAL`, from the villager's own purchases (the other types add
theirs when they are built):

| `reasonCode` | `reasonParams` | `reason` |
|---|---|---|
| `STREAK` | `orders` | "You bought it in your last 3 orders" |
| `FREQUENT` | `count`, `orders` | "In 8 of your last 10 orders" |
| `REGULAR` | `everyDays`, `daysAgo` | "You buy it about every 2 weeks, last time 15 days ago" |
| `LAST_ORDER` | — | "In your last order" |
| `BOUGHT_BEFORE` | `count` | "You have bought it 4 times" |

Reason codes of `SIMILAR` and `REPLACE`, from facts of the catalog only:

| `reasonCode` | `reasonParams` | `reason` |
|---|---|---|
| `SAME_KIND` | `priceChange` (unit price gap in %, only for the same unit), `nutriScore` and `productNutriScore` (1 = A … 5 = E, only when both are known) | "Same shelf, 43% cheaper, Nutri-Score B, like this product" |

Reason codes of `POPULAR`, from the purchases of every villager (counts only, never who bought):

| `reasonCode` | `reasonParams` | `reason` |
|---|---|---|
| `BEST_SELLER` | `count`, `days` | "Bought 440 times on the island in the last 30 days" |

Reason codes of `COLD_START`: `BEST_SELLER` (above) and

| `reasonCode` | `reasonParams` | `reason` |
|---|---|---|
| `FAVORITE_CATEGORY` | `count`, `days` | "Popular in a category you like: bought 120 times in the last 30 days" |

Reason codes of `FOR_YOU`, from the purchases of other villagers (counts only):

| `reasonCode` | `reasonParams` | `reason` |
|---|---|---|
| `ALSO_BOUGHT` | `villagers` (who bought both) | "Villagers who buy Coral Bay Baguette also buy this" (a product name that names a diet or an allergen is never quoted) |

`SEARCH_RERANK` gives the code of the tier that moved the product up (the codes of `USUAL`,
`ALSO_BOUGHT`, `BEST_SELLER`), and none for a product that did not move.

| `emptyReason` | When |
|---|---|
| `insufficient_history` | Unknown villager, or not enough orders (fewer than 2 for `BUY_AGAIN`, none for `USUAL` and `FOR_YOU`): the site can use cold start |
| `no_eligible_product` | Every candidate was removed by the rules below (allergens, stock, `excludeProductIds`) |
| `not_confident_enough` | Candidates are left, but the AI is not confident enough in any of them |

### Rules for the AI

- **Allergens.** When `preferences.allergens` is not empty, never return a product that contains
  one of them, **nor a product whose allergens are `UNKNOWN`**: an unknown allergen field is never
  safe.
- Never return an out-of-stock product (except as the `productId` of a `REPLACE` request).
- Never return a product of `excludeProductIds`, the same product twice, or more than `limit`
  items. Fewer items, even none, is a valid answer.
- No answer may depend on an inferred health condition. A `reason` comes from the villager's own
  data (orders, declared preferences), from facts of the catalog (shelf, unit price, Nutri-Score,
  nutrition) or from counts of purchases over every villager, and never mentions health, a diet or
  an allergy.
- An unknown `villagerId` is not an error: answer like for a villager without history.

### Rules for the site

- **Timeout: 1 second.** Past it, or on any error, the site uses its fallback.
- **The site checks every item again** before showing it (allergens, stock, product exists), and
  drops the ones that fail.
- **Fallback** (AI slow, down, error, or no item left): the site shows its own best sellers,
  computed from its database, filtered the same way. For `SIMILAR` and `REPLACE`, the best sellers
  of the same subcategory. A fallback shows no personal reason.
- The site shows `reason` as it is, or writes its own text from `reasonCode` and `reasonParams`.
  An unknown `reasonCode` is shown without a reason.
- An empty list is a valid answer: the site uses its fallback, or shows nothing, and may use
  `emptyReason` to choose (for example cold start for `insufficient_history`).
- A suggestion can always be ignored, and nothing is added to the cart without an action from the
  customer.

### Search reranking

`items` holds the products of `productIds`, each once, in a new order. Left out, never moved up: an
unknown product, out of stock, in `excludeProductIds`, or with a declared or `UNKNOWN` allergen.
Without a villager (visitor, no consent) or without history, the site order is kept. The site may
still show the products left out, after the items and with its own checks.

### Errors

| Status | When |
|---|---|
| `400` | Invalid request (with `errors`) |
| `401` | Missing or wrong key |
| `503` | The model is not ready (for example, during training), or the recommendation type is not built yet. For `POST /v1/events`: the AI does not store events yet, so the site keeps them and sends them again later (§ 4.1) |

---

## 4. Events

### 4.1 Sending

The site stores the events first (outbox), then sends them in batches:

```http
POST /v1/events
```

```json
{
  "events": [
    {
      "id": "0b9e…",
      "type": "product_viewed",
      "contractVersion": "1.0.0",
      "occurredAt": "2026-11-25T10:15:00Z",
      "sessionId": "6f1c…",
      "villagerId": "V-0001",
      "simulated": false,
      "payload": { "productId": "FS-0001", "source": "search" }
    }
  ]
}
```

| Field | Rule |
|---|---|
| `id` | UUID, unique: an event received twice is accepted and counted once |
| `type` | one of the types below |
| `contractVersion` | the version the event follows |
| `occurredAt` | when it happened on the site; batches are not sorted |
| `sessionId`, `villagerId` | `null` for catalog events |
| `simulated` | `true` for the traffic simulator: the AI can leave it out of training and evaluation |
| `payload` | depends on the type |

At most **100 events** per call. Response:

```json
{
  "success": true,
  "code": 200,
  "data": {
    "accepted": ["0b9e…"],
    "rejected": [{ "id": "7c2d…", "reason": "unknown type \"product_seen\"" }]
  }
}
```

The site marks accepted events `SENT` and rejected ones `REJECTED` (never sent again). When the
call fails (timeout, `5xx`), the events stay `FAILED` and are sent again later.

### 4.2 Catalog

Not linked to a villager: always sent.

| Type | Payload | When |
|---|---|---|
| `product_upserted` | `{ "product": { "id", "name", "categoryId", "priceCents", "unit", "labels", "allergens", "allergenStatus", "nutriScore" } }` | Product created or changed |
| `stock_changed` | `{ "productId", "quantity" }` | Stock changed (quantity after the change) |

`allergenStatus` is `KNOWN` or `UNKNOWN`. With `UNKNOWN`, `allergens` is empty and means "we do
not know", never "no allergen".

### 4.3 Browsing, cart and orders

Only with the PERSONALIZATION consent.

| Type | Payload |
|---|---|
| `product_viewed` | `{ "productId", "source": "search" \| "category" \| "recommendation" \| "direct" }` |
| `search_performed` | `{ "query", "resultCount" }` |
| `cart_item_added` | `{ "productId", "quantity" }` |
| `cart_item_removed` | `{ "productId", "quantity" }` |
| `order_confirmed` | `{ "orderId", "items": [{ "productId", "quantity", "unitPriceCents" }], "totalCents" }` |
| `preferences_updated` | `{ "preferences" }` (§ 2) |

### 4.4 Reactions to recommendations

Only with the PERSONALIZATION consent. Used to evaluate the recommendations.

| Type | Payload |
|---|---|
| `reco_shown` | `{ "type", "productIds", "fallback": true \| false }` |
| `reco_clicked` | `{ "type", "productId" }` |
| `reco_dismissed` | `{ "type", "productId" }` |
| `reco_added_to_cart` | `{ "type", "productId", "quantity" }` (also sent as `cart_item_added`) |

`type` is the recommendation type of § 3.

### 4.5 What the AI does with the events

- Each event is checked on its own; a wrong one is rejected with its reason: unknown type, missing
  payload field, `villagerId` missing for a type of § 4.3 or § 4.4, villager erased, negative stock.
- `reco_dismissed`: the product is never suggested again to that villager (it stays in their own
  search results).
- `stock_changed`: a product at 0 is left out of every list at once, until a newer event brings it
  back (batches are not sorted: an older event changes nothing).
- The other events are kept for the evaluation and the next trainings. An erasure deletes every
  event of the villager (§ 5).

---

## 5. Erasure

```http
DELETE /v1/villagers/{villagerId}
```

The AI deletes everything it holds about this villager (events, features, history) and answers
once it is done:

```json
{ "success": true, "code": 200, "data": { "villagerId": "V-0001", "erased": true } }
```

- An unknown villager also gets `200`: the call can be repeated safely.
- The site sends it when a villager asks for erasure or withdraws the PERSONALIZATION consent, and
  repeats it until it gets `200` (`ErasureRequest` on the site side).
- After `200`, the AI never uses this villager's data again, including for the next training.

---

## 6. Health

```http
GET /health
```

No key needed. Read by Docker and the back-office.

```json
{
  "success": true,
  "code": 200,
  "data": {
    "contractVersion": "1.0.0",
    "modelVersion": "buy-again-2026-11-01",
    "modelReady": true,
    "models": {
      "BUY_AGAIN": "buy-again-2026-11-01",
      "SIMILAR": "similar-2026-12-03",
      "REPLACE": "similar-2026-12-03"
    }
  }
}
```

| Field | Rule |
|---|---|
| `models` | The version of each recommendation type whose model is loaded. A type that is not listed answers `503` |
| `modelReady` | `true` when at least one model is loaded |
| `modelVersion` | Kept for compatibility: the version of the first type of `models`, `null` when none is loaded. Read `models` instead |

---

## 7. Versions

- The version follows SemVer: **MAJOR** for an incompatible change (new `/v2` path), **MINOR** for
  a backward-compatible addition (new optional field, new event type, new recommendation type),
  **PATCH** for a clarification.
- Every event carries the version it follows (`contractVersion`), and `/health` gives the version
  the AI implements.

---

## 8. Mocks

Each team develops against the other team's mock, which follows this contract exactly:

| Mock | Folder | Owner | Does |
|---|---|---|---|
| Recommendation API | `mocks/reco-mock/` | Web | Answers § 3, § 4.1, § 5 and § 6 with fixed data that follows the rules of § 3 |
| Site | `backend/scripts/site-mock.ts` (`npm run reco:site-mock`) | Web | Sends one event of each type of § 4 (except `product_upserted`: it would change the AI's catalog) and the wrong ones of § 4.5, calls § 3 and § 5 like the site, and checks the answers. Uses the site's own payload schemas |

The recommendation API mock needs no trained model: it answers from fixed rules on the provided
CSV files (real product ids), and takes the events and erasures like § 4.5 and § 5 say. Its
answers are checked against the shapes of this contract before they are sent. To test the site's
fallback (§ 3, Rules for the site), `RECO_MOCK_MODE` makes it slow (`slow`, past the 1 second
timeout), unreachable (`down`: every connection is closed) or failing (`error`: `500`); `ok` by
default. How to start it: README.md § Launch.

When the contract changes, both mocks are updated (CONTRIBUTING.md § 9).

---

## 9. Open questions

To settle before version 1.0.0:

1. **Allergens without consent**: may the site send `preferences.allergens` with
   `villagerId: null`, so that the AI filters for visitors too? (The site filters again in any
   case.)

---

## 10. Changelog

| Version | Date | Change |
|---|---|---|
| 1.0.0-draft | 2026-11-25 | First draft (Web team), to complete with the AI team |
| 1.0.0-draft | 2026-12-03 | Content of a recommendation item (`score`, `reasonCode`, `reasonParams`, `reason`) and `emptyReason` (§ 3, open question 1 settled); closed lists of allergen and diet tokens, `peanuts` in the examples (§ 1, § 2); the other cases of `503` (§ 3). #74 |
| 1.0.0-draft | 2026-12-05 | Reason code `SAME_KIND` of `SIMILAR` and `REPLACE`; a reason may come from facts of the catalog (§ 3); `GET /health` gives the version of each loaded type (`models`), `modelReady` when at least one is loaded (§ 6). #80 |
| 1.0.0-draft | 2026-12-05 | Reason code `BEST_SELLER` of `POPULAR`; `USUAL` gives the reason codes of `BUY_AGAIN`; the meaning of `score` for both, and `insufficient_history` for `USUAL`; a reason may come from counts of purchases over every villager (§ 3). #83 |
| 1.0.0-draft | 2026-12-06 | `score` and reason codes of `COLD_START` (`FAVORITE_CATEGORY`), `FOR_YOU` (`ALSO_BOUGHT`) and `SEARCH_RERANK`; `insufficient_history` for `FOR_YOU`; search reranking leaves the forbidden products out (§ 3); what the AI does with the events (§ 4.5). #90 |
| 1.0.0-draft | 2026-12-07 | The site mock is a backend script of the Web team, `npm run reco:site-mock` (§ 8). #25 |
| 1.0.0-draft | 2026-12-08 | The recommendation API mock: what it answers from and its modes `ok`, `slow`, `down`, `error` (§ 8). No change to the API. #24 |
| 1.0.0-draft | 2026-12-08 | The display needs stay in the site; fewer products are asked with `limit` (§ 2). #48 |
