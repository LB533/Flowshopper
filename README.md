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
| Traffic simulator | `simulator/` | Web |
| Recommendation API mock | `mocks/reco-mock/` | Web |
| Recommendation system | `AI/` | AI |
| Recommendation evaluation | `AI/eval/` | AI |
| Site mock | `mocks/site-mock/` | AI |

The interface between the site and the recommendation system is described in
[`CONTRACT.md`](CONTRACT.md) (TODO: to be written).

Everything runs locally, except payment, which uses a provider in test mode.

## Prerequisites

| Tool | Version | Why |
|---|---|---|
| Git | ≥ 2.40 | Version control |
| Node.js | ≥ 20 | Commit hook (husky + commitlint), needed by both teams |
| Docker with Docker Compose | Compose v2 | Runs the store, site server, recommendation API and PostgreSQL |

TODO: list the other tools needed by each part, and the minimum machine (CPU, RAM, disk).

## Installation

```bash
git clone git@github.com:Lophi974/Miror_flowshoper.git
cd Miror_flowshoper
npm install   # installs the commit hook
```

TODO: installation steps for each part (store, back-office, server, simulator, recommendation
system, mocks).

TODO: how to get or rebuild the models. Model weights are never committed.

## Configuration

```bash
cp .env.example .env
```

Use test keys only. Never commit `.env`.

| Variable | Role | Example |
|---|---|---|
| `POSTGRES_USER` | PostgreSQL user | `flowshopper` |
| `POSTGRES_PASSWORD` | PostgreSQL password (local only) | `change-me` |
| `POSTGRES_DB` | PostgreSQL database name | `flowshopper` |
| `POSTGRES_PORT` | PostgreSQL port on the host | `5432` |
| `SERVER_PORT` | Site server port on the host | `4000` |
| `SITE_PORT` | Store port on the host | `3000` |
| `RECO_PORT` | Recommendation API port on the host | `8000` |

`docker-compose.yml` builds `DATABASE_URL` from the PostgreSQL variables and passes it to the
site server. Inside Docker, services reach each other by name (`db`, `server`, `reco`).

TODO: the variables of each part (payment test keys, etc.) once they exist.

## Launch

Start the store, the site server and PostgreSQL with Docker:

```bash
cp .env.example .env
docker compose build site server migrate
docker compose up --scale reco=0 site
```

`migrate` applies the Prisma migrations of `backend/prisma/` before the site server starts. The
store home page shows whether it can reach the site server and the database. Stop everything with
`docker compose down`. If port 5432 is already used on your machine, change `POSTGRES_PORT` in
`.env`.

TODO: `AI/` has no code yet, so the `reco` image does not build. Once it has a `requirements.txt`,
`app/main.py` and a `GET /health` route, the whole stack starts with `docker compose up --build`.
Model weights are not part of the images: put them in `AI/models/`, which is mounted read-only
into the recommendation API.

Without Docker, for development with hot reload (PostgreSQL still runs in Docker):

```bash
docker compose up -d db
cd backend && npm install && npx prisma generate
DATABASE_URL=postgresql://flowshopper:change-me@localhost:5432/flowshopper npm run dev
# In another terminal, from the repository root:
cd frontend && npm install && npm run dev
```

| Part | Command | URL or port |
|---|---|---|
| Store | `docker compose up site` | http://localhost:3000 |
| Site server | `docker compose up server` | http://localhost:4000/health |
| PostgreSQL | `docker compose up db` | `localhost:5432` |
| Back-office | TODO | TODO |
| Traffic simulator | TODO | TODO |
| Payment webhook forwarding | TODO | TODO |
| Recommendation API mock | TODO | TODO |
| Recommendation API | `docker compose up reco` | http://localhost:8000 |

To run the stable version of the other team's work: `git checkout main && git pull`, then the
commands above. If anything else is needed, it is a README bug.

## Tests

Site server (unit tests, no database needed):

```bash
cd backend
npm test            # Vitest + Supertest
npm run coverage    # fails under 60 %
```

TODO: store tests, end-to-end tests (including the phone screen), accessibility checks, and the
AI cases (allergens, cold start).

## Documentation

| Document | Content | Team |
|---|---|---|
| [`CONTRIBUTING.md`](CONTRIBUTING.md) | Branches, commits, Pull Requests, review, merge rules | Both |
| `CONTRACT.md` | Interface contract between the site and the recommendation system. TODO: to be written | Both |
| [`DECISIONS.md`](DECISIONS.md) | Decisions taken by both teams | Both |
| `docs/ARCHITECTURE.md` | Architecture. TODO: to be written | Web |
| `docs/ACCESSIBILITY.md` | Accessibility. TODO: to be written | Web |
| `docs/PRIVACY.md` | Personal data and consents. TODO: to be written | Web |
| `docs/PAYMENT.md` | Payment. TODO: to be written | Web |
| `docs/INSTRUMENTATION.md` | Event collection. TODO: to be written | Web |
| `docs/SIMULATOR.md` | Traffic simulator. TODO: to be written | Web |
| `docs/TESTING.md` | Test strategy. TODO: to be written | Web |

## Team

| Member | Team | Main parts |
|---|---|---|
| TODO | TODO | TODO |
