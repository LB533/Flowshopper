"""Erased villagers (CONTRACT.md § 5): after a 200, their data is never used again.

One id per line in STATE_DIR/erased_villagers.txt: the API reads it at startup and adds to it, the
training leaves out the orders of every id in it.
"""

from pathlib import Path

ERASED_FILE = "erased_villagers.txt"


def read_erased(state_dir: Path) -> set[str]:
    path = state_dir / ERASED_FILE
    return set(path.read_text(encoding="utf-8").split()) if path.exists() else set()
