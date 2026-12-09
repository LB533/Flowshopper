# Decisions

Decisions taken by both teams (AI and Web), newest first. Every question that both teams must
settle ends with an entry here. See [CONTRIBUTING.md](CONTRIBUTING.md).

Each entry has: Date and title, Context, Positions, Decision, Impact, Contract change.

---

## 2026-12-09 — A guide of the store in five steps

**Context.** A first-time villager has no explanation of how the island works: houses as aisles,
the round menu, the cart, the payment, the preferences.

**Positions.** No other position was recorded.

**Decision.** A page `/guide`, "How it works", in five steps (the island, the search, the cart,
the payment, the preferences), reached from "How it works" in the round menu of every page. A
page rather than a pop-up at the first visit: it never covers the island, and stays reachable.

**Impact.** Web: `frontend/src/app/(site)/guide/page.tsx`, `site-menu.tsx`. Change its text when
one of those journeys changes.

**Contract change.** None.

---

## 2026-12-09 — Store and place names

**Context.** The store showed placeholders since the island's mockups: `[STORE NAME]`, the place
names `Category 1` to `Category 3`, bracketed welcome texts, and `[X] € / kg` on the market's
chalkboard. The release needs real names.

**Positions.** Web team: Philippe chose the store's name and asked for names of the places.

**Decision.** The store is **Nook's Island** (`frontend/src/lib/store-name.ts`, the only place it
is written). The places, by what they sell: Cradle & Paw (baby care and pets), The Pantry House
(bakery, dairy, frozen, meat and fish, pantry), Orchard Market (fruit and vegetables), Driftwood
Home (household and personal care), Ember Campfire (snacks, sweets, drinks), and Our story. Each
welcome text says only what the place holds: no deal, no delivery, nothing the store does not do.
The chalkboard says "Prices in bells". Names were kept short enough for their label on a phone.

**Impact.** `places.ts`, every page header, the page titles, the island and catalog e2e tests.
The slugs (`/place/category-1`…) do not change, so links keep working.

**Contract change.** None.

---

## 2026-12-08 — Suggestions in the store: the "For you" page, "Don't forget…" and the product page

**Context.** Issue #39 asks the store to show the AI's lists (CONTRACT.md § 3) with their
reasons, to let the villager add them to the cart or say they are not interested, and to send
these reactions to the AI (§ 4.4). The island kit draws none of it. Choices made by the store
owner on 2026-12-08.

**Positions.**

- Web team: proposes the points below with the #39 PR.
- AI team: not concerned beyond the contract: the events are the ones of § 4.4, and
  `reco_added_to_cart` still comes from the cart (`addedFrom`).

**Decision.**

1. A "For you" page (`/for-you`, island look, linked from the round menu and the island bar):
   "Your usual products", "Picked for you", "To get you started" (only without orders) and
   "Popular on the island". A visitor gets the popular products and a link to log in.
2. A "Don't forget…" card over the island for a logged-in villager: 3 products to buy again,
   each with "Add", and "Add all". Nothing goes in the cart without a click. Closed, it stays
   closed until the tab is closed (a reminder, not a nag). On a phone it opens folded (its title
   and count) so that it does not hide the island; a tap unfolds it.
3. Under a product: "Replace with…" when the villager cannot take it (out of stock, a declared
   allergen, or unknown allergens while they declared some), otherwise "You might also like…".
4. A personal list that is only the store's best sellers (`fallback` on a personal type) is not
   shown: it would claim to be personal. A list that fails or is empty is simply absent, never an
   error on the page; the product page never waits for its suggestions.
5. Each product shows the reason the AI gave, as text (never an icon alone). "Not interested"
   hides it at once (kept on the device) and sends `reco_dismissed`; the AI stops suggesting it.
6. The browser sends `reco_shown`, `reco_clicked` and `reco_dismissed` in batches to a new site
   server route, `POST /recommendations/reactions` (202, logged-in or not); the site server keeps
   them in the outbox only with the PERSONALIZATION consent, like the other villager events.

**Impact.** New `frontend/src/features/recommendations/` and route `/for-you`; the round menu,
the island bar, the island and the product page get the suggestions. Backend: the reactions route
and the three payloads in the outbox. The e2e stand-in answers the lists, with an account whose
AI is down and one whose site server fails.

**Contract change.** None.

---

## 2026-12-08 — Comparing products: chosen on the cards, kept in the browser

**Context.** Issue #30 asks for a side-by-side comparison of 2 or 3 products (price, unit price,
Nutri-Score, allergens), usable without the recommendations, on a phone too.

**Positions.**
- A "Compare" button on the product page only: one product at a time, many back and forth.
- A toggle on every product card, and a page that reads the chosen products.

**Decision.**
1. "Compare" on the cards of the places and of the search (`aria-pressed`), not on the product
   page. Out-of-stock products have no button, like "Add".
2. 3 products at most; a fourth is refused with a sentence saying why.
3. The choice stays in this browser (`localStorage`), never on the site server: it works for a
   visitor, and nothing personal is stored.
4. `/compare?ids=a,b,c` reads each product from the catalog and shows a data table (caption,
   column and row headers) with price, quantity, price per unit, Nutri-Score, allergens, stock and
   "Add". On a narrow screen the table scrolls sideways inside its box, never the page.
5. Under the list, kept in sight, one line says how many are chosen and links to the comparison
   from 2.

**Impact.** Web only: `frontend/src/features/compare/`, `app/(compare)/compare/`, the product
card, the places and the search results.

