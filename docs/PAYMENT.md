# Payment

How the store takes payments: provider, flow, webhooks and how to test them. Everything below is
true on the product today; what is not built yet is marked **Not built yet**.

Code: `backend/src/modules/payment/` · Decision: [DECISIONS.md](../DECISIONS.md), 2026-11-27 ·
Issue: #33.

## Provider and test mode

**Stripe, in test mode only.** No real money moves, ever.

- The server refuses to start unless `STRIPE_SECRET_KEY` starts with `sk_test_`
  (`backend/src/config/env.ts`). A live key (`sk_live_`) cannot be used by mistake.
- Payment happens on **Stripe Checkout**, the page hosted by Stripe. Card numbers never reach our
  server, our database or our logs.
- SDK: `stripe` 23.2.0 (`backend/src/lib/stripe.ts`, one client per process). The API version is
  the one pinned by the SDK (`2026-11-18.endive`); changing it means upgrading the SDK.

### Why Stripe

Stancer, a French provider (Iliad group), was studied. It has a test mode, test cards, a hosted
page and signed webhooks, but it was set aside for its development cost:

- no CLI to receive webhooks locally: every developer would need a public HTTPS tunnel and to
  register its URL;
- no official Node.js SDK: the client and the signature check would be ours to write and test;
- no short expiry of an unpaid checkout: the server would have to cancel old orders itself.

### Currency

Prices are stored in hundredths of a bell (`Product.priceCents`), and Stripe has no bell. The
store keeps showing bells; **100 bells are charged as 1 euro** (currency `eur`): a price in bells
is the amount in euro cents, so a baguette of 173 bells is charged 1.73 euro
(`toEuroCents` in `checkout.service.ts`). Until 2026-12-08, 1 bell was charged as 1 euro, which
made the same baguette cost 173 euro.

Stripe's smallest charge in euro is 0.50 euro, so **the minimum order is 50 bells**: under it,
`POST /checkout` answers 409 "The minimum order is 50 bells" without calling Stripe, and the cart
says so instead of showing "Pay". The order and its payment keep their amounts in hundredths of a
bell, like the catalog.

### Personal data

Only the order id is sent to Stripe (`client_reference_id` and `metadata.orderId`): no name, no
email, no villager id. Stripe Checkout asks the payer for an email itself; in test mode, any
address works. See also `docs/PRIVACY.md`.

### Configuration

| Variable | Where it comes from |
|---|---|
| `STRIPE_SECRET_KEY` | Stripe dashboard in test mode, Developers > API keys > Secret key (`sk_test_...`, not the publishable `pk_test_...`) |
| `STRIPE_WEBHOOK_SECRET` | Printed by the Stripe CLI (§ Local testing). It stays the same for a given key |

Both are required in `backend/.env`: without them, the server does not start.

## Payment flow

An order is confirmed **only** by Stripe's webhook, never by the customer's browser coming back
from the payment page.

```mermaid
sequenceDiagram
    autonumber
    actor V as Villager
    participant S as Store
    participant API as Site server
    participant DB as PostgreSQL
    participant ST as Stripe

    V->>S: Pay the cart
    S->>API: POST /checkout
    API->>DB: Read the cart, then prices, active flag and stock
    API->>ST: Create Checkout session (prices from DB, order id only)
    ST-->>API: Session id + payment page URL
    API->>DB: Order PENDING + lines + Payment PENDING (one transaction)
    API-->>S: Payment page URL
    S->>ST: Redirect the villager
    V->>ST: Pay with a card
    ST->>API: Webhook checkout.session.completed (signed)
    API->>API: Check the signature
    API->>DB: One transaction: store event id, order CONFIRMED,<br/>payment SUCCEEDED, stock decremented,<br/>paid products out of the cart
    API-->>ST: 200
    ST-->>V: Redirect to /orders/{id}
```

