# Recommendation system (AI)

Python 3.13, managed with [uv](https://docs.astral.sh/uv/): dependencies are declared in
`pyproject.toml` and pinned in `uv.lock` (committed). uv creates the virtual environment in
`AI/.venv` (not committed) and downloads Python 3.13 itself if needed.

| Folder | Content |
|---|---|
| `app/` | The recommendation API (FastAPI), following [CONTRACT.md](../CONTRACT.md) |
| `reco/` | Code shared by training and API: allergen and diet filters, erasures, per feature its features, reasons and training (Buy it again, Similar products, Popular, Usual), and the shared evaluation (`reco/eval/`) |
| `eval/` | `DATA.md`, the summary of the provided data, `RESULTS.md`, the comparison of every feature with its baseline, and `results/`, the metrics of each feature (JSON) |
| `tests/` | pytest tests of the API and the filters |
| `notebooks/` | Studies (exploration, Buy it again, Similar products) |
| `models/` | Files written by the training, read by the API (not committed) |
| `state/` | What the API writes itself, such as erased villagers (not committed) |

## Installation

Install uv once (for example `pipx install uv`), then from `AI/`:

```bash
uv sync --group notebooks --group train                 # .venv with the API, training and notebook libraries
uv run nbstripout --install --attributes .gitattributes # once per clone, see below
cp .env.example .env                                    # then set RECO_API_KEY (README.md § Configuration)
```

`nbstripout` removes the outputs of the notebooks when they are committed: the provided CSV files
are not in Git, and outputs would copy parts of them. Its Git filter is set in `.git/config`, which
is not shared: every clone must run the command above once.

## Training

The API serves **precomputed files**: each training reads the CSV files (`Data/` at the repository
root, or `DATA_DIR`), does the heavy work once, and writes `models/<feature>/` (`serving.joblib` and
`meta.json`). The API loads them at startup and only reads them afterwards, which keeps every answer
under a few milliseconds.

`models/` is **not in Git** (no model weights, no data derived from the CSV files): every clone, and
every machine that runs Docker, trains once. A route whose files are missing answers `503` "model not
ready" and the site shows its fallback; `GET /health` lists the types that are loaded.

Train everything (about 30 s), then restart the API:

```bash
uv run --group train python -m reco.train
```

| Folder | Training | Routes |
|---|---|---|
| `models/buy_again/` | `reco.buy_again.train` | `buy-again` |
| `models/similar/` | `reco.similar.train` | `similar`, `replace` |
| `models/popular/` | `reco.popular.train` | `popular`, `cold-start`, `search-rerank` |
| `models/usual/` | `reco.usual.train` | `usual`, and `search-rerank` for the villager's products |
| `models/for_you/` | `reco.for_you.train` | `for-you`, and `search-rerank` for the new products |

Train again when the CSV files or the catalog change, and after erasures: every training leaves out
the villagers listed in `state/`. The same data gives the same files (fixed seed).

Each training on its own, Buy it again first (about 20 s):

```bash
uv run --group train python -m reco.buy_again.train
```

It refits the model chosen in `notebooks/02_buy_again.ipynb` (seed fixed: the same data gives the
same model), leaves out the orders of the erased villagers listed in `state/`, scores every
villager's next order and writes `models/buy_again/` (`serving.joblib`, `model.joblib`,
`meta.json` with the version, threshold and validation metrics). Restart the API to load them.

```bash
uv run --group train python -m reco.similar.train
```

