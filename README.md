<!--
The project brief requires these 8 sections, with these exact titles and in this order:
Presentation, Prerequisites, Installation, Configuration, Launch, Tests, Documentation, Team.
An empty section counts as an undelivered document.
Only write what is true today; mark the rest TODO. List what remains with: grep -n "TODO" README.md
-->

# Flowshopper

## Presentation

Flowshopper is an online grocery store for the inhabitants of Nook island. It works on desktop and
phone, in portrait and landscape.

- It suggests a few products, each with a reason the customer can understand. A suggestion can
  always be ignored, and nothing is added to the cart without an action from the customer.
- It is designed for people who are not comfortable with computers or who have a disability.
- The site works with and without the recommendations.

| Part | Folder | Team |
|---|---|---|
| Store | `frontend/` | Web |
| Back-office | `backoffice/` | Web |
| Site server (API, payment webhooks, WebSockets, event collection) | `backend/` | Web |
| Traffic simulator | `backend/scripts/simulator/` | Web |
| Recommendation API mock | `mocks/reco-mock/` | Web |
| Recommendation system | `AI/` | AI |
| Recommendation evaluation | `AI/eval/` | AI |
| Site mock | `mocks/site-mock/` | AI |

The interface between the site and the recommendation system is described in
[`CONTRACT.md`](CONTRACT.md).

Everything runs locally, except payment, which uses a provider in test mode.

## Prerequisites

| Tool | Version | Why |
|---|---|---|
| Git | ≥ 2.40 | Version control |
| Node.js | ≥ 20 | Commit hook (husky + commitlint), needed by both teams |
| Docker with Docker Compose | Compose v2 | Runs the store, site server, recommendation API and PostgreSQL |
| Stripe account (test mode) | — | Payment test keys; free, no real payment |
| uv | any recent version | Recommendation system: trains the models and runs its tests; it downloads Python 3.13 itself |
| Node.js | 24 | Only to work without Docker or to run the tests of the store, the site server and the mock (the CI uses 24) |

The measures of docs/ARCHITECTURE.md § Performance were made on a machine with 16 threads and
14 GiB of RAM; no smaller machine has been measured yet. On disk, the images of the stack take
about 3.3 GB and the seeded database about 220 MB.

## Installation

```bash
git clone git@github.com:Lophi974/Miror_flowshoper.git
cd Miror_flowshoper
npm install   # installs the commit hook
```

The provided CSV files are **not in Git**. Put them in a `Data/` folder at the root of the
repository (ask the project team for them):

```
Data/flowshopper_catalog.csv    # products
Data/flowshopper_orders.csv     # purchase history
Data/flowshopper_users.csv      # preferences declared by the villagers
```

The seed stops with an explicit error if one of them, or one of their columns, is missing.

The other parts need nothing more to install: the store, the site server, the recommendation
API and its mock are built by `docker compose` (§ Launch). The back-office is part of the store
(`/backoffice`).

Recommendation models: they are not in Git. The training writes them from the CSV files, in one
command, before the first launch (§ Launch; AI/README.md § Training).

## Configuration

All the configuration of the site server and its database is in **`backend/.env`**:

```bash
cp backend/.env.example backend/.env
# then set POSTGRES_PASSWORD (any value, local only) before the first start,
# and PSEUDONYM_SECRET, PASSWORD_PEPPER and JWT_SECRET, each with its own value from:
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
# and RECO_API_KEY (uncomment it), with the same kind of value, also written in AI/.env
```

The other variables already have a value that works locally:

- `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET` are required, but the placeholders of the
  template (`sk_test_placeholder`, `whsec_placeholder`) start everything: only paying fails. Put
  your test keys there to pay (§ Launch > Payment webhooks).
- `SEED_DEMO_PASSWORD` stays commented unless you want the demo accounts; an empty value is
  refused.

Use test keys only. Never commit `backend/.env`. `docker-compose.yml` gives it only to the `db`,
`migrate`, `server` and `stripe-cli` services: the store and the recommendation API never receive it.