1. **Checkout** (`POST /checkout`, logged-in villagers only): the server reads the villager's cart
   (`checkoutCart`). An empty cart, or one with a line that cannot be ordered (product inactive,
   not enough stock), gives 409 before Stripe is called. The cart is **not** emptied yet: if the
   villager gives up the payment, they find it as it was. The response is
   `201 { orderId, checkoutUrl }`; the store redirects to `checkoutUrl`.
   Then `createCheckout` (`checkout.service.ts`) reads each product's price,
   `active` flag and stock from the database; the browser's prices are never trusted. An unknown
   or inactive product gives 404 and a quantity above the stock gives 409, before Stripe is
   called. The order id is generated first, the Stripe session is opened, then the order, its
   lines and its payment are stored in one transaction. If Stripe fails, nothing is stored (502).
   The session expires after 30 minutes.
2. **Stock is not reserved** at checkout: it is taken out only when the order is confirmed.
3. **Confirmation** (`confirmOrder`): see § Webhooks handled. In the same transaction, the paid
   products are taken out of the villager's cart; a product added since the checkout stays.
4. **Double click on "Pay"**: two `PENDING` orders and two Stripe sessions are created. Only one
   can be paid; the other expires after 30 minutes without touching the stock. The store disables
   the button after the first click.

Order and payment statuses:

| Event | `Order.status` | `Payment.status` | Stock |
|---|---|---|---|
| Checkout opened | `PENDING` | `PENDING` | unchanged |
| Paid | `CONFIRMED` (+ `confirmedAt`) | `SUCCEEDED` (+ `paymentIntentId`) | decremented, one `StockMovement` `ORDER` per line |
| Checkout abandoned (expired) | `EXPIRED` | `EXPIRED` | unchanged |
| Delayed payment failed | `CANCELLED` | `FAILED` | unchanged |

### Code map

| File | Role |
|---|---|
| `lib/stripe.ts` | The Stripe client |
| `modules/payment/stripe.routes.ts` | `POST /stripe/webhook`, with the raw body |
| `modules/payment/stripe.controller.ts` | Checks the signature, handles the event, answers 200 |
| `modules/payment/stripe.service.ts` | Signature check, exactly-once processing, event → order action |
| `modules/payment/checkout.routes.ts`, `checkout.controller.ts` | `POST /checkout` |
| `modules/payment/checkout.service.ts` | `checkoutCart`, `createCheckout`, `confirmOrder`, `closeUnpaidOrder` (knows no Stripe event) |
| `modules/cart/cart.service.ts` | `getCart` (read by the checkout), `removeOrderedFromCart` (called on confirmation) |
| `modules/orders/orders.routes.ts`, `orders.service.ts` | `GET /orders/{id}`: one order of the villager, for the order page |
| `modules/payment/checkout.schemas.ts` | Order lines: 1 to 50 products, each once, quantity 1 to 99 |
| `scripts/try-checkout.ts` | Development only: opens a checkout without going through the cart |

### In the store

- **"Pay"** on `/cart` (`frontend/src/features/checkout/pay-button.tsx`), for a villager whose
  cart can be ordered: `POST /checkout`, then the browser goes to `checkoutUrl`. The button stays
  busy after the first click; an error is said under it (session ended, cart changed, server
  unreachable, payment unavailable).
- **Order page** `/orders/{id}` (`order-page.tsx`), where Stripe sends the villager back: it shows
  the status read from the server (`GET /orders/{id}`), never assumes the payment succeeded. While
  the order is `PENDING` it reads it again every 2 s, 15 times, then says the order will appear
  in the account. `CANCELLED` and `EXPIRED` say nothing was charged and lead back to the cart.
  Another villager's order and an unknown one are "not found" alike.
- **Real-time message and events for the AI**: on confirmation, `order_confirmed` and
  `stock_changed` go to the outbox in the webhook's transaction, and the Socket.IO messages are
  published after it commits. The store does not listen to them yet.

### Not built yet

- **Refunds**: none automatic (see § Failure cases, oversold product).

