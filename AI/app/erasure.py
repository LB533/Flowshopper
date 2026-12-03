"""The list of erased villagers, kept on disk so that an erasure survives a restart."""

import os
from pathlib import Path

from reco.erasure import ERASED_FILE, read_erased


class ErasureRegistry:
    def __init__(self, state_dir: Path):
        self.path = state_dir / ERASED_FILE
        self.ids = read_erased(state_dir)

    def erase(self, villager_id: str) -> None:
        # Written and flushed to disk before the API answers 200; repeating it changes nothing.
        if villager_id in self.ids:
            return
        self.path.parent.mkdir(parents=True, exist_ok=True)
        with self.path.open("a", encoding="utf-8") as file:
            file.write(villager_id + "\n")
            file.flush()
            os.fsync(file.fileno())
        self.ids.add(villager_id)