**Contract change.** None.

---

## 2026-12-08 — Paying from the store: a "Pay" button and an order page that waits

**Context.** Issue #33: the site server opened Stripe test checkouts and confirmed the orders by
webhook (#64), but the store had no button to pay and Stripe sent the villager back to
`/orders/{id}`, a page that did not exist.

**Positions.**
- Bells or euros: convert the whole store to euros, show euros only, or keep the bells of the
  catalog and fix only the amount charged.
- Confirm the order on the page Stripe sends back to: simple, but the page would say "paid" before
  the webhook, and DECISIONS "Payment provider" says only the webhook confirms an order.
- Read the order from the site server and wait for the webhook on the page.

**Decision.**
1. "Pay <total>" on `/cart`, only when the cart can be ordered; it is the main button of the page
   ("Redo my usual cart" becomes a secondary one once the cart has products).
2. A new route `GET /orders/{id}` gives one order of the logged-in villager. Another villager's
   order and an unknown one are both 404.
3. `/orders/{id}` shows what the server says. While the order is `PENDING`, it reads it again every
   2 s, 15 times, and says so; then it says the order will appear in the account. A failed or
   abandoned payment says nothing was charged and leads back to the cart.
4. Without the Stripe CLI, a webhook can be tried locally by signing the event with
   `STRIPE_WEBHOOK_SECRET`, like the integration tests.
5. The store keeps showing bells, the unit of the provided catalog (`price_bells`). **100 bells
   are charged as 1 euro** instead of 1 bell as 1 euro (entry "Payment provider", point 4): the
   catalog's prices read as euro cents (a baguette of 173 bells is 1.73 euro, not 173 euro).
   Choice of the store owner on 2026-12-08.
6. Stripe's smallest charge is 0.50 euro: the minimum order is 50 bells. Under it, the cart says so
   instead of showing "Pay", and `POST /checkout` answers 409.

**Impact.** Web: `frontend/src/features/checkout/`, `app/(cart)/orders/[id]/`, the e2e stand-in
answers `POST /checkout` and `GET /orders/{id}`; `backend/src/modules/orders/`, the amount sent
to Stripe (`checkout.service.ts`) and the simulator's `--checkout`; docs/PAYMENT.md § Currency and
§ In the store.

**Contract change.** None.

---

## 2026-12-08 — Profile page: only what the site server holds

**Context.** The island kit gained a profile page (SPEC § 8 ter, mockup `profil.dc.html`, kept
outside of Git): a passport, tabs, figures, a logbook, a residence stamp and a referral card. Most
of it has no data on the site server: loyalty points and tier, vouchers, referral code, loyalty
card number, photo, first name, island name, lucky fruit, town, birthday, a written presentation,
favourites. Choices made by the store owner on 2026-12-08.

**Positions.**

- Web team: proposes the points below with the profile PR.
- AI team: not concerned (store front only).

**Decision.**

1. Like the login pages, only what works: the page `/account` shows what `GET /me/data` gives,
   the email, the day of arrival, the orders and the declared preferences. Everything else of
   the kit waits for the server, without placeholders.
2. The passport keeps the kit's banner, darkened for white text at 7:1 (green to a deep sea
   blue), and its original fox, without the photo button; its title is "Your passport".
3. Three tabs, as links in the address (`?tab=orders`, `?tab=settings`) so that they work without
   JavaScript and Back keeps them: "Overview & passport", "Your orders", "Settings". No
   "Favourites" until the server has them.
