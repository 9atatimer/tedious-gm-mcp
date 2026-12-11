"""E9: write the driver mod's queue: each named twin pair, dressed then empty.

Usage: make_queue.py <e9_dir> <name> [<name> ...]
Writes <e9_dir>/queue.json and resets <e9_dir>/queue.state.json to the start.
The mod reads both from ~/.local/share/battlemap-split/e9/.
"""
import json
import sys
from pathlib import Path


def main(e9: str, names: list[str]) -> None:
    e = Path(e9)
    q = [{"map": str(e / "maps" / f"{n}.{v}.dungeondraft_map"), "png": str(e / "out" / f"{n}.{v}.png"), "uvtt": "", "ppi": 100}
         for n in names for v in ("dressed", "empty")]
    json.dump(q, open(e / "queue.json", "w"), indent=1)
    json.dump({"i": 0}, open(e / "queue.state.json", "w"))
    print(len(q), "exports queued")


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2:])