Similar products (`similar` and `replace` routes) learn nothing from the villagers: the training
precomputes, from the catalog only, the text and numeric similarities of every pair of products
with the choices of `notebooks/03_similar_products.ipynb`, and writes `models/similar/`
(`serving.joblib`, `meta.json` with the version, the weights and the catalog's fingerprint) in
under a second. Run it again when the catalog changes, then restart the API.

Popular and Usual (`notebooks/04_popular_usual.ipynb`) need no model, only the CSV files (about 2 s):

```bash
uv run python -m reco.popular.train   # models/popular/: the most purchases over the last 30 days
uv run python -m reco.usual.train     # models/usual/: each villager's products, frequency × recency (half-life 30 days)
```

Picked for you (`notebooks/06_for_you.ipynb`): item-based kNN on every order, each villager's 50 best
products never bought, with the product behind each reason (about 2 s):

```bash
uv run --group train python -m reco.for_you.train   # models/for_you/
```

## Evaluation

Every feature is measured with the same protocol (docs/BUY_AGAIN.md § Evaluation protocol, in
`reco/eval/protocol.py`): split by date, the first order of each villager in September 2026
(validation) or October 2026 (test, held out), every product of that order is relevant, and
Precision@k, Recall@k and NDCG@k for k = 3 and 5, with the coverage, the share of the catalog
shown and the popularity of the suggestions.

```bash
uv run python -m reco.eval run --feature baseline            # validation month
uv run python -m reco.eval run --feature baseline --final    # held-out test month, once
```

A feature is a function of `reco/eval/recommenders.py` (history before the cut-off, villagers →
ranked products). The summary goes to `eval/results/<feature>-<split>.json`, for the final
comparison. `baseline` is the "usual products" baseline of Buy it again (frequency × recency),
`popular` and `usual` the definitions chosen in `notebooks/04_popular_usual.ipynb`.

[`eval/RESULTS.md`](eval/RESULTS.md): every feature, its baseline, the approaches compared, the
choice and its figures on the test month, with the response times.

## API

```bash
set -a && . ./.env && set +a      # RECO_API_KEY
uv run uvicorn app.main:app --reload
```

http://localhost:8000/health, and the OpenAPI schema at http://localhost:8000/docs. With Docker:
README.md § Launch.

| Route | State |
|---|---|
| `GET /health` | Built: no key; `models` gives the version of each loaded type, `modelReady` is true once one model is loaded |
| `POST /v1/recommendations/buy-again` | Built ([docs/BUY_AGAIN.md](../docs/BUY_AGAIN.md)) |
| `POST /v1/recommendations/{similar, replace}` | Built: model 3 of `notebooks/03_similar_products.ipynb`, on the same shelf; reason code `SAME_KIND` |
| `POST /v1/recommendations/popular` | Built: the most purchases over the last 30 days, the same for everyone (no consent needed), filtered on allergens and diets; reason code `BEST_SELLER` |
| `POST /v1/recommendations/cold-start` | Built: for a villager without any order, the popular list where the declared favorite categories go up (`notebooks/05_cold_start.ipynb`), served from the files of Popular; reason codes `FAVORITE_CATEGORY` and `BEST_SELLER` |
| `POST /v1/recommendations/usual` | Built: the villager's own products, frequency × recency (half-life 30 days), filtered on allergens; the reason codes of Buy it again |
| `POST /v1/recommendations/for-you` | Built: products the villager never bought, from what similar villagers buy (item-based kNN, `notebooks/06_for_you.ipynb`), filtered on allergens and diets; reason code `ALSO_BOUGHT` |
| `POST /v1/recommendations/search-rerank` | Built: the site's results with the villager's products first, then Picked for you, then the best sellers (`notebooks/07_search_rerank.ipynb`), from the models already loaded; a visitor keeps the site order, minus what the rules forbid |
| `POST /v1/events` | Built: each event checked on its own, stored in `state/events.sqlite3` or rejected with its reason; `reco_dismissed` leaves the product out of that villager's lists (not of their own search), `stock_changed` to 0 leaves it out of every list until a newer event brings it back |
| `DELETE /v1/villagers/{villagerId}` | Built: recorded in `state/` before the `200`, the villager's events deleted, forgotten by the loaded models, left out of the next training; later events about them are rejected |

Every error follows the contract's format (`success`, `code`, `message`, `errors` per field),
without internal details. The response items carry `score`, `reasonCode`, `reasonParams` and
`reason` (English), and the data an `emptyReason`; allergen and diet tokens outside the closed lists
are refused with `400`. Both are proposed to CONTRACT.md in #74 (PR #75).

## Tests

```bash
uv run pytest
```

No CSV file or model needed: Buy it again, Similar products, Popular and Usual are tested on small
fictitious models. The latency tests use the real files and are skipped when they are not there.

`tests/test_rules_all_routes.py` checks the rules of CONTRACT.md § 3 on every route with 60 real
villagers and their declared preferences (allergens, unknown allergens, diets, stock, exclusions,
reasons), and the p95 of each route. It needs the CSV files and every trained file
(`python -m reco.train`), and is skipped otherwise, as in the CI; `uv run pytest -s` prints the p95.

## Notebooks

```bash
uv run --group notebooks jupyter lab notebooks/
```

In VS Code, choose the `AI/.venv/bin/python` kernel. The notebooks read the CSV files from `Data/`
at the repository root (README.md § Installation), or from the `DATA_DIR` variable.

| Notebook | Content |
|---|---|
| `notebooks/01_data_exploration.ipynb` | Exploration of the provided CSV files (#20) |
| `notebooks/02_buy_again.ipynb` | Buy it again: dataset, models, threshold, rules, evaluation ([docs/BUY_AGAIN.md](../docs/BUY_AGAIN.md)) |
| `notebooks/03_similar_products.ipynb` | Similar products: three models compared, and the choice for `replace` and `similar` (#35) |
| `notebooks/04_popular_usual.ipynb` | Popular and usual: definitions compared on the shared protocol, and the choice (#28) |
| `notebooks/05_cold_start.ipynb` | Cold start: history hidden down to 0–5 orders, favorites, the quality curve and the switch to Usual (#37) |
| `notebooks/06_for_you.ipynb` | Picked for you: item kNN, SVD, content and hybrids on the products never bought, with catalog coverage (#36) |
| `notebooks/07_search_rerank.ipynb` | Search reranking on simulated searches (one shelf of the target order): tiers usual, for you, popularity (#38) |

[`eval/DATA.md`](eval/DATA.md): summary of the provided data, for both teams.

## Dependencies

- `uv add <lib>`: a dependency of the recommendation API, installed in its image.
- `uv add --group train <lib>`: training only, never installed in the API image.
- `uv add --group notebooks <lib>`: exploration only, never installed in the API image.
- `uv add --dev <lib>`: development tools (tests, nbstripout).

The image installs `requirements.txt`, exported from `uv.lock`. After any change to the API's
dependencies, export it again and commit it with `uv.lock`:

```bash
uv export --no-dev --no-emit-project --format requirements-txt -o requirements.txt
```
