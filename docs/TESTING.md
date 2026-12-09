# Testing

How Flowshopper is tested, what each kind of test covers, and how to run them. The commands are
also in [README.md](../README.md) § Tests; the CI is described in
[CONTRIBUTING.md](../CONTRIBUTING.md) § Continuous integration.

## 1. Strategy

Each rule is tested where it lives, by the cheapest test that can break when it is broken:

| Level | What | Tools |
|---|---|---|
| Unit | Pure logic: prices, filters, schemas, the AI's models and reasons, the store's logic | Vitest, pytest |
| Integration | Every route of the site server on a real PostgreSQL, with the recommendation API mock started for real | Vitest, Supertest, `db-test` |
| Contract | The AI's answers and the mock's against CONTRACT.md: format, key, allergens, every type | pytest, Vitest |
| End-to-end | The store in a browser, on four screen shapes, against a stand-in of the site server | Playwright |
| Accessibility | axe on every page, and the audit's own checks | `@axe-core/playwright`, ESLint `jsx-a11y` |
| By hand | What a machine cannot judge: a real phone, a screen reader, a real payment page | § 7 |

The rules that must never break have their own tests on both sides: a product with a declared
allergen, or with `UNKNOWN` allergens, is never suggested to a villager who declared one (site
server, mock and AI); an order is confirmed only by a signed webhook, once; nothing tied to a
villager leaves the site without the `PERSONALIZATION` consent.

## 2. Unit tests

| Part | Where | Count | Examples |
|---|---|---|---|
| Site server | `backend/src/**/*.test.ts` (14 files) | 328 with the integration tests | Pseudonyms, passwords, the AI client and its circuit breaker, real-time authentication |
| Store | `frontend/src/**/*.test.ts` (18 files) | 125 | Prices and amounts, cart messages, search parameters, payment texts, comparison |
| Recommendation API | `AI/tests/` (18 files) | 164 (17 need the trained models) | Each model, its reasons, the allergen and diet filters, cold start, erasure, events, the evaluation protocol |
| Recommendation API mock | `mocks/reco-mock/test/` | — | Every type, the rules of CONTRACT.md § 3, events, erasure, the 4 modes |

**Integration tests** (`backend/src/**/*.int.test.ts`, 24 files) run every route of the site
server on the test database (`db-test`), with the mock of the recommendation API started for
real: login and sessions, cart, checkout and Stripe's webhook (signature, duplicates, failures),
orders, preferences, consents, erasure and its propagation, events for the AI, back-office, seed
and schema rules. They empty every table, so they refuse a database whose name lacks "test".

## 3. End-to-end tests

`frontend/e2e/*.spec.ts`, Playwright, against `e2e/mock-api/server.mjs`, a stand-in of the site
server started by `playwright.config.ts` (the CI has no backend). Every test runs on four screen
shapes: desktop, phone in portrait, phone in landscape and open foldable.

| Spec | Journey |
|---|---|
| `island.spec.ts` | The island, entering and leaving a place, reduced motion, direct links |
| `catalog.spec.ts` | Products of a place, sections, pages, product page, focus kept |
| `search.spec.ts` | Search from the menu, filters, sort, pages |
| `cart.spec.ts` | A visitor's cart, a villager's cart, the cart merged at login, "Redo my usual cart" |
| `checkout.spec.ts` | Pay, the order page waiting then confirmed or cancelled, the minimum order |
| `auth.spec.ts` | Sign-up, login, errors, logout, session renewal |
| `preferences.spec.ts` | Onboarding, one question per screen, the preferences page |
| `profile.spec.ts` | The account page and its tabs, the privacy choices, erasing the data |
| `display.spec.ts` | Larger text, stronger contrast, larger buttons, measured |
| `status.spec.ts` | The status page, site server up or down |
| `accessibility.spec.ts` | The audit of § 4 on every page |

Run against a production build (`npm run build:e2e`): what is tested is what is shipped.

## 4. Accessibility checks

- **axe** in every spec, with WCAG 2.2 A and AA and the AAA contrast (`wcag2aaa`): any violation
  fails the test. Again with the stronger contrast in `display.spec.ts`.
- **`accessibility.spec.ts`** on every page: the skip link, one `main` and one `h1`, no skipped
  heading level, a visible focus on the first 12 stops of Tab, no sideways scrolling at 320 and
  640 px.