| Variable | Role | Example |
|---|---|---|
| `POSTGRES_USER` | PostgreSQL user | `flowshopper` |
| `POSTGRES_PASSWORD` | PostgreSQL password (local only). **Required**: PostgreSQL does not start without it. Set it before the first start: the database keeps its first password (see § Launch > Troubleshooting) | `change-me` |
| `POSTGRES_DB` | PostgreSQL database name | `flowshopper` |
| `DATABASE_HOST`, `DATABASE_PORT` | Where the database is, seen from your machine (`npm run db:*`, `npm run dev`). The URL is built from `POSTGRES_USER`, `POSTGRES_PASSWORD` and `POSTGRES_DB`, so the password is written only once. Inside Docker, compose sets `db` and `5432` | `localhost`, `5432` |
| `DATABASE_URL` | Optional: a full URL that replaces the variables above. Not to be set with Docker | — |
| `TEST_DATABASE_URL` | Test database of the integration tests (`db-test` service) | `postgresql://flowshopper_test:flowshopper_test@localhost:5434/flowshopper_test` |
| `PSEUDONYM_SECRET` | Secret key of the villager pseudonyms (HMAC-SHA256), at least 16 characters. Changing it changes every pseudonym | a 64-character random hex string |
| `PASSWORD_PEPPER` | Secret added to every password before hashing (bcrypt), never stored in the database, at least 32 characters. Changing it makes every password invalid | a 64-character random hex string |
| `JWT_SECRET` | Key that signs the login JWTs (HS256), at least 32 characters. Changing it logs everyone out | a 64-character random hex string |
| `STRIPE_SECRET_KEY` | Stripe secret key, **test mode only** (`sk_test_...`, a live key is refused). Stripe dashboard in test mode, Developers > API keys | `sk_test_...` |
| `STRIPE_WEBHOOK_SECRET` | Signing secret of the webhooks, printed by the Stripe CLI (see § Launch > Payment webhooks) | `whsec_...` |
| `SITE_ORIGIN` | Address of the store: the only origin allowed to call the server from a browser (CORS, write check) | `http://localhost:3000` |
| `SEED_DATA_DIR` | Folder of the provided CSV files, relative to `backend/` (`/data` inside Docker) | `../Data` |
| `SEED_INITIAL_STOCK` | Stock of a product when the catalog gives none | `50` |
| `SEED_DEMO_PASSWORD` | Optional: password of every demo account created by the seed (`v-0001@nook.test`…, `nook.admin@nook.test`…), at least 12 characters. Without it, the seed creates no account | — |
| `RECO_API_URL` | Optional: recommendation API. The site works without it | `http://localhost:8000` |
| `RECO_API_KEY` | Key sent to the recommendation API, the same value as in `AI/.env`. Without it, or without `RECO_API_URL`, the site shows its own best sellers | a 64-character random hex string |
| `SIMULATOR_KEY` | Optional. The requests that send it in `X-Simulator-Key` are marked simulated (traffic simulator, filtered in the back-office). Leave it unset in production | a 64-character random hex string |
| `LOG_LEVEL` | Log level of the server: `fatal`, `error`, `warn`, `info`, `debug`, `trace` or `silent` | `info` |

Published ports have defaults in `docker-compose.yml` and can be changed from the shell, for
example `POSTGRES_PORT=5433 docker compose up`:

| Variable | Role | Default |
|---|---|---|
| `POSTGRES_PORT` | PostgreSQL port on your machine (must match `DATABASE_PORT`) | `5432` |
| `TEST_POSTGRES_PORT` | Test database port on your machine | `5434` |
| `SERVER_PORT` | Site server port on your machine | `4000` |
| `SITE_PORT` | Store port on your machine | `3000` |
| `RECO_PORT` | Recommendation API port on your machine | `8000` |

### Recommendation API (`AI/.env`)

The recommendation API reads **`AI/.env`** only (`cp AI/.env.example AI/.env`), never
`backend/.env`. Never commit it.

