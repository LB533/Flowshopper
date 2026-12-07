"""Runs the shared evaluation on one feature, from AI/:

    uv run python -m reco.eval run --feature baseline            # validation month
    uv run python -m reco.eval run --feature baseline --final    # held-out test month, once

Writes eval/results/<feature>-<split>.json, reused by the final comparison (#50). The test month is
only evaluated with --final, once every choice is made on validation.
"""

import argparse
import json
import os
from datetime import UTC, datetime
from pathlib import Path

from reco.buy_again.features import load_data
from reco.erasure import read_erased
from reco.eval.protocol import evaluate, make_split
from reco.eval.recommenders import RECOMMENDERS

AI_DIR = Path(__file__).resolve().parents[2]


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    commands = parser.add_subparsers(dest="command", required=True)
    run = commands.add_parser("run", help="evaluate one feature")
    run.add_argument("--feature", required=True, choices=sorted(RECOMMENDERS))
    run.add_argument("--final", action="store_true", help="the held-out test month, instead of validation")
    run.add_argument("--data-dir", type=Path, default=Path(os.environ.get("DATA_DIR", AI_DIR.parent / "Data")))
    # The erased villagers are left out, as in training (CONTRACT.md § 5).
    run.add_argument("--state-dir", type=Path, default=Path(os.environ.get("STATE_DIR", AI_DIR / "state")))
    run.add_argument("--out-dir", type=Path, default=AI_DIR / "eval" / "results")
    args = parser.parse_args()

    split_name = "test" if args.final else "valid"
    lines, orders, catalog = load_data(args.data_dir, exclude=read_erased(args.state_dir))
    split = make_split(lines, orders, len(catalog), split_name)
    _, summary = evaluate(RECOMMENDERS[args.feature], split)

    result = {"feature": args.feature, "split": split_name, "villagers": len(split.truth),
              "evaluated_at": datetime.now(UTC).isoformat(timespec="seconds"),
              "metrics": {name: round(float(value), 4) for name, value in summary.items()}}
    args.out_dir.mkdir(parents=True, exist_ok=True)
    out = args.out_dir / f"{args.feature}-{split_name}.json"
    out.write_text(json.dumps(result, indent=2) + "\n")
    print(json.dumps(result, indent=2))
    print(f"written to {out}")


if __name__ == "__main__":
    main()