- **ESLint `jsx-a11y`**, strict, on every file of the store.
- **Lighthouse**: accessibility 100 on the measured pages, mobile and desktop.

The audit table and the target profiles are in [ACCESSIBILITY.md](ACCESSIBILITY.md).

## 5. Coverage

| Part | Threshold | Today | Least covered part |
|---|---|---|---|
| Site server (`npm run coverage`, unit and integration) | 60 % | 92.6 % of statements | `src/lib/realtime.ts`, 16.7 %: the Socket.IO server is only tested through its authentication (`socket-auth.test.ts`), not with a connected client |
| Store, its logic (`npm run coverage`, `src/**/*.ts`) | 60 % | 78.9 % of statements | The server-side readers (`lib/api/server.ts`, `read-order.ts`, `read-my-data.ts`), 0 %: they only run in a Next.js server, covered by the end-to-end tests |
| Recommendation API (`uv run pytest --cov`, `app` and `reco`) | 60 % | 68.8 % | The training scripts (`reco/*/train.py`), 0 %: they need the provided CSV files; their output is checked by the tests that load the models, and by `AI/eval/` |

**Why 60 %.** High enough that a new module without tests turns the CI red, low enough that the
parts tested otherwise (the store's components by the end-to-end tests, the training by the
evaluation) do not have to be tested twice. The store's components and pages are left out of its
unit coverage for that reason: they are covered in a browser, on four screen shapes.

Each test job fails under its threshold (#29).

## 6. Continuous integration

`.github/workflows/ci.yml` runs on every Pull Request to `dev` and `main`. Five jobs, all required
before a merge (CONTRIBUTING.md § 14):

| Job | Checks |
|---|---|
| Commits, title, target branch and migrations | Conventional Commits on every commit and on the title; `main` only from `dev`; a merged migration is never changed, and a new one comes after the last |
| Backend (format, lint, types, build, tests) | Prettier, ESLint, TypeScript, build, the mock's tests, schema and migrations match, unit and integration tests with coverage |
| Frontend (format, lint, tests, build, e2e) | Prettier, ESLint with `jsx-a11y`, unit tests with coverage, build, end-to-end tests with axe on four screen shapes; the report is kept when they fail |
| AI (dependencies, tests) | `uv.lock` and `requirements.txt` up to date, pytest with coverage |
| Docker images | `docker compose config`, then every image builds |

A Pull Request is never merged while the CI is red.

## 7. Manual checks

| Check | When | Result |
|---|---|---|
| A real payment in Stripe's test mode: "Pay", Stripe's page, the test card, the webhook, the order confirmed | 2026-12-08, Docker stack | Done: the order became `CONFIRMED`, the cart emptied; under 50 bells, refused |
| Simulated traffic with the allergen check of every suggestion | Each simulator run ([SIMULATOR.md](SIMULATOR.md) § Summary): the command fails on a forbidden product | Done: the 200 sessions of #54 passed |
| Lighthouse, four pages, mobile and desktop | #54 | Done ([ARCHITECTURE.md](ARCHITECTURE.md) § Performance) |
| The fallback when the AI is stopped (`npm run reco:smoke`) | README.md § Launch | To run again before the release (#59) |
| A real phone, portrait and landscape | #52 | **Not done** |
| A screen reader (NVDA with Firefox, or VoiceOver with Safari) | #52 | **Not done** ([ACCESSIBILITY.md](ACCESSIBILITY.md) § 3) |
| Installing from a fresh clone, following the README only | #58 | Same machine, 2026-12-08: done once its blockers were fixed (#138). **Another machine: not done** |

## 8. Running the tests

```bash
# Site server, from backend/
docker compose --profile test up -d db-test   # test database
npm ci --prefix ../mocks/reco-mock            # the integration tests start the mock
npm test                                      # unit tests only, no database
npm run coverage                              # all tests, fails under 60 %

# Store, from frontend/
npm run coverage                              # unit tests, fails under 60 %
npx playwright install chromium               # once
npm run build:e2e && npm run e2e              # end-to-end tests, four screen shapes
npx playwright test --project=desktop e2e/cart.spec.ts   # one spec, one shape

# Recommendation API, from AI/
uv sync
uv run pytest --cov                           # fails under 60 %

# Recommendation API mock, from mocks/reco-mock/
npm ci && npm test
```

Formatting, lint and types: README.md § Tests.
