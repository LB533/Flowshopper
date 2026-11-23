# Flowshopper site server (backend)

Express 5, TypeScript, Prisma 7 (PostgreSQL). See the root [README](../README.md) for
installation, configuration and launch.

## Commands

| Command | Purpose |
|---|---|
| `npm run dev` | Development server with reload (needs `DATABASE_URL`) |
| `npm run build` | Compile to `dist/` |
| `npm start` | Run `dist/index.js` |
| `npm test` | Unit tests (Vitest + Supertest) |
| `npm run coverage` | Tests with coverage; fails under 60 % |
| `npm run typecheck` | TypeScript check |
| `npx prisma generate` | Generate the Prisma client into `src/generated/` (not committed) |
| `npx prisma migrate dev --name <name>` | Create a migration after changing `prisma/schema.prisma` |

## Folder structure

The code is organized **by domain**: each module holds everything about one part of the site.

```
src/
├── app.ts              # creates the Express app and mounts each module's router
├── index.ts            # starts the HTTP server
├── config/
│   └── env.ts          # every environment variable, validated with zod
├── lib/
│   └── db.ts           # shared Prisma client
├── middlewares/        # cross-module middlewares (errors; later auth, consent)
├── modules/
│   └── health/         # GET /health, used by the Docker healthcheck
│       ├── health.routes.ts
│       ├── health.service.ts
│       ├── health.test.ts
│       └── health.service.test.ts
└── generated/          # Prisma client, generated, not committed
```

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

These follow the commit scopes in [CONTRIBUTING.md](../CONTRIBUTING.md). They do not exist yet.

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
