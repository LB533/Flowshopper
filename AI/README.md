# Recommendation system (AI)

Python 3.13, managed with [uv](https://docs.astral.sh/uv/): dependencies are declared in
`pyproject.toml` and pinned in `uv.lock` (committed). uv creates the virtual environment in
`AI/.venv` (not committed) and downloads Python 3.13 itself if needed.

## Installation

Install uv once (for example `pipx install uv`), then from `AI/`:

```bash
uv sync --group notebooks                               # .venv with the notebook libraries
uv run nbstripout --install --attributes .gitattributes # once per clone, see below
```

`nbstripout` removes the outputs of the notebooks when they are committed: the provided CSV files
are not in Git, and outputs would copy parts of them. Its Git filter is set in `.git/config`, which
is not shared: every clone must run the command above once.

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

[`eval/DATA.md`](eval/DATA.md): summary of the provided data, for both teams.

## Dependencies

- `uv add <lib>`: a dependency of the recommendation API (#27).
- `uv add --group notebooks <lib>`: exploration only, never installed in the API image.
- `uv add --dev <lib>`: development tools (tests, nbstripout).

The `Dockerfile` still expects a `requirements.txt`: it will be generated from `uv.lock`
(`uv export`) or the image moved to uv when the API is written (#27).
