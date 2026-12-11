"""E10: score one method's output on one test map.

A method writes, for map <name>, into <run_dir>/<method>/:
  <name>.mask.png        white where it judged staging
  <name>.background.png  the map with that staging erased and filled
The answer key (e9_truth.py) is in <e9_out>/:
  <name>.dressed.png, <name>.empty.png, <name>.staging-mask.png, <name>.wall-mask.png

Scores, each on its own (PLAN.md, E10):
- isolation: precision, recall and IoU of the mask against the true staging;
  wall_hit = share of wall pixels the mask covers (a method that erases
  walls is out, whatever else it scores).
- in-fill, inside the true staging only: error of the background against
  the empty twin after a blur, because Dungeondraft re-randomises floor
  detail per render and a pixel-exact comparison would punish any
  plausible floor. Reported beside the same error for doing nothing
  (dressed against empty), so 0 is perfect and the do-nothing figure is
  the floor to beat.
- recomposition: outside the method's own mask, the background must equal
  the dressed map exactly; reported as the share of those pixels changed.

Usage: e10_score.py <e9_out> <run_dir> <method> <name> [<name> ...]
Prints one JSON line per map and writes <run_dir>/<method>/scores.json.
"""
import json
import sys
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

Image.MAX_IMAGE_PIXELS = None
BLUR_PX = 9  # Gaussian kernel for the in-fill comparison


def load(p: Path, mode: str = "RGB") -> np.ndarray:
    return np.asarray(Image.open(p).convert(mode))


def score(e9: Path, run: Path, method: str, name: str) -> dict:
    truth = load(e9 / f"{name}.staging-mask.png", "L") > 0
    wall = load(e9 / f"{name}.wall-mask.png", "L") > 0
    dressed = load(e9 / f"{name}.dressed.png")
    empty = load(e9 / f"{name}.empty.png")
    mask = load(run / method / f"{name}.mask.png", "L") > 0
    bg = load(run / method / f"{name}.background.png")
    inter = (mask & truth).sum()
    blur = lambda a: cv2.GaussianBlur(a.astype(np.float32), (BLUR_PX, BLUR_PX), 0)  # noqa: E731
    be, bb, bd = blur(empty), blur(bg), blur(dressed)
    t3 = truth[..., None].repeat(3, -1)
    outside = ~mask
    return {
        "map": name,
        "precision": round(float(inter / max(mask.sum(), 1)), 4),
        "recall": round(float(inter / max(truth.sum(), 1)), 4),
        "iou": round(float(inter / max((mask | truth).sum(), 1)), 4),
        "wall_hit": round(float((mask & wall).sum() / max(wall.sum(), 1)), 4),
        "infill_err": round(float(np.abs(bb - be)[t3].mean()), 2),
        "do_nothing_err": round(float(np.abs(bd - be)[t3].mean()), 2),
        "recompose_changed": round(float((bg != dressed).any(-1)[outside].mean()), 6),
    }


def main(e9: str, run: str, method: str, *names: str) -> None:
    rows = [score(Path(e9), Path(run), method, n) for n in names]
    for r in rows:
        print(json.dumps(r))
    json.dump(rows, open(Path(run) / method / "scores.json", "w"), indent=1)


if __name__ == "__main__":
    main(*sys.argv[1:])