| Variable | Role | Example |
|---|---|---|
| `RECO_API_KEY` | Key every call must send (`Authorization: Bearer …`, CONTRACT.md § 1), at least 32 characters; the same value as `RECO_API_KEY` in `backend/.env`. The API refuses to start without it | a 64-character random hex string |
| `MODELS_DIR` | Outside Docker only: folder of the files written by the training | `models` (in `AI/`) |
| `STATE_DIR` | Outside Docker only: what the API writes itself, such as the erased villagers. In Docker, the `reco-state` volume | `state` (in `AI/`) |

### Other parts

The store and the recommendation API mock have no `.env` file: `docker-compose.yml` sets their
variables.

| Variable | Part | Role | Value in Docker |
|---|---|---|---|
| `NEXT_PUBLIC_API_URL` | Store | Address of the site server for the browser, written into the build | `http://localhost:4000` (`SERVER_PORT`) |
| `API_URL` | Store | Address of the site server for the store's own server | `http://server:4000` |
| `RECO_MOCK_MODE` | Mock | `ok`, `slow`, `down` or `error` (§ Launch) | `ok` |
| `RECO_MOCK_DELAY_MS` | Mock | Delay of the `slow` mode | `1500` |
| `DATA_DIR` | Mock | Folder of the CSV files, outside Docker | `/data` (default `../../Data`) |

## Launch

Before the first launch, from the repository root (the CSV files must be in `Data/`, § Installation):

```bash
cp backend/.env.example backend/.env   # then fill it in (§ Configuration)
cp AI/.env.example AI/.env             # then set RECO_API_KEY, the same value as in backend/.env
(cd AI && uv sync --group train && uv run --group train python -m reco.train)  # ~20 s, every model
```

Then start everything:

```bash
docker compose up --build
```

This starts PostgreSQL (`db`), the migrations and the seed (`migrate`), the site server (`server`),
the recommendation API (`reco`) and the store (`site`). The store works without `reco`: without its
key or its model files, it shows its fallback.

If port 5432 is already used on your machine, choose another one in a `.env` file at the repository
root, which compose reads and Git ignores (for example `POSTGRES_PORT=5433`; not 5434, the port
of `db-test`), and set the same value as `DATABASE_PORT` in `backend/.env`.

For front-end work, `docker compose --profile dev up site-dev` runs the store with `next dev` on the
mounted `frontend/`: a saved file shows at once. It uses the same port as `site`: start one or the
other.

Before the site server starts, the `migrate` service applies the Prisma migrations of
`backend/prisma/migrations/`, then runs the seed from `Data/` (about 40 s the first time, a few
seconds afterwards: the seed is idempotent and never overwrites live stock, preferences or
orders). On an empty database this gives a ready store. The home page shows whether it can reach
the site server and the database. Stop everything with `docker compose down`; add `-v` to also
delete the database.

The recommendation API needs its key (§ Configuration > Recommendation API) and its model files,
which are not part of the images: the training writes them to `AI/models/`, mounted read-only into
the API (AI/README.md § Training). Without the model files, the API still starts, `GET /health`
answers `"modelReady": false` and every recommendation route answers `503`: the site shows its
fallback, its own best sellers (`GET /recommendations/:type` answers `"fallback": true`). Without
`RECO_API_KEY`, it refuses to start; the rest of the stack works without it.

To check the recommendations, with the stack running (`npm run reco:smoke` asks the site server
for each list, as a visitor, and says where it came from):

```bash
cd backend
npm run reco:smoke -- ai         # the lists come from the AI
docker compose stop reco
npm run reco:smoke -- fallback   # the store's best sellers, in under 1.5 s
docker compose start reco        # the AI is used again within 30 s
```

To check the AI alone, like the site would talk to it (events, erasure), run
`npm run reco:site-mock` in `backend/` while `reco` is running (CONTRACT.md § 8).