## Webhooks handled

Route: `POST /stripe/webhook`. The Stripe CLI forwards only these four events
(`docker-compose.yml`, service `stripe-cli`):

| Event | When | What the server does |
|---|---|---|
| `checkout.session.completed` | The villager finished the payment page | If `payment_status` is `paid`: confirms the order. Otherwise (delayed method), nothing yet |
| `checkout.session.async_payment_succeeded` | A delayed payment went through | Confirms the order |
| `checkout.session.async_payment_failed` | A delayed payment failed | Order `CANCELLED`, payment `FAILED`, stock unchanged |
| `checkout.session.expired` | 30 minutes without payment | Order `EXPIRED`, payment `EXPIRED`, stock unchanged |

- The order is found by its `Payment.checkoutSessionId`, our own link, not by Stripe's metadata.
- A status only moves from `PENDING`: an order already confirmed is never expired or cancelled,
  and an order already closed is never confirmed.
- Any other event is stored, logged as "Stripe event not handled" and answered 200.
- Every processed event is logged once committed: "Stripe event processed", with `eventId`,
  `type` and `orderId`.

## Signature verification

Anyone can send a request to `/stripe/webhook`; only Stripe's signature makes it trusted.

1. The route reads the **raw body** (`express.raw`): the signature is computed on the exact bytes,
   so the route is mounted before `express.json()` in `app.ts`.
2. It is also mounted before the origin check (`checkOrigin`): Stripe sends no `Origin` header,
   so that check would refuse it with 403. The signature replaces it.
3. `stripe.webhooks.constructEvent(rawBody, Stripe-Signature header, STRIPE_WEBHOOK_SECRET)`
   checks the HMAC-SHA256 and refuses a timestamp older than 5 minutes (replay).
4. A missing or invalid signature answers **400 "Invalid webhook signature"**, and nothing is
   processed or stored.

Tests: `stripe.int.test.ts` signs events locally with the test secret
(`generateTestHeaderString`), and checks a wrong secret and a missing header.

## Duplicate events

Stripe may send the same event more than once, even at the same time.

- `WebhookEvent.id` is the Stripe event id (`evt_...`) as **primary key**.
- `handleStripeEvent` inserts it **in the same transaction** as the processing. A second delivery
  fails on the primary key (Prisma `P2002`): it is logged as "Stripe event already processed",
  answered 200, and nothing is applied twice.
- Two deliveries at the same time: PostgreSQL makes the second insert wait for the first
  transaction, then fail. Never processed twice.
- If the processing fails, the whole transaction is rolled back, the event id included: Stripe
  sends the event again later and it is processed then.

Tests: an event received twice, an event delivered twice at the same time, a payment event
received twice (stock decremented once). Checked on the product on 2026-11-30 with
`stripe events resend`: "already processed", stock unchanged.

## Failure cases

| Case | What happens |
|---|---|
| Stripe is down when opening the checkout | 502 "Payment is unavailable, please try again later"; no order stored |
| Product unknown or inactive | 404 "Product not available"; Stripe not called |
| Quantity above the stock | 409 "Not enough stock for {name}"; Stripe not called |
| Empty cart, or a line that cannot be ordered | 409 "Your cart is empty" or "Some products in your cart cannot be ordered"; Stripe not called |
| Card refused | Stripe Checkout shows the error and the villager may try another card: no event. If they give up, the session expires after 30 minutes: order `EXPIRED` |
| Checkout abandoned | `checkout.session.expired` after 30 minutes: order `EXPIRED`, stock unchanged |
| Delayed payment (bank transfer…) fails | `checkout.session.async_payment_failed`: order `CANCELLED`, stock unchanged |
| Product sold out between checkout and payment | The villager has paid: the order is **confirmed anyway**, the stock goes below zero and "Product oversold" is logged. To refund by hand from the Stripe dashboard |
| Webhook with an invalid signature | 400, nothing processed |
| Paid session with no order (e.g. the database failed after Stripe) | Logged "Paid checkout session has no order", answered 200. The Stripe session exists without an order: to refund by hand |
| Processing fails (database error) | 500, everything rolled back. Stripe sends the event again: 3 times over a few hours in test mode (up to 3 days in live mode) |
| Server down when Stripe sends the webhook | Same retries as above. With the CLI, events sent while it is stopped are not forwarded: use `stripe events resend` |

