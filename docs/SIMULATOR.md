# Traffic simulator

The simulator fills the store with simulated visits: villagers who log in, search, read the
suggestions and fill their cart, through the site server's routes, like the store does. Its
traffic is marked `simulated`, so the back-office can show it or leave it out, and the AI can
leave it out of its training (CONTRACT.md § 4.1). It also checks, on every list it reads, that no
villager is shown a product they declared an allergen for, and it times every route for the
performance measures (#54).

Code: `backend/scripts/simulator/`. Issue: #49.

## Launch

The stack must be running (`docker compose up -d`), and `backend/.env` must hold a
`SIMULATOR_KEY` of at least 32 characters (`openssl rand -hex 32`): the server marks the requests
that send it, and the simulator derives the passwords of its accounts from it. After adding the
key, rebuild the server (`docker compose up -d --build server`).

```bash
cd backend
npm run simulate                                     # 20 visits at a person's pace
npm run simulate -- --sessions 200 --speed fast      # load, for the performance measures
npm run simulate -- --seed 322504                    # the same visits as a previous run
```

| Option | Default | Meaning |
|---|---|---|
| `--sessions` | 20 | Visits to run |
| `--villagers` | 20 | Simulated accounts used in turn |
| `--concurrency` | 5 | Visits at the same time |
| `--profiles` | `resetti,gulliver,villager` | Profiles to draw from |
| `--speed` | `real` | `real`: 1 to 5 s between two actions; `fast`: no pause |
| `--checkout` | off | Starts the payment at the end of the visits that buy (calls Stripe's test API on the Internet, creates `PENDING` orders) |
| `--seed` | drawn | Printed in the summary: the same seed gives the same profiles and choices |

`SERVER_URL` (default `http://localhost:4000`) and `SITE_ORIGIN` (default
`http://localhost:3000`) point it to another stack.

## Villagers

The accounts `sim-0001@simulator.test`, `sim-0002@…` are created by the sign-up on the first run,
then reused: each one logs in once per run (the login allows 5 tries a minute per email). They are
real villagers in the database, recognized by their `@simulator.test` domain. The villagers of the
CSV files are never used: they are the AI's training data.

Each account declares its constraints once, at its creation, from a seeded draw: `sim-0007`
always declares the same ones.

| Share | Declared (`PUT /me/preferences`) |
|---|---|
| ~30 % | Nothing |
| ~40 % | 1 or 2 allergens among the 13 of the contract |
| ~20 % | A diet, sometimes with an allergen |
| ~10 % | 2 favorite categories |

~80 % of the accounts give the `PERSONALIZATION` and `ANALYTICS` consents. The others refuse: the
store answers them alone, without the AI, and still filters their allergens.

## Profiles

Each visit draws a profile, and opens its own analytics session.

| Profile | Visit |
|---|---|
| Resetti, in a hurry | Redoes the usual cart; without a previous order, adds 2 or 3 best sellers. Then the cart (and the payment with `--checkout`) |
| Gulliver, the regular | Reads `buy-again` and `usual`, adds 3 to 5 of their products (the best sellers when both are empty), then the cart (and the payment) |
| Villager, the explorer | 2 or 3 searches, 2 product pages with their `similar` and `replace` products, `popular` and `for-you`, adds one product, adds and removes another |

Every addition says the list it came from (`addedFrom`), so the recommendation indicators of the
back-office fill up too. With the `ANALYTICS` consent, each action sends a `feature_used` event:
`product_search`, `recommendation_list`, `cart_add`, `redo_usual_cart`, `checkout`. These names
are the simulator's own until the store sends its analytics: they will then follow the store's.

## Marking and filtering

Every request sends `X-Simulator-Key`. When it matches `SIMULATOR_KEY`, the server marks what the
request writes:

| Row | Where it is read |
|---|---|
| `SiteSession.simulated`, `AnalyticsEvent.simulated` | Back-office, usage report: `GET /backoffice-data/usage?simulated=true` shows the simulated visits, `false` (the default) the real ones |
| `OutboxEvent.simulated` | Sent to the AI as `simulated: true`, which it can leave out of its training and evaluation |

Without `SIMULATOR_KEY` on the server (production), the header is ignored: nothing can be marked
simulated. A real request never writes into a simulated session, and the other way round.

## Summary

At the end, the simulator prints the visits per profile, the seed, and one line per route: calls,
p50 and p95 in milliseconds, and errors. A 401 at login (account still to create) and a 404 on the
usual cart (no order yet) are normal answers, not errors. Then the allergen check: every product
shown against a declared allergen, or a product whose allergens are unknown shown to a villager
who declared one, is listed with the villager, the list and the product. The command ends with
code 1 when a visit failed or a product was shown against an allergen.

```
10 sessions (resetti 5, gulliver 2, villager 3) in 2.5 s, seed 322504
Route                                  calls  p50 ms  p95 ms  errors
GET /products                              7      21      25       0
GET /recommendations/for-you               3      61      85       0
POST /auth/login                          10     783    1953       0
…
✓ no product shown against a declared allergen
```

## Limits

- The simulated accounts never pay: Stripe confirms a payment through its webhook, which a
  script cannot trigger. They never have a usual cart, and their `buy-again` always comes from
  the fallback. These two journeys are only tested with real orders.
- The searches send `withoutAllergens` with the declared allergens, like the store's search bar
  must do (#108): the server only filters the search on this parameter.
- Real-time connections (Socket.IO, #44) are not simulated yet.