To work without the AI, the **recommendation API mock** (`mocks/reco-mock/`, CONTRACT.md § 8)
takes its place: the same routes, port and name `reco` on the Docker network, so the site server
talks to it unchanged. It answers every type of the contract from fixed rules on the CSV files of
`Data/` (real product ids, reasons, the allergen, stock and exclusion rules), takes the events and
the erasures, and needs no trained model. `RECO_MOCK_MODE` tests the site's fallback:

```bash
docker compose stop reco                                       # one or the other, not both
docker compose --profile reco-mock up -d reco-mock             # ok: it answers
RECO_MOCK_MODE=slow docker compose --profile reco-mock up -d reco-mock   # after 1.5 s (RECO_MOCK_DELAY_MS)
RECO_MOCK_MODE=down docker compose --profile reco-mock up -d reco-mock   # closes every connection
RECO_MOCK_MODE=error docker compose --profile reco-mock up -d reco-mock  # 500 on every /v1 route
docker compose --profile reco-mock stop reco-mock && docker compose start reco   # back to the AI
```

It reads `RECO_API_KEY` from `AI/.env`, like the AI. Without Docker:
`cd mocks/reco-mock && npm ci && RECO_API_KEY=… npm start` (Node 24, `DATA_DIR`: `../../Data`).

Without Docker, for development with hot reload (PostgreSQL still runs in Docker):

```bash
docker compose up -d db
cd backend && npm install
npm run db:generate && npm run db:deploy && npm run db:seed
npm run dev                     # reads backend/.env
# In another terminal, from the repository root:
cd frontend && npm install && npm run dev
```

Database commands, from `backend/`:

| Command | Purpose |
|---|---|
| `npm run db:generate` | Generate the Prisma client into `src/generated/prisma` (not committed) |
| `npm run db:migrate` | Development: create and apply a migration after changing `prisma/schema.prisma` |
| `npm run db:deploy` | Apply the committed migrations (`prisma migrate deploy`) |
| `npm run db:check` | Check that `schema.prisma` matches the migrations (needs `db-test`) |
| `npm run db:seed` | Fill the database from the CSV files (idempotent) |
| `npm run db:reset` | Development only: drop the database, re-apply the migrations, then seed |

| Part | Command | URL or port |
|---|---|---|
| Store | `docker compose up site` | http://localhost:3000 |
| Store with hot reload | `docker compose --profile dev up site-dev` | http://localhost:3000 |
| Site server | `docker compose up server` | http://localhost:4000/health |
| PostgreSQL | `docker compose up db` | `localhost:5432` (or `POSTGRES_PORT`) |
| Back-office | Started with the store; staff accounts `nook.admin@nook.test`, `nook.store@…`, `nook.data@…`, `nook.analyst@…` with `SEED_DEMO_PASSWORD` | http://localhost:3000/backoffice |
| Traffic simulator | `cd backend && npm run simulate` (docs/SIMULATOR.md) | → http://localhost:4000 |
| Performance measures | `cd backend && npm run perf:reco` / `perf:load`, `cd frontend && npm run perf:lighthouse` (docs/ARCHITECTURE.md § Performance) | — |
| Payment webhook forwarding | `docker compose --profile stripe up stripe-cli` | → http://server:4000/stripe/webhook |
| Recommendation API mock | `docker compose --profile reco-mock up reco-mock`, instead of `reco` | http://localhost:8000 |
| Recommendation API | `docker compose up reco` | http://localhost:8000 |

To run the stable version of the other team's work: `git checkout main && git pull`, then the
commands above. If anything else is needed, it is a README bug.

### Troubleshooting

First look at the state of the services and at their last logs:

```bash
docker compose ps -a                    # db and server "healthy", migrate "Exited (0)"
docker compose logs db --tail 20
docker compose logs migrate --tail 20
```