## Local testing

### Automated tests

From `backend/`, with the test database (`docker compose --profile test up -d db-test`):

```bash
npm test                    # unit: order line schema
npm run test:integration    # webhook, signature, duplicates, checkout, confirmation, expiry
```

Stripe is outside the project: the tests never call it. Webhooks are signed locally, and only
`stripe.checkout.sessions.create` is mocked.

### A real test payment

The Stripe CLI receives Stripe's webhooks and forwards them to the server
(`docker-compose.yml`, service `stripe-cli`, profile `stripe`). From the repository root:

1. Put the test secret key in `backend/.env` (`STRIPE_SECRET_KEY=sk_test_...`).
2. Get the webhook secret and put it in `STRIPE_WEBHOOK_SECRET`:
   ```bash
   docker compose run --rm --no-deps --entrypoint sh stripe-cli \
     -c 'stripe listen --api-key "$STRIPE_SECRET_KEY" --print-secret'
   ```
3. Start the server, then the CLI in another terminal:
   ```bash
   docker compose up --no-build --scale reco=0 server
   docker compose --profile stripe up stripe-cli    # wait for "Ready!"
   ```
4. Open a checkout and pay with `4242 4242 4242 4242`, any future date, any CVC:
   ```bash
   cd backend && npm run payment:try
   ```
5. Check: the CLI shows `checkout.session.completed` then `[200]`; the server logs
   "Stripe event processed"; the order is `CONFIRMED`:
   ```bash
   docker compose exec db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c \
     "SELECT id, status FROM \"Order\" ORDER BY \"createdAt\" DESC LIMIT 1"'
   ```

Other cases:

| To test | How |
|---|---|
| Duplicate event | `docker compose run --rm --no-deps --entrypoint sh stripe-cli -c 'stripe events resend evt_... --api-key "$STRIPE_SECRET_KEY"'`: the server logs "already processed" |
| Expiry | Open a checkout without paying, then `stripe checkout sessions expire cs_test_...` (same `docker compose run` form) |
| Refused card | `4000 0000 0000 0002`: the page shows the error, no event |
| 3D Secure | `4000 0025 0000 3155`: Stripe shows a test authentication page |

More test cards: <https://docs.stripe.com/testing>.

### Pitfalls met

- **Port 5432 already used** (a PostgreSQL installed on the machine): publish the database on
  another port, `POSTGRES_PORT=5433 docker compose up ...`, and set `DATABASE_PORT=5433`.
- **`reco` image cannot be built** (`AI/` has no code yet): add `--no-build` once the other
  images are built.
- **"You have not configured API keys yet"** from the CLI: `STRIPE_SECRET_KEY` is empty, or
  `backend/.env` is not saved.
- **"must specify events to forward"**: the CLI needs `--events` (already set in compose).
- **DNS errors from Docker** ("server misbehaving", "no such host"): the network, not the
  project. Retry, or install the Stripe CLI on the machine and run
  `stripe listen --api-key "$STRIPE_SECRET_KEY" --events checkout.session.completed,checkout.session.async_payment_succeeded,checkout.session.async_payment_failed,checkout.session.expired --forward-to localhost:4000/stripe/webhook`.
- **The Stripe Workbench shows no events**: it lists deliveries to registered endpoints only; the
  CLI's deliveries are in the CLI's output.
- **The order page stays on "being checked"**: the webhook did not reach the server. Check that
  `stripe listen` is running and that `STRIPE_WEBHOOK_SECRET` is the secret it printed.
