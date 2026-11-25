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
| `npm run lint` | ESLint (`eslint.config.js`, type-aware rules) |
| `npm run typecheck` | TypeScript check, tests included (`tsconfig.json`) |
| `npm run db:generate` | Generate the Prisma client into `src/generated/` (not committed) |
| `npm run db:migrate` | Development: create and apply a migration after changing `prisma/schema.prisma` |
| `npm run db:deploy` | Apply the committed migrations |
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
│   └── pseudonym.ts    # villager pseudonyms (HMAC-SHA256), used by the seed and the signup
├── middlewares/        # cross-module middlewares (errors; later auth, consent)
├── modules/
│   ├── health/         # GET /health, used by the Docker healthcheck
│   └── privacy/        # consents (append-only, latest row per purpose wins)
├── seed/               # CSV parsing (parse.ts, pure) and database import (run.ts)
│   └── __fixtures__/   # small fictional CSV files for the tests
├── test/               # integration test helpers and schema rule tests (*.int.test.ts)
└── generated/          # Prisma client, generated, not committed
```

Tests sit next to the code: `*.test.ts` are unit tests (database mocked), `*.int.test.ts` run on
PostgreSQL.

### Inside a module

| File | Role |
|---|---|
| `<module>.routes.ts` | Express `Router`: paths, middlewares, calls to the service. Mounted in `app.ts` |
| `<module>.controller.ts` | Optional: request/response handling when the routes file grows |
| `<module>.service.ts` | Business logic and database access. No `req` or `res` here |
| `<module>.schema.ts` | Input validation (zod) |
| `<module>.test.ts` | Tests, next to the code they test |

### Rules

- A module only imports another module through its service, never its routes.
- Only `config/env.ts` reads `process.env`.
- Only `lib/db.ts` creates the Prisma client.
- Errors thrown in a route reach `middlewares/error-handler.ts`, which never sends internal details
  to the client.
- A new module = a new folder in `modules/` + one `app.use()` line in `app.ts`.

### Planned modules

These follow the commit scopes in [CONTRIBUTING.md](../CONTRIBUTING.md). Only `privacy` has started
(consent service, no route yet); the others do not exist yet.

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