| Symptom | Cause | Fix |
|---|---|---|
| `db` stops at once: "superuser password is not specified" | `POSTGRES_PASSWORD` is empty in `backend/.env` | Set it, then start again |
| "password authentication failed", with the right password | The password was changed after the first start: the database volume keeps the first one | `docker compose down -v`, then start again. It deletes the local database (accounts, carts and orders made on the site); the seed fills it again |
| "port is already allocated" or "address already in use" on 5432 | Another PostgreSQL runs on your machine | Put a free port in a `.env` file at the repository root (`POSTGRES_PORT=5433`; not 5434, the port of `db-test`), and the same `DATABASE_PORT` in `backend/.env` |
| `migrate` exits with an error | A CSV file or one of its columns is missing in `Data/` (the error names it), or the database is unreachable | Check `Data/` (§ Installation), then the `db` logs |
| `reco` restarts with "exec format error" | Its image was built while Docker's disk was full: a file was written empty | `docker builder prune`, then `docker compose build --no-cache reco` |
| `mounts denied: The path … is not shared from the host` | Docker Desktop only shares some folders (your home folder, not `/tmp`) | Clone the repository under your home folder, or add its folder in Docker Desktop > Settings > Resources > File sharing |
| `Invalid environment variables` in the `migrate` or `server` logs | A required variable of `backend/.env` is missing, or set to an empty value | Fill in the variables named in the message (§ Configuration); comment out an optional one rather than leaving it empty |
| `npm run dev` or `npm run db:*` cannot reach the database | `DATABASE_PORT` differs from the published port | Use the same value as `POSTGRES_PORT` (5432 by default) |
| A database client (DBeaver, psql) finds nothing | It points to another port, or to the other PostgreSQL of the machine | Use `localhost` and the port of `POSTGRES_PORT` (5432 by default), with the user and password of `backend/.env` |

### Payment webhooks

Payments use Stripe in **test mode**: no real money moves. An order is confirmed only by the
webhook that Stripe sends to `/stripe/webhook`. Locally, the Stripe CLI receives these webhooks and
forwards them to the server.

1. Create a Stripe account, switch the dashboard to test mode and copy the secret key
   (`sk_test_...`) into `STRIPE_SECRET_KEY` in `backend/.env`.
2. Get the webhook signing secret. It stays the same for a given key:

   ```bash
   docker compose run --rm --no-deps --entrypoint sh stripe-cli \
     -c 'stripe listen --api-key "$STRIPE_SECRET_KEY" --print-secret'
   ```

   Copy the `whsec_...` it prints into `STRIPE_WEBHOOK_SECRET`, then restart the server.
3. Start the server, then the forwarding in another terminal:

   ```bash
   docker compose up --no-build --scale reco=0 server
   docker compose --profile stripe up stripe-cli
   ```

   `--no-build`: build the images first (§ Launch).
4. Try a payment (until the cart exists, a script opens the checkout of a seed villager):

   ```bash
   cd backend && npm run payment:try
   ```

   Open the printed URL and pay with the test card. The server logs the webhook, and the order
   moves to `CONFIRMED`:

   ```bash
   docker compose exec db sh -c \
     'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "SELECT id, status FROM \"Order\" ORDER BY \"createdAt\" DESC LIMIT 1"'
   ```

   `stripe trigger checkout.session.completed` also sends an event, but for a session that has
   no order here: the server only logs "Paid checkout session has no order".