4. The overview: three figures (days on the island, paid orders, items bought: only the paid
   orders count), the logbook (the latest orders with their status, and the arrival), and the
   residence stamp (arrival, declared diet and allergies, the stamp with `[STORE NAME]` and
   Lilou's word). No referral card.
5. "Settings" sums up the preferences and leads to `/account/preferences` (#32), which stays the
   only page that changes them.
6. English texts and the route `/account`, like `/login`; the round menu gets "Your account".

**Impact.** Web only: `features/profile/`, `app/(account)/account/page.tsx`, the e2e stand-in
answers `GET /me/data`.

**Contract change.** None.

---

## 2026-12-08 — The recommendation API mock: rules on the provided data, four modes

**Context.** Issue #24 asks for the mock of CONTRACT.md § 8 (`mocks/reco-mock/`, Web team): the
contract's routes and answers with real product ids, the errors, and modes to test the site's
fallback. The issue names the errors `NOT_ENOUGH_HISTORY` and `UNKNOWN_VILLAGER`; the contract has
since settled them as `emptyReason: "insufficient_history"`, and an unknown villager is not an
error (§ 3).

**Positions.**

- Web team: proposes the points below with the #24 PR.
- AI team: concerned by the § 8 paragraph only; no change to the API.

**Decision.**

1. A small Node server in TypeScript (Node 24 runs it without a build), with zod for the shapes
   of the contract. Every answer is checked against them before it is sent: a mock that drifts
   from the contract fails with `500` instead of teaching the site something false.
2. Its answers are computed at start from the provided CSV files (`Data/`, mounted in Docker),
   not written by hand: real ids, best sellers of the last 30 days, each villager's own orders,
   the shelf of a product. The CSV files stay out of Git; its tests have their own small catalog.
3. It follows the rules of § 3 like the AI must (declared and unknown allergens, stock,
   `excludeProductIds`, `limit`, uniqueness), and § 4.5 and § 5 for the events and the erasure:
   `npm run reco:site-mock` passes against it.
4. Modes, by `RECO_MOCK_MODE`: `ok`, `slow` (answers after 1.5 s, past the site's 1 s), `down`
   (every connection closed without an answer, like a stopped service) and `error` (`500`).
   `/health` answers in every mode but `down`.
5. In Docker it takes the network name `reco` (profile `reco-mock`): the site server talks to it
   unchanged. One or the other runs, not both.
6. The site server's integration tests start it and check, end to end, that the site shows its
   list with the reasons in `ok`, and its own best sellers in `slow`, `down` and `error`.

**Impact.** `mocks/reco-mock/`, a `reco-mock` service in `docker-compose.yml`, the mock's checks in
the backend CI job, and README.md § Launch and § Tests.

**Contract change.** No change to the API. § 8 says what the mock answers from and its modes
(changelog 2026-12-08).

---

## 2026-12-08 — Round menu, and the product page in the island's look

**Context.** The bars across the top of the pages grew with the places, the search, the account
and the cart, and hid the top of the island. The product page still had the plain look of the
first pages. Choices made by the store owner on 2026-12-08.

**Positions.**

- Web team: proposes the points below with the #108 PR.
- AI team: not concerned.

**Decision.**

1. No bar across the top of any page: the store name on a glass pill on the left (a link back to
   the island outside of it), and on the right the cart, a round button with a bag and the count,
   and a round menu button.
2. The menu is a panel that opens below the button, on the right (`features/island/site-menu.tsx`,
   WAI-ARIA disclosure, not an ARIA menu): the search, the places of the island, and the account
   ("Log in", or the email and "Log out"). Escape or a click elsewhere closes it; Escape gives the
   focus back to the button.
3. The phone island keeps its "Where do you want to go?" bar at the bottom.
4. The product page has the island's look, like the cart and the search: the island blurred
   behind, a white card with the photo, the price and "Add", then cards for the allergens, the
   labels and the nutrition; one column on a phone.

**Impact.** The island bar, the frame of `/cart`, `/search` and `/product/<id>`
(`IslandPageShell`) and the plain pages' header use the menu; `AccountMenu` gets a `menu` look;
the e2e tests open the menu first (`e2e/menu.ts`).

**Contract change.** None.

---

## 2026-12-08 — Search: the results page, the search bars and the filters

**Context.** Issue #108 asks for a search bar on every page, a results page `/search?q=…`, the
filters and the sorts of `GET /products`, all kept in the URL. The island kit does not draw them.
Choices made by the store owner on 2026-12-08.

**Positions.**

- Web team: proposes the points below with the #108 PR.
- AI team: not concerned (the store reads the results with the villager's session, so the site
  server can still put them in the AI's order, #41).

**Decision.**

1. The results page has the island's look, like the cart: the island blurred behind, a glass bar,
   the text on opaque cards (`features/island/island-page-shell.tsx`, shared with `/cart`).
2. Every page can search: the field is in the round menu (see "Round menu"). `/search` opened
   with nothing asked has its field ready to type.
3. Filters and sort apply with "Show results", never at each change (WCAG 3.2.2), and work
   without JavaScript (a GET form). On a phone they are folded under "Filters and sort".
4. Without a chosen sort, "Best match": the site server's order, which may be the AI's.

**Impact.** New `features/search/`; the island bar, the plain pages' header and the cart's bar
get the search. The e2e stand-in searches, filters and sorts like the site server.

**Contract change.** None.

---

## 2026-12-08 — Session renewal: from the browser, not from the store's server

**Context.** A store session lasts 30 days after the last visit: at most once a day, the site
server extends it and sends a new JWT in a `Set-Cookie`. But the store reads the account on its
own server (`GET /auth/me` with the browser's cookie): the new cookie came back to the Next.js
server and was dropped, while the session row was marked as just used. A villager who came back
every day was logged out 30 days after logging in (issue #117).

**Positions.**

- Web team: renew from the browser (chosen by the store owner on 2026-12-08), rather than a
  Next.js `proxy.ts` that would read `/auth/me` once more before every page to copy the cookie.
- AI team: not concerned.

**Decision.**

1. The store's server sends `X-Session-Renewal: skip` with every read made with the browser's
   cookie (`apiGet` with `withSession`): the site server then neither extends the session nor
   sends a cookie. Anyone may send this header; it only keeps their own session from being
   extended.
2. New route `POST /auth/renew` (logged in only): `requireAuth` extends the session if it was last
   extended more than a day ago, and the new cookie goes straight to the browser.
3. On every page with an account button, a logged-in villager's browser calls it, at most once an
   hour per device (`localStorage`); a failure is silent and retried at the next page.

**Impact.** Backend: `getStoreSession(token, { renew })`, the header in `middlewares/auth.ts`, the
route. Store: `features/auth/session-renewal.tsx`; the e2e stand-in refuses a read with the
session cookie but without the header.

**Contract change.** None (AI contract). New site server route `POST /auth/renew`.

---

## 2026-12-08 — Cart: the site server's cart in the store, and the cart of a visitor

**Context.** The cart routes of the site server are in `dev` (`/cart`, `/cart/items/:productId`,
`/cart/usual`). Until now the store kept the cart in the browser (Island home page, point 2).
Issue #107 asks to use the API, to decide with the team what becomes of a visitor's cart at
login, and to build the cart page, which the island kit does not draw. Choices made by the store
owner on 2026-12-08.

**Positions.**

- Web team: proposes the points below with the #107 PR.
- AI team: not concerned (store front only; `addedFrom` is sent as the contract says). TODO:
  confirm in the review of the PR.

**Decision.**

1. A logged-in villager's cart is the site server's (CODING.md § 3): the layouts read it on the
   server (`GET /cart`), every change is sent from the browser, and its answer, the whole cart,
   updates every counter at once (`features/cart/cart-store.ts`).
2. A visitor's cart stays in the browser (`localStorage`). At login or sign-up it is **added**
   to the villager's cart (quantities added up, at most 99 a product), then emptied. A product
   the server refuses (no longer sold, not enough stock, full cart) is dropped, and the cart
   page says how many; one that could not be sent (server out of reach) stays on the device and
   is added the next time.
3. The cart page `/cart`: a visitor sees how many items they put aside and is asked to log in
   or create an account (ordering needs an account anyway); a villager sees the lines, the
   quantities with − and +, the totals, what prevents ordering, "Redo my usual cart" (only on
   a click) and "Empty the cart" (after a second question).
4. Its look is the island's (`island-*` tokens, glass, Outfit and Inter), over the island
   blurred, not the playful style of the login pages.
5. No "Order" button yet: payment comes with #33. The page says which lines prevent ordering.

**Impact.** Web only. Point 2 of "Island home page" ends: the cart is on the site server, as
CODING.md § 3 asks, except for visitors.

**Contract change.** None.

---

## 2026-12-08 — Login and sign-up pages: where they depart from the kit

**Context.** The island kit gained its login and sign-up pages (`frontend/docs/island/SPEC.md`
§ 8 bis, mockups `connexion.dc.html` and `inscription.dc.html`), with their own playful style.
They were drawn before the login routes existed (#106) and differ from them, and from
`frontend/CODING.md`, on several points. Choices made by the store owner on 2026-12-08.

**Positions.**

- Web team: proposes the points below with the #106 PR.
- AI team: not concerned (store front only). TODO: confirm in the review of the PR.

**Decision.**

1. Only what works: no "Forgot password?", "Keep my passport open", magic link or SMS code,
   and no villager name or lucky fruit at sign-up: the site server has no route for them and
   stores only the email and the password. They come back when the server does. The sign-up
   form keeps the strength meter, the confirmation and the terms checkbox (checked in the
   browser only; the terms and privacy pages do not exist yet, #57).
2. The password needs 12 characters, the site server's rule (2026-11-26), not the kit's 8.
3. English texts and the routes `/login` and `/signup`, like the rest of the store (Island home
   page, point 1).
4. Contrast stays at 7:1: the greens under text are darkened (panel `#2A6322` → `#1F4F18`
   instead of `#74C55F` → `#4C9F3C`, button `#2A6322` instead of `#5BB34A`, links and accents
   `#2A6322`), the brown texts become `#4E3F2F`, and the fields' border becomes `#9A8358`
   (3.5:1, so the field is seen). Decorations keep the kit's colours.
5. The brand pill shows `[STORE NAME]` (not "Évasion Insulaire") and leads back to the island;
   Lilou, the original welcome host of § 8 bis, is kept.

**Impact.** Web only.

**Contract change.** None.

---

## 2026-12-08 — Target profiles of the store

**Context.** Issue #21 asks for the target profiles. The store is for the villagers of the island,
some of whom see poorly, press with difficulty or get lost with too much at once.

**Positions.** No other position was recorded.

**Decision.** Six profiles guide the design and the tests (docs/ACCESSIBILITY.md § 1): sees poorly,
has trouble pressing, gets tired or lost with too much at once, uses only the keyboard, uses a
screen reader, is sensitive to motion. The first three can declare their need (#32, #48); the store
never guesses it from a behaviour.

**Impact.** Web: the display needs, the accessibility audit (#51) and its tests.

**Contract change.** None: the display needs stay in the site (CONTRACT.md § 2).

---

## 2026-12-07 — Real time: Socket.IO inside the site server

**Context.** The back-office and the store must see an order confirmed and a stock change without
reloading. Next.js does not hold WebSocket connections by itself.

**Positions.**
- A separate real-time service (Socket.IO), as first written in issue #21.
- Socket.IO in the site server (Express), which already holds the sessions and confirms the
  orders.

**Decision.** Socket.IO in the site server (#44, #115): connections authenticated with the existing
session cookies, one room per villager and one per back-office role, `order.confirmed` and
`stock.updated` published after the payment's transaction commits.

**Impact.** Web: `backend/src/lib/realtime.ts`, `socket-auth.ts`. No extra service in Docker. The
store does not listen to the messages yet.

**Contract change.** None.

---

## 2026-12-06 — Cold start, for you, search reranking and events

**Context.** Issue #90. Cold start (#37), Picked for you (#36), search reranking (#38) and the events
(#42) are built (PRs #87, #88, #89 and the events PR). CONTRACT.md § 3 had no reason code for
`COLD_START` and `FOR_YOU`, did not say what `SEARCH_RERANK` answers (#38 left open whether a product
with a declared allergen is removed or moved to the end), and § 4 did not say what the AI does with
the events.

**Positions.**

- AI team: proposes this change; the routes follow it.
- Web team: TODO: confirm in the review of this PR.

**Decision.**

1. `COLD_START` gives `BEST_SELLER` or `FAVORITE_CATEGORY` (`count`, `days`); its `score` is the
   popularity plus 0.5 for a product of a favorite category, divided by 1.5.
2. `FOR_YOU` gives `ALSO_BOUGHT` (`villagers`), quoting the bought product unless its name names a
   diet or an allergen; its `score` is 1 for the first product. No order: `insufficient_history`.
3. `SEARCH_RERANK` leaves out, and never moves up, an unknown product, out of stock, excluded, or with
   a declared or `UNKNOWN` allergen (the rule of § 3 for every list). Without a villager or without
   history, the site order is kept. A product moved up carries the reason of its tier.
4. Events: each one is checked on its own and rejected with its reason. `reco_dismissed` removes the
   product from that villager's lists for good (not from their own search); `stock_changed` to 0
   removes it from every list until a newer event. An erasure deletes the villager's events.
5. The AI does not create villagers nor store their preferences (planned in #42): the preferences
   come with every request (§ 2).

**Impact.** Web: the client of the recommendation API (#39) can show the new reasons, or write its
own text from the codes. The search can call `search-rerank` and keep its own order when the service
is down. The outbox can rely on `accepted` and `rejected`: a rejected event is never sent again.

**Contract change.** Still `1.0.0-draft`. New optional values and rules (MINOR).

---

## 2026-12-05 — Reason codes and scores of popular and usual

**Context.** Issue #83. Popular and Usual are chosen and computed (#28,
`AI/notebooks/04_popular_usual.ipynb`): Popular counts the purchases of the last 30 days, Usual
scores each product the villager already bought by frequency × recency (half-life of 30 days).
CONTRACT.md § 3 has no reason code for them, says what `score` means for `BUY_AGAIN` only, and a
reason of Popular comes from the purchases of every villager, neither the villager's own data nor
the catalog.

**Positions.**

- AI team: proposes this change; the `popular` and `usual` routes follow it.
- Web team: TODO: confirm in the review of this PR.

**Decision.**

1. `POPULAR` gives the reason code `BEST_SELLER`, with `count` and `days`. Its `score` is the
   purchases of the product divided by those of the first product.
2. `USUAL` gives the reason codes of `BUY_AGAIN`, from the villager's own purchases. Its `score` is
   the share of the villager's orders that contain the product, recent orders weighing more. A
   villager without any order gets `insufficient_history`.
3. A reason may also come from counts of purchases over every villager: never who bought, and still
   never health, a diet or an allergy.
4. Filters: `POPULAR` follows the declared allergens and diets; `USUAL`, like `BUY_AGAIN`, the
   allergens only, since it shows only what the villager already buys.

**Impact.** Web: the client of the recommendation API (#39) can show `reason` as it is, or write
its own text from `BEST_SELLER` and the codes it already knows. Nothing breaks meanwhile: an
unknown code is shown without a reason (§ 3).

**Contract change.** Still `1.0.0-draft`. New optional values (MINOR).

---

## 2026-12-05 — Reason codes of similar and replace, health with several models

**Context.** Issue #80. The `similar` and `replace` routes are built (#35, PR #79). CONTRACT.md
§ 3 lists the reason codes of `BUY_AGAIN` only, and says that a reason comes from the villager's own
data, while the reasons of these routes come from facts of the catalog. With a second model,
`GET /health` (§ 6) no longer says which routes are served: it gives one `modelVersion` and one
`modelReady`.

**Positions.**

- AI team: proposes this change; the `similar` and `replace` routes follow it.
- Web team: TODO: confirm in the review of this PR.

**Decision.**

1. `SIMILAR` and `REPLACE` give the reason code `SAME_KIND`, with `priceChange`, `nutriScore` and
   `productNutriScore` when they apply.
2. A reason may come from the villager's own data or from facts of the catalog (shelf, unit price,
   Nutri-Score, nutrition). It still never mentions health, a diet or an allergy.
3. `GET /health` gives `models`, the version of each recommendation type whose model is loaded (a
   type not listed answers `503`). `modelReady` is `true` when at least one model is loaded, and
   `modelVersion` is kept for compatibility (the first type of `models`).

**Impact.** Web: the client of the recommendation API (#39) can show `reason` as it is, or write its
own text from `SAME_KIND` and its numbers. Nothing breaks meanwhile: an unknown code is shown
without a reason (§ 3). Back-office: the reco usage view (#46) can show which model serves each
type, and its version.

**Contract change.** Still `1.0.0-draft`. New optional values and a new optional field (MINOR).

---

## 2026-12-03 — Island home page: where it departs from the store coding rules

**Context.** The home page becomes an illustrated island (design kit in
`frontend/docs/island/`). The kit's SPEC was written before `frontend/CODING.md` and differs from
it on the language, the cart, the style and motion.

**Positions.**

- Web team: proposes the points below with this PR.
- AI team: not concerned (store front only). TODO: confirm in the review of this PR.

**Decision.**

1. Language: CODING.md wins. Every text is in English, the place names too (`New arrivals`,
   `Category 1`, `The market`, `Category 2`, `Our story`) and the placeholders (`[STORE NAME]`,
   `[PRICE]`, `[...]`).
2. Cart: until the cart API exists, the cart lives in the browser (`localStorage`), behind
   `features/cart/cart-store.ts`, which the site server cart replaces later.
3. Style: the kit's look is kept, but through theme tokens (`island-*` colours, Outfit and Inter
   fonts, sizes in `rem`). The fonts replace Atkinson Hyperlegible on the whole store. The island
   texts keep the kit sizes (12 to 32 px at the default zoom), smaller than the 18 px base, and
   still follow the browser's text size.
4. Contrast stays at 7:1: the kit's secondary texts (`#6B5A45`, `#7A6A55`, `#4F4030`) become
   `#4E3F2F`, and the phone's product sheet is 72 % opaque instead of 50 %.
5. Motion: the floating labels (4 px, 2.6 s), the camera and the campfire's flames are kept, and
   are switched off with `prefers-reduced-motion` (no zoom, a 200 ms fade, a still fire).
6. The site server status check moves from `/` to `/status`.
7. Products in the places (asked by the store owner on 2026-12-07, after #105): instead of the
   SPEC's panels (540 px on the right in a house, about 500 px centred at the market and the
   campfire), the products take the whole screen, centred, in a clear glass (32 % white) that lets
   the scenery show through (the fire too, blurred), laid out like the product listing of an
   online store: a header, category tabs that stay at the top, and a grid of 2 to 4 columns
   depending on the room. Text keeps 7:1: it always sits on an opaque surface (header, tabs,
   cards), never on the clear glass.

**Impact.** Web only. Rule 3 of CODING.md § 4 (Atkinson) and § 3 (cart on the server) have these
exceptions until the cart API lands.

**Contract change.** None.

---

## 2026-12-03 — Content of a recommendation item, allergen tokens

**Context.** Issue #74. CONTRACT.md § 9, question 1 left the content of a recommendation item beyond
`productId` to the AI team. The Buy it again route (#34, merged in #73) already serves a proposal.
Building it also showed that the contract's examples say `"peanut"` where the catalog says
`peanuts`, and that `503` has two more cases than the contract listed.

**Positions.**

- AI team: proposes this change; the Buy it again route follows it. The store is in English, so
  `reason` is in English.
- Web team: TODO: confirm in the review of this PR.

**Decision.**

1. An item may carry, besides `productId`: `score` (confidence between 0 and 1), `reasonCode` (a
   code per recommendation type), `reasonParams` (its integers) and `reason` (a short text in
   English, ready to show). All optional. The site shows `reason` or writes its own text from the
   code and its numbers; an unknown code is shown without a reason.
2. `data.emptyReason` says why a list is empty: `insufficient_history`, `no_eligible_product` or
   `not_confident_enough`; `null` otherwise. An empty list stays a valid answer.
3. A reason comes from the villager's own data and never mentions health, a diet or an allergy.
4. Allergen tokens are the 13 of the catalog (`peanuts`, not `peanut`), diet tokens are
   `vegetarian`, `vegan` and `gluten_free`: both sides use exactly these, so the allergen filter
   cannot miss one.
5. `503` is also the answer for a recommendation type not built yet, and for `POST /v1/events`
   while the AI does not store events: the site keeps them and sends them again (§ 4.1).

**Impact.** AI: the Buy it again reasons move from French to English (`fix(buy-again)` PR). Web:
the client of the recommendation API (#39) reads the new fields; the future `mocks/reco-mock/`
follows them. Nothing breaks meanwhile: unknown fields are ignored (§ 1).

**Contract change.** Still `1.0.0-draft` (question 2 of § 9 stays open), new Changelog line:
optional fields added (MINOR), examples and `503` cases clarified.

---

## 2026-12-01 — Stack of the recommendation system

**Context.** The AI team needs a language and libraries to train the models and to serve the
recommendation API of the contract.

**Positions.** No other position was recorded.

**Decision.** Python 3.13 managed with uv, FastAPI for the API (`AI/app/`), pandas, scikit-learn
and LightGBM for the training and the evaluation (`AI/pyproject.toml`).

**Impact.** AI: `AI/`. Web: the site calls it over HTTP only, as the contract says; Node is still
needed at the root for the commit hook.

**Contract change.** None.

---

## 2026-11-27 — Payment provider: Stripe rather than Stancer

**Context.** Issue #33: test payments with a hosted checkout page and signed webhooks. Stancer, a
French provider (Iliad group), was studied as an alternative to Stripe.

**Positions.**

- Web team: Stripe, decided on 2026-11-27 (Web 1).
- AI team: not concerned (no change to the contract).

**Decision.**

1. Stripe, in test mode only: the server refuses to start with a key that is not `sk_test_...`.
2. Stancer was set aside for the development cost, not for its features (it has a test mode,
   test cards, a hosted page and signed webhooks):
   - no CLI to forward webhooks locally: each developer would need a public HTTPS tunnel and to
     register its URL with the API;
   - no official Node.js SDK (PHP, Python, Perl and Shell only): the client and the signature
     check would be ours to write and test;
   - no short expiry of an unpaid checkout: the server would have to cancel old orders itself.
3. Local webhooks through the Stripe CLI (`stripe listen`), run by docker compose (profile
   `stripe`), forwarding to `/stripe/webhook`.
4. Currency: prices are in hundredths of a bell, and Stripe has no bell. 1 bell is charged as
   1 euro: `priceCents` is sent to Stripe as euro cents, unchanged.

**Impact.** New dependency `stripe`; new variables `STRIPE_SECRET_KEY` and
`STRIPE_WEBHOOK_SECRET`; every developer needs a Stripe account in test mode.

**Contract change.** None.

---

## 2026-11-26 — Login method and security of the accounts

**Context.** Issue #26: villagers of the history, new sign-ups and Nook's team must log in. The
team's plan (Notion, #21) proposed a login with the villager identifier only, without password.

**Positions.**

- Web team: email + password, decided on 2026-11-26 (Web 1).
- AI team: not concerned (no change to the contract).

**Decision.**

1. Login with email + password. Passwords: 12 characters minimum, no complexity rule; hashed
   with bcrypt (cost 12, salt inside the hash) after an HMAC with a server secret (pepper).
2. Session: a JWT (HS256, `jose`) in an httpOnly `SameSite=Lax` cookie, carrying the id of a
   row of `AuthSession`. Deleting the row revokes the JWT at once (logout, erasure).
3. Rights through roles on one `Account` table; one cookie per application (`fs_store`
   30 days sliding, `fs_backoffice` 8 hours, later).
4. CSRF: writes are refused unless they come from the store's origin; at most 5 sign-up or login
   attempts per minute per IP address and email.
5. Modules get a controller: `x.routes.ts` only lists the paths, `x.controller.ts` handles HTTP
   (backend/CODING.md § 1).

**Impact.** New `Account` and `AuthSession` tables (`StaffUser` removed in a later PR); new
variables `SITE_ORIGIN`, `PASSWORD_PEPPER`, `JWT_SECRET`, `SEED_DEMO_PASSWORD`; demo accounts in
the seed; issues #21 and #26 to update (no more "identifier only").

**Contract change.** None.

---

## 2026-11-25 — Backend coding rules and API response format

**Context.** The backend only has a few modules, written slightly differently from each other.
Before the store, cart, payment and privacy modules arrive, every developer must be able to read,
review and extend any module. The format of the API responses also concerns the store, which reads
them.

**Positions.**

- Proposed by the repository admin.
- AI team: agrees.
- Web team: agrees.

**Decision.**

1. The rules are in [backend/CODING.md](backend/CODING.md). Guiding principle: when two ways are
   possible, choose the simpler one.
2. A module is `x.routes.ts` (HTTP, validation, response), `x.service.ts` (logic, the only place
   that calls Prisma) and `x.schemas.ts` (zod). Plain exported functions, no classes. A module
   uses another one through its service only.
3. Every response has the same format: `{ "success": true, "code": 200, "data": ... }` or
   `{ "success": false, "code": 404, "message": "..." }`, plus `errors` (one entry per field) for
   validation errors. `code` is the HTTP status. Lists use `?limit=&offset=` and
   `data: { items, total }`.
4. Errors are thrown (`HttpError`, zod) and formatted by one middleware only.
5. ESLint limits: 40 lines per function, complexity 10, 3 nested blocks, 3 parameters; no
   `console`, no `$queryRawUnsafe`, no default export, `type` instead of `interface`. Prettier
   formats the code. The CI checks both. The existing seed was split to follow these limits.
6. Tests only mock what is outside the project (recommendation service, payment); the database
   is the real test database.
7. Logs go through pino (`lib/logger.ts`), never with personal data.
8. The recommendation service is called through one client (`lib/reco.ts`) with a timeout and a
   fallback.

**Impact.** New `backend/CODING.md`; CONTRIBUTING.md §1, §6 and §7; the PR template; README.md
§ Configuration (`LOG_LEVEL`) and § Tests; `GET /health` now answers in the new format, and the
store reads it; new CI step `npm run format:check`.

**Contract change.** None: the format concerns the site's own API, not the recommendation API.

---

## 2026-11-25 — First version of the interface contract

**Context.** `CONTRACT.md` did not exist, but the rules, the templates and the database schema
(`OutboxEvent.contractVersion`, `RecoFeature`, `ErasureRequest`) rely on it. Both teams need it to
work in parallel, each against the other team's mock. See issue #14.

**Positions.**

- Web team: proposes the draft.
- AI team: TODO: confirm in the review of this PR, and answer the open questions (§ 9).

**Decision.** Version `1.0.0-draft` of [CONTRACT.md](CONTRACT.md):

1. HTTP + JSON under `/v1`, with the same response format as the site
   (`{ success, code, data }`) and a shared key (`Authorization: Bearer`).
2. One `POST` URL per recommendation type (the 8 types of `RecoFeature`). The site sends the
   declared preferences with every request; `limit` is 1 to 50, 10 by default.
3. Allergens are filtered by both sides: never a product with a declared allergen, nor one whose
   allergens are `UNKNOWN`.
4. The site waits 1 second at most, then shows its own best sellers (same subcategory for
   `SIMILAR` and `REPLACE`).
5. Events are stored, then sent in batches of at most 100 (`POST /v1/events`), with a unique `id`
   and a `simulated` flag. Catalog events are always sent; events about a villager only with the
   PERSONALIZATION consent.
6. `DELETE /v1/villagers/{id}` erases a villager on the AI side, also when the consent is
   withdrawn. An unknown villager is not an error.
7. The contract becomes `1.0.0` once the AI team agrees and the open questions are settled.

**Impact.** New `CONTRACT.md`; README.md (the contract is no longer TODO). Next: `RECO_API_KEY`
in `backend/.env.example`, the `mocks/reco-mock/` and `mocks/site-mock/` mocks, and the client
`backend/src/lib/reco.ts`.

**Contract change.** Version `1.0.0-draft` (first version).

---

## 2026-11-25 — Continuous integration on every Pull Request

**Context.** At the start of the project, GitHub Actions checks were left out on purpose: commit
messages were only checked locally, and the reviewers checked the rest by hand. With a database,
integration tests and Docker images, a reviewer can no longer check by hand that everything still
passes, and two Pull Requests were already merged differently from the rules.

**Positions.**

- Proposed by the repository admin.
- AI team: agrees.
- Web team: agrees.

**Decision.**

1. A **CI** workflow (`.github/workflows/ci.yml`) runs on every Pull Request to `dev` and `main`:
   commit messages and title (commitlint), "a PR to `main` comes from `dev`", backend (ESLint,
   TypeScript, build, unit and integration tests on PostgreSQL, coverage ≥ 60 %), store (ESLint,
   build) and Docker images.
2. **A Pull Request is never merged while the CI is red.** GitHub cannot block it on this
   repository (private, no ruleset), so the reviewer checks it.
3. The backend gets ESLint with the type-aware rules of `typescript-eslint`. Since
   `typescript-eslint` does not support TypeScript 7 yet (its package has no compiler API any
   more), the backend uses TypeScript 6.0, like the store uses TypeScript 5.
4. The local commit hook stays: it gives the same answer earlier.

**Impact.** CONTRIBUTING.md §2, §4, §6 (new "Continuous integration" part), §7 and §11; the PR
template; README.md § Tests; `backend/eslint.config.js`, `backend/tsconfig.build.json`. The
mirror workflow (`main.yml`) is unchanged.

**Contract change.** None.

---

## 2026-11-24 — Site database schema, seed from the provided CSV files, backend configuration

**Context.** The site needs a database for the store, the back-office and the events sent to the
recommendation service. The team validated a schema ("B — Hybrid", see
[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) § Technical choices). The provided CSV files
(catalog, purchase history, declared preferences) do not match every assumption of that schema.

**Positions.**

- Web team: proposed and validated the schema, and the choices below.
- AI team: agrees (the shared identifiers `Product.id` and `Villager.id` are unchanged).

**Decision.**

1. Option "B — Hybrid": relational core, `String[]` for simple lists, JSONB for free-form
   contents, outbox table for the events sent to the AI.
2. The database lives in `backend/` (Prisma 7), not in the Next.js store.
3. An empty or unreadable allergen field gives `allergenStatus = UNKNOWN`, never an empty `KNOWN`
   list. With the provided catalog this is 603 products out of 896.
4. Categories have no identifier in the catalog: identifiers are generated from the names
   (`food`, `food-bakery`); a product belongs to its subcategory, or to its category when both
   have the same name.
5. Initial stock comes from the catalog's `stock` column; `SEED_INITIAL_STOCK` is only used when
   it is empty.
6. The 24,835 orders of the purchase history are imported (`source = HISTORY`,
   `status = CONFIRMED`) at today's catalog prices, since the history does not give the price
   paid; no payment and no stock movement are created for them.
7. The preferences of `flowshopper_users.csv` are imported into `VillagerPreference`: they are
   declared by the villagers, not inferred. Nothing is derived from the purchase history, and no
   consent or event is created.
8. Pseudonyms keep 8 hexadecimal characters (`Villager-7F3A9C1B`): with 6, the risk of a
   collision among 1,000 villagers was about 3 %. The seed stops on a collision.
9. The four staff roles are kept: `ADMIN`, `STORE_MANAGER`, `DATA_STEWARD`, `PRODUCT_ANALYST`.
10. The provided CSV files stay out of Git (`Data/`, mounted read-only into Docker).
11. All the backend configuration moves to `backend/.env`, given by Docker Compose only to the
    `db`, `migrate` and `server` services. There is no `.env` at the root any more.

**Impact.** New `backend/prisma/` (schema, initial migration, seed); the `migrate` service runs
the migrations and the seed before the server starts; a `db-test` service (profile `test`) for the
integration tests; README.md § Installation, Configuration, Launch and Tests;
docs/ARCHITECTURE.md § Data model and Technical choices.

**Contract change.** None: `Product.id` and `Villager.id` keep the identifiers of the CSV files.

---

## 2026-11-23 — Mandatory independent review and keeping merged branches

**Context.** The first Pull Requests (#1 to #3, repository setup) were merged by their author
without any review. CONTRIBUTING.md also asked to delete branches after merge.

**Positions.**

- Proposed by the repository admin.
- AI team: agrees.
- Web team: agrees.

**Decision.**

1. Every Pull Request needs at least one approval from a reviewer who is not its author, with no
   exception (including repository setup and admins).
2. Merged branches are kept: they are no longer deleted after merge, neither automatically nor by
   hand.

**Impact.** CONTRIBUTING.md §7 (Code review), §8 (Merge strategy) and §14 (Repository settings)
are updated. The "Automatically delete head branches" setting stays disabled on GitHub.

**Contract change.** None.

---

## 2026-11-23 — Git standards

**Context.** Two teams work in the same repository and every change is reviewed (entry
"Mandatory independent review").

**Positions.** No other position was recorded.

**Decision.** (CONTRIBUTING.md)
1. Git Flow, light: `main` (stable), `dev` (integration, default branch), `feature/*` and `fix/*`
   from `dev`; no direct push to `main` or `dev`.
2. Conventional Commits, checked by husky and commitlint on every commit, and again by the CI.
3. `feature/*` and `fix/*` → `dev`: rebase and merge; `dev` → `main`: merge commit.

**Impact.** Both teams: `.husky/`, `commitlint.config.mjs`, the CI job "Commits, title, target
branch and migrations".

**Contract change.** None.

---

## 2026-11-23 — Stack of the site and split of the roles

**Context.** The Web team builds the store, the back-office, the site server and its database;
the AI team builds the recommendation system.

**Positions.** No other position was recorded.

**Decision.**
1. Store: Next.js and Tailwind (`frontend/`).
2. Site server: Express (`backend/`), PostgreSQL with Prisma.
3. The split of the folders between the two teams is in CONTRIBUTING.md § 1. Each team owns its
   folders; the contract and the decisions belong to both.

**Impact.** Both teams: the repository layout, the review rules (a team reviews its own folders).

**Contract change.** None.
