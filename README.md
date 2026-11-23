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
| Store | `web/site/` | Web |
| Back-office | `web/backoffice/` | Web |
| Site server (API, payment webhooks, WebSockets, event collection) | `web/server/` | Web |
| Traffic simulator | `simulator/` | Web |
| Recommendation API mock | `mocks/reco-mock/` | Web |
| Recommendation system | `reco/` | AI |
| Recommendation evaluation | `reco/eval/` | AI |
| Site mock | `mocks/site-mock/` | AI |

The interface between the site and the recommendation system is described in
[`CONTRACT.md`](CONTRACT.md) (TODO: to be written).

Everything runs locally, except payment, which uses a provider in test mode.

## Prerequisites

| Tool | Version | Why |
|---|---|---|
| Git | ≥ 2.40 | Version control |
| Node.js | ≥ 20 | Commit hook (husky + commitlint), needed by both teams |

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
| TODO | TODO | TODO |

## Launch

| Part | Command | URL or port |
|---|---|---|
| Store | TODO | TODO |
| Back-office | TODO | TODO |
| Traffic simulator | TODO | TODO |
| Payment webhook forwarding | TODO | TODO |
| Recommendation API mock | TODO | TODO |
| Recommendation API | TODO | TODO |

To run the stable version of the other team's work: `git checkout main && git pull`, then the
commands above. If anything else is needed, it is a README bug.

## Tests

TODO: commands for unit tests, end-to-end tests (including the phone screen), coverage (≥ 60 %),
accessibility checks, and the AI cases (allergens, cold start).

## Documentation

| Document | Content | Team |
|---|---|---|
| [`CONTRIBUTING.md`](CONTRIBUTING.md) | Branches, commits, Pull Requests, review, merge rules | Both |
| `CONTRACT.md` | Interface contract between the site and the recommendation system. TODO: to be written | Both |
| `DECISIONS.md` | Decisions taken by both teams. TODO: to be written | Both |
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