With `npm run dev` (server on your machine), install the
[Stripe CLI](https://docs.stripe.com/stripe-cli) and run instead:

```bash
stripe listen --api-key "$STRIPE_SECRET_KEY" \
  --events checkout.session.completed,checkout.session.async_payment_succeeded,checkout.session.async_payment_failed,checkout.session.expired \
  --forward-to localhost:4000/stripe/webhook
```

Test card: `4242 4242 4242 4242`, any future date, any CVC. Others are listed in the
[Stripe docs](https://docs.stripe.com/testing).

## Tests

Every Pull Request is checked by the CI (`.github/workflows/ci.yml`, details in CONTRIBUTING.md
§ Continuous integration): commit messages and title, target branch, backend and store lint, types,
build and tests, the recommendation API's tests, and the Docker images. A Pull Request is never merged while the CI is red.

The same checks, locally. Site server, from `backend/`:

```bash
npm run format:check         # Prettier (npm run format fixes it)
npm run lint                 # ESLint
npm run typecheck            # TypeScript, tests included
npm test                     # unit tests, no database needed
docker compose --profile test up -d db-test   # test database, in memory
npm ci --prefix ../mocks/reco-mock            # the integration tests start the reco mock
npm run test:integration     # routes, services, seed and schema rules on PostgreSQL
npm run coverage             # all tests; fails under 60 %
```

The integration tests empty every table: they refuse to run on a database whose name does not
contain "test".

Recommendation API mock, from `mocks/reco-mock/` (no CSV file needed: it has its own test data).
The site server's integration tests start it too, to test the site against it in each mode
(`src/modules/recommendations/reco-mock.int.test.ts`):

```bash
npm ci
npm run format:check && npm run typecheck
npm test                     # every type, the rules of CONTRACT.md § 3, events, erasure, the 4 modes
```

Recommendation API, from `AI/` (no CSV file or trained model needed, except for the latency test,
which is skipped without the model):

```bash
uv sync
uv run pytest                # API format, key, errors, allergen and diet filters, erasure, Buy it again
```

The AI cases have their own tests: the allergens (`test_filters.py`, and
`test_rules_all_routes.py` on every route: never a declared allergen nor an `UNKNOWN` status),
the cold start (`test_cold_start.py`, `test_cold_start_api.py`: a villager without history
gets the best sellers, those of their favorite categories first), and erasure (`test_erasure.py`).

Store, from `frontend/`:

```bash
npm run format:check         # Prettier (npm run format fixes it)
npm run lint                 # ESLint, with the strict accessibility rules (jsx-a11y)
npm test                     # unit tests (Vitest + Testing Library)
npm run build                # production build, also checks the types
npx playwright install chromium   # once
npm run e2e                  # end-to-end tests on desktop and phone, with axe (after the build)
```

Docker images, from the repository root: `docker compose build migrate server site`.

## Documentation

| Document | Content | Team |
|---|---|---|
| [`CONTRIBUTING.md`](CONTRIBUTING.md) | Branches, commits, Pull Requests, review, merge rules | Both |
| [`CONTRACT.md`](CONTRACT.md) | Interface contract between the site and the recommendation system | Both |
| [`DECISIONS.md`](DECISIONS.md) | Decisions taken by both teams | Both |
| [`AI/eval/DATA.md`](AI/eval/DATA.md) | Provided data: columns, identifiers, allergens, import | Both |
| [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) | Overview, components, data flows (with the fallback), data model, technical choices, performance, known limits | Web |
| [`docs/ACCESSIBILITY.md`](docs/ACCESSIBILITY.md) | Accessibility: target profiles, the audit (#51), the declared needs (#48), the checks and the known limits | Web |
| [`docs/PRIVACY.md`](docs/PRIVACY.md) | Data register, minimization, consents, pseudonyms and roles, rights, third parties, GDPR, known limits | Web |
| [`docs/PAYMENT.md`](docs/PAYMENT.md) | Payment: provider, flow, webhooks, local testing | Web |
| [`docs/BUY_AGAIN.md`](docs/BUY_AGAIN.md) | Buy it again: protocol, features, models, threshold, rules, results | AI |
| [`docs/INSTRUMENTATION.md`](docs/INSTRUMENTATION.md) | Purposes, event catalog, collection, failures, the 4 back-office views, decisions from the data | Web |
| [`docs/SIMULATOR.md`](docs/SIMULATOR.md) | Traffic simulator: villagers, profiles, marking, summary, limits | Web |
| [`docs/TESTING.md`](docs/TESTING.md) | Strategy, unit, end-to-end and accessibility tests, coverage, CI, manual checks, commands | Web |

## Team

| Member | Team | Main parts |
|---|---|---|
| TODO | TODO | TODO |
