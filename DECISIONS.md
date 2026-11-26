# Decisions

Decisions taken by both teams (AI and Web), newest first. Every question that both teams must
settle ends with an entry here. See [CONTRIBUTING.md](CONTRIBUTING.md).

Each entry has: Date and title, Context, Positions, Decision, Impact, Contract change.

---

## 2026-11-25 — Database migration rules

**Context.** The schema will change with every new module. Without shared rules, two branches can
create conflicting migrations, a merged migration can be edited (the databases that applied it
then diverge), or `schema.prisma` can change without a migration. See issue #18.

**Positions.**

- Proposed by the repository admin.
- Web team: TODO: confirm in the review of this PR.
- AI team: not concerned, except when a shared identifier changes (contract PR).

**Decision.** The rules are in [backend/CODING.md § Migrations](backend/CODING.md):

1. A merged migration is never edited, renamed or deleted: it is fixed by a new migration.
2. One migration per Pull Request, in snake_case with a verb (`add_cart_tables`). Never
   `prisma db push`.
3. When two branches add a migration, the one merged second deletes its own migration and
   creates it again after rebasing, so that it comes last.
4. Removing or renaming a column or a table takes two Pull Requests (add and use the new one,
   then remove the old one).
5. Manual SQL only for what Prisma cannot describe, with a `-- Manual:` comment. Data copies go
   in the migration.
6. A schema PR keeps the seed working, updates docs/ARCHITECTURE.md § Data model, is tried from
   an empty database, and is a contract PR if a shared identifier changes.
7. The CI checks rules 1 and 3 (`.github/scripts/check-migrations.sh`) and that `schema.prisma`
   matches the migrations (`npm run db:check`, with a shadow database).

**Impact.** `backend/CODING.md`; CONTRIBUTING.md §6; the PR template (database schema checks);
README.md and `backend/README.md` (`db:check`); `backend/.env.example` (`SHADOW_DATABASE_URL`);
the `db-test` service creates the shadow database; the CI.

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
