# Privacy

What personal data Flowshopper holds, why, who can see it, and how a villager controls it. The
format of what the site sends to the recommendation system is in [CONTRACT.md](../CONTRACT.md)
§ 2 to § 5; the tables are described in [ARCHITECTURE.md](ARCHITECTURE.md) § Data model.

## 1. Data register

| Data | Where | Purpose | Legal basis | Kept until | Seen by |
|---|---|---|---|---|---|
| Email and password hash | `Account` | Logging in | Contract (the account) | Erasure | The villager (`/account`); never logged, never shown in the back-office |
| Login sessions | `AuthSession`, cookie `fs_store` | Staying logged in, logging out at once | Contract | 30 days after the last visit (refused after, not deleted yet: § 8), logout or erasure | Nobody: technical |
| Villager id and pseudonym | `Villager` | Linking the villager's data; the back-office shows the pseudonym only | Contract | Erasure (the pseudonym stays in `ErasureRequest`) | Back-office: the pseudonym, and the id in a villager's details (§ 8) |
| Declared diets, allergens, favorite categories | `VillagerPreference` | Filtering the products and suggestions | Consent given by declaring them; sent to the AI only with PERSONALIZATION | Erasure, or changed by the villager | The villager; the back-office "Villager data" view, by pseudonym |
| Display needs (larger text, contrast, larger buttons, one question per screen, suggestions per list) | `VillagerPreference` | Adapting the store | Consent given by declaring them | Erasure, or changed by the villager | The villager. **Never sent to the AI** |
| Consents | `Consent` (append-only) | Proving what the villager chose, and when | Legal obligation (proof of consent) | Erasure | Nobody but the server |
| Cart | `Cart`, `CartItem` | Ordering | Contract | Emptied at payment, or erasure | The villager |
| Cart of a visitor, last session renewal | The browser's `localStorage` | Keeping the cart before login | Needed for the service the visitor asks for | Login (the cart moves to the account) or the browser's own deletion | The visitor's browser only |
| Orders and their lines | `Order`, `OrderItem` | Selling, accounting, "Buy it again" | Contract, then legal obligation (accounting) | Kept; the link to the villager is removed at erasure | The villager; the back-office as totals, and by pseudonym in "Villager data" |
| Payment | `Payment`, at Stripe | Paying | Contract | Kept with the order | Stripe holds the card; the site holds the Stripe session id and the amount, never a card number |
| Browsing session | `SiteSession` | Grouping a visit's usage events | Consent ANALYTICS | Erasure | Back-office "Recommendations and usage", as counts |
| Usage events | `AnalyticsEvent` | Knowing which store features are used | Consent ANALYTICS | Erasure | Back-office, as counts; **never sent to the AI** |
| Events for the AI | `OutboxEvent` | Recommendations (CONTRACT.md § 4) | Consent PERSONALIZATION (except `stock_changed`, which has no villager) | Erasure; deleted if not sent yet when the consent is withdrawn | The AI (its copy, until erasure); the back-office as counts |
| Erasure requests | `ErasureRequest` | Making sure the AI erased its copy | Legal obligation (right to erasure) | Kept, with the pseudonym only once the AI confirmed | Nobody but the server |
| Purchase history of the brief | `Data/*.csv`, AI models | Training the recommendations | Provided for the project | The files stay outside Git; an erased villager is left out of the next trainings | The AI team |

The store shows this register in its own words on `/privacy` ("Your data"), linked from "Your
privacy choices"; change both together.

## 2. Minimization

- **No name, no address, no phone, no birth date.** The site does not ask for them: an email and a
  password are enough to log in, and nothing is delivered.
- **Nothing is inferred.** The preferences are only what the villager declared; none is deduced
  from the purchase history (`backend/src/seed/run.ts`).
- **The device is a class**, "desktop" or "phone", never the user agent or the IP address
  (`SiteSession.deviceClass`).
- **The back-office searches and lists villagers by pseudonym** (`Villager-7F3A9C1B`) and never
  selects the account, so never the email (`backoffice-data.service.ts`). A villager's details
  still return their id (§ 8).
- **The AI gets only what it needs**: the villager id, the declared diets, allergens and favorite
  categories, the products in the cart, and the events of § 1. No email, no display need, no
  order amount.
- **Stripe gets no villager data**: the names and prices of the products, and the order id. The
  villager types their card details on Stripe's own page.
- **The logs hold ids, never personal data** (`backend/src/lib/logger.ts`); a failed call to the
  AI logs its type and cause, never the request.

## 3. Consents

