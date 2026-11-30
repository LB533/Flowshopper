# Flowshopper site server (backend)

Express 5, TypeScript, Prisma 7 (PostgreSQL). See the root [README](../README.md) for
installation, configuration and launch.

## Commands

Configuration: `backend/.env` (copy `backend/.env.example`, see the root README § Configuration).

| Command | Purpose |
|---|---|
| `npm run dev` | Development server with reload (reads `backend/.env`) |
| `npm run build` | Compile to `dist/` (`tsconfig.build.json`: without the tests) |
| `npm start` | Run `dist/index.js` |
| `npm test` | Unit tests (Vitest + Supertest), no database needed |
| `npm run test:integration` | Integration tests on the `db-test` service |
| `npm run coverage` | All tests with coverage; fails under 60 % (needs `db-test`) |
| `npm run lint` | ESLint (`eslint.config.js`, type-aware rules and the limits of [CODING.md](CODING.md)) |
| `npm run format` | Format the code with Prettier (`npm run format:check` only checks, like the CI) |
| `npm run typecheck` | TypeScript check, tests included (`tsconfig.json`) |
| `npm run db:generate` | Generate the Prisma client into `src/generated/` (not committed) |
| `npm run db:migrate` | Development: create and apply a migration after changing `prisma/schema.prisma` |
| `npm run db:deploy` | Apply the committed migrations |
| `npm run db:check` | Check that `schema.prisma` matches the migrations (needs `db-test`; also in the CI) |
| `npm run db:seed` | Fill the database from the provided CSV files (idempotent) |
| `npm run db:reset` | Development only: drop the database, re-apply the migrations, then seed |

## Folder structure

The code is organized **by domain**: each module holds everything about one part of the site.

```
prisma/
├── schema.prisma       # database schema (see docs/ARCHITECTURE.md § Data model)
├── migrations/         # committed SQL migrations
└── seed.ts             # entry point of `prisma db seed`
prisma.config.ts        # Prisma CLI configuration (URL, migrations, seed command)
src/
├── app.ts              # creates the Express app and mounts each module's router
├── index.ts            # starts the HTTP server
├── config/
│   ├── env.ts          # every environment variable, validated with zod
│   └── database-url.ts # builds the database URL from POSTGRES_* (password written once)
├── lib/
│   ├── db.ts           # shared Prisma client (one instance per process)
│   ├── http-error.ts   # HttpError(status, message), sent by the error middleware
│   ├── logger.ts       # shared logger (pino), never with personal data
│   ├── password.ts     # password hashing: HMAC pepper, then bcrypt with its own salt
│   └── pseudonym.ts    # villager pseudonyms (HMAC-SHA256), used by the seed and the signup
├── middlewares/        # cross-module middlewares
│   ├── auth.ts         # session cookie, requireAuth, requireRole
│   ├── check-origin.ts # refuses writes that do not come from the store (CSRF)
│   ├── rate-limit.ts   # at most 5 sign-up or login attempts per minute per IP and email
│   └── error-handler.ts
├── modules/
│   ├── auth/           # sign-up, login, logout, me; sessions (JWT + AuthSession row)
│   ├── cart/           # GET /cart, PUT/DELETE /cart/items/:productId, DELETE /cart (villagers only)
│   ├── health/         # GET /health, read by the store
│   ├── payment/        # Stripe checkout and webhooks (docs/PAYMENT.md)
│   ├── products/       # GET /products (search bar and filters), /products/filters, /products/:id
│   └── privacy/        # consents (append-only, latest row per purpose wins)
├── seed/               # CSV parsing (parse.ts, pure) and database import (run.ts)
│   └── __fixtures__/   # small fictional CSV files for the tests
├── test/               # integration test helpers and schema rule tests (*.int.test.ts)
├── types/              # Express type additions (res.locals.account)
└── generated/          # Prisma client, generated, not committed
```

Tests sit next to the code: `*.test.ts` are unit tests (no database), `*.int.test.ts` run on
PostgreSQL.

### Inside a module

| File | Role |
|---|---|
| `<module>.routes.ts` | Express `Router`, paths only: one line per route (`path → middlewares → controller`). Mounted in `app.ts` |
| `<module>.controller.ts` | One function per route: validation, call to the service, response |
| `<module>.service.ts` | Business logic and database access. No `req` or `res` here |
| `<module>.schemas.ts` | Input validation (zod) and the types it gives |
| `<module>.*.test.ts` | Tests, next to the code they test |

The rules (responses, errors, naming, tests, logs…) are in [CODING.md](CODING.md). A new
module = a new folder in `modules/` + one `app.use()` line in `app.ts`.

### Planned modules

These follow the commit scopes in [CONTRIBUTING.md](../CONTRIBUTING.md). `auth`, `cart`,
`health`, `payment` and `products` exist; `privacy` has started (consent service, no route yet);
the others do not exist yet.

| Module | Scope | Content |
|---|---|---|
| `auth` | `auth` | Accounts, sessions |
| `products` | `search` | Catalog and search |
| `cart` | `cart` | Cart and orders |
| `payment` | `payment` | Payment and payment webhooks |
| `events` | `instrumentation` | Event collection (only with consent) |
| `privacy` | `privacy` | Consents, data export and erasure |
| `recommendations` | `site` | Client of the recommendation API; the site works without it |
| `realtime` | `realtime` | WebSockets |
