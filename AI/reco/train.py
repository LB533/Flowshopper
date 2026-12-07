"""Runs every training, one after the other, and writes all the files the API serves.

    cd AI && uv run --group train python -m reco.train

Every training reads the same variables (DATA_DIR, MODELS_DIR, STATE_DIR), with the same defaults
(`../Data`, `models/`, `state/`). About 30 s; stops at the first failure.
"""

import subprocess
import sys

TRAININGS = ["reco.buy_again.train", "reco.similar.train", "reco.popular.train", "reco.usual.train",
             "reco.for_you.train"]


def main() -> None:
    for module in TRAININGS:
        print(f"== {module}", flush=True)
        subprocess.run([sys.executable, "-m", module], check=True)


if __name__ == "__main__":
    main()
