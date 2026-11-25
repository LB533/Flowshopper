# Decisions

Decisions taken by both teams (AI and Web), newest first. Every question that both teams must
settle ends with an entry here. See [CONTRIBUTING.md](CONTRIBUTING.md).

Each entry has: Date and title, Context, Positions, Decision, Impact, Contract change.

---

## 2026-11-25 — Continuous integration on every Pull Request

**Context.** At the start of the project, GitHub Actions checks were left out on purpose: commit
messages were only checked locally, and the reviewers checked the rest by hand. With a database,
integration tests and Docker images, a reviewer can no longer check by hand that everything still
passes, and two Pull Requests were already merged differently from the rules.

**Positions.**

- Proposed by the repository admin.
- AI team: TODO: confirm in the review of this PR.
- Web team: TODO: confirm in the review of this PR.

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
- AI team: TODO: confirm in the review of this PR (the shared identifiers are unchanged).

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