Two separate consents (#31), each given or withdrawn on its own (`POST /me/consents`):

| Consent | What it allows | Without it |
|---|---|---|
| `PERSONALIZATION` | Sending the villager's id, declared preferences, cart and events to the AI; the personal suggestions (Buy it again, Usual, For you, search reranking) | The AI gets `villagerId: null` and empty preferences; only the non-personal suggestions (popular, cold start, similar, replace); the allergens are still filtered by the site |
| `ANALYTICS` | Recording which store features are used (`/analytics`) | Nothing is recorded: `403` |

- **Not given by default**: a villager who never answered counts as not consenting
  (`privacy/consent.service.ts`).
- **Proof**: each choice is a new row with the version of the text shown (`textVersion`); the
  latest row is the current choice.
- **Withdrawing PERSONALIZATION** deletes the villager's events not sent yet and asks the AI to
  erase the villager (§ 5).
- **In the store**: "Your privacy choices", in the Settings tab of `/account`
  (`frontend/src/features/profile/privacy-choices.tsx`). Two separate choices, "No, refuse" until
  the villager says yes, each saved at once with the text version `store-1.0`. They are not asked
  at sign-up yet (§ 8): until the villager opens Settings, they get the non-personal suggestions
  only.

## 4. Pseudonymization and roles

- **Pseudonym**: an HMAC-SHA256 of the villager id with `PSEUDONYM_SECRET`
  (`backend/src/lib/pseudonym.ts`). It is stable and unique, and the id cannot be read from it.
  Without the secret, it cannot be recomputed.
- **Roles** (`AccountRole`): each account has one role, checked on every route.

| Role | Sees |
|---|---|
| `CUSTOMER` | Their own data only, in the store |
| `STORE_MANAGER` | Sales and stock (totals, no villager) |
| `DATA_STEWARD` | Villager data, by pseudonym |
| `PRODUCT_ANALYST` | Use of the recommendations and features (counts) |
| `ADMIN` | Everything above |

- **Three cookies, three audiences**: `fs_store` for the store, one for "Sales and stock"
  (`ADMIN`, `STORE_MANAGER`) and one for the villager data and usage (`ADMIN`, `DATA_STEWARD`,
  `PRODUCT_ANALYST`): a session of one never opens another.
- **The secrets** (`PSEUDONYM_SECRET`, `PASSWORD_PEPPER`, `JWT_SECRET`, `RECO_API_KEY`, Stripe's
  keys) are only in `backend/.env` and `AI/.env`, never in Git (README.md § Configuration).

## 5. Villagers' rights

| Right | How | Where |
|---|---|---|
| Access | `GET /me/data`: the profile, the declared preferences, the current consents and the orders | The store's "Your account" page (`/account`) |
| Rectification | Preferences and display needs: `PUT /me/preferences` | `/account/preferences` |
| Erasure | `DELETE /me/data`, with the explicit confirmation `confirmation: "DELETE_MY_DATA"` | "Erase my data" in the Settings tab of `/account`, once the villager ticked that they understand |
| Withdrawing a consent | `POST /me/consents` with `granted: false` | "Your privacy choices" in the Settings tab of `/account` |
| Portability | `GET /me/data` answers in JSON | API |

**What erasure does.** It deletes the `Villager` and, in the same transaction, by
`ON DELETE CASCADE`: the preferences, consents, cart, site sessions, usage events, events for the
AI, the account and its login sessions. The orders, their lines and their payments are kept for
accounting, without the link to the villager (`Order.villagerId` becomes `NULL`). An
`ErasureRequest` is written in the same transaction; the site server then asks the AI to erase
the villager (`DELETE /v1/villagers/{id}`), again at each pass until the AI answers `200`. Once
it has, the request keeps only the pseudonym. The AI then deletes its events about the villager,
refuses later ones, and leaves the villager out of the next trainings (`AI/reco/erasure.py`). The
seed never brings an erased villager back.

## 6. Data shared with third parties

| Third party | What | Why | Where it is |
|---|---|---|---|
| Stripe (test mode) | Product names and prices, the order id; the card details the villager types on Stripe's page | Payment | Stripe's servers (outside the EU possible; Stripe is the controller of the card data) |
| Recommendation system (`AI/`, the AI team) | With PERSONALIZATION: villager id, declared diets, allergens, favorite categories, cart, events of § 1. Without: nothing tied to a villager | Suggestions | Our own Docker service, locally; `AI/state/` holds its events and erased villagers |

No other service: no advertising, no third-party analytics, no tracking cookie. The browser
loads nothing from another site: the fonts are downloaded at build time and served by the store.

## 7. GDPR compliance

| Principle (art. 5) | How the site applies it |
|---|---|
| Lawfulness, fairness, transparency | A legal basis for each data (§ 1); the villager sees what is held (`/account`). The texts of the consents are versioned |
| Purpose limitation | Display needs and usage events never go to the AI; the back-office shows pseudonyms |
| Data minimization | § 2 |
| Accuracy | The preferences are only declared, never inferred, and the villager changes them at any time |
| Storage limitation | Erasure on request, propagated to the AI. **No automatic deletion after a period yet** (§ 8) |
| Integrity and confidentiality | Passwords: bcrypt after a pepper; httpOnly cookies, `SameSite=Lax`, origin check; roles; secrets outside Git; test mode payment |
| Accountability | Consents kept with their version; erasure requests tracked until the AI confirms; decisions in DECISIONS.md |

Privacy by default (art. 25): no consent is pre-ticked, and without one the site sends nothing
tied to the villager.

## 8. Known limits

| Limit | Consequence | Next step |
|---|---|---|
| The consents are not asked at sign-up | A villager who never opens Settings gets no personal suggestion and sends no usage event | Ask them in the onboarding |
| No retention period is enforced | Expired login sessions, orders and events stay until erasure | A cleanup job, and the legal period for orders |
| The back-office has no screens | The roles of § 4 are checked by the API only | Build `backoffice/` |
| A villager's details in the back-office return their id (`GET /backoffice-data/customers/:pseudonym`) | A data steward can link the pseudonym to the id of the purchase history | Return the pseudonym only |
| The provided purchase history is used for training as given | Villagers of the history did not consent in the store | Out of the project's scope: the data is provided for it |
