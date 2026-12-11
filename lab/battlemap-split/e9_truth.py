"""E9: build the answer key for one exported twin pair.

Inputs: <name>.dressed.png, <name>.empty.png (Dungeondraft exports, same lighting)
        and <name>.dressed.dungeondraft_map (for the walls).
Outputs, beside the PNGs:
  <name>.staging-mask.png  white where dressed differs from empty (the staging,
                           shadows included), cleaned of single-pixel noise
  <name>.wall-mask.png     white along every wall polyline, widened to the drawn wall
  <name>.truth.json        sizes, fractions, overlap of staging with walls
Usage: e9_truth.py <out_dir> <maps_dir> <name> <ppi>
"""
import json
import re
import sys
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

Image.MAX_IMAGE_PIXELS = None
REPO = Path(__file__).resolve().parents[2]
WORLD_UNITS_PER_CELL = 256  # Dungeondraft world units per grid cell
DIFF_THRESHOLD = 6          # max channel difference counted as a change
WALL_WIDTH_CELLS = 0.25     # drawn wall thickness, in grid cells (eyeballed)


def walls(map_path: Path, scale: float):
    d = json.load(open(map_path))
    level = str(d["header"].get("editor_state", {}).get("current_level", 0))
    for w in d["world"]["levels"][level].get("walls", []):
        nums = [float(n) for n in re.findall(r"-?\d+(?:\.\d+)?", w["points"].split("(", 1)[1])]
        pts = np.array(nums, np.float32).reshape(-1, 2) * scale
        yield pts.astype(np.int32), w.get("loop") == "True"


def main(out_dir: str, maps_dir: str, name: str, ppi: str) -> None:
    out = Path(out_dir).resolve()
    if out.is_relative_to(REPO):
        sys.exit("refusing to write derived map data inside the repo")
    a = np.asarray(Image.open(out / f"{name}.dressed.png").convert("RGB"), np.int16)
    b = np.asarray(Image.open(out / f"{name}.empty.png").convert("RGB"), np.int16)
    diff = np.abs(a - b).max(-1)
    mask = (diff > DIFF_THRESHOLD).astype(np.uint8)
    mask = cv2.morphologyEx(mask, cv2.MORPH_OPEN, np.ones((2, 2), np.uint8))
    scale = int(ppi) / WORLD_UNITS_PER_CELL
    wall = np.zeros(mask.shape, np.uint8)
    width = max(2, int(WALL_WIDTH_CELLS * int(ppi)))
    for pts, loop in walls(Path(maps_dir) / f"{name}.dressed.dungeondraft_map", scale):
        cv2.polylines(wall, [pts], loop, 1, thickness=width)
    Image.fromarray(mask * 255).save(out / f"{name}.staging-mask.png")
    Image.fromarray(wall * 255).save(out / f"{name}.wall-mask.png")
    truth = {
        "size": [int(mask.shape[1]), int(mask.shape[0])],
        "staging_frac": round(float(mask.mean()), 4),
        "wall_frac": round(float(wall.mean()), 4),
        "staging_on_walls_frac": round(float((mask & wall).sum() / max(wall.sum(), 1)), 4),
        "diff_threshold": DIFF_THRESHOLD,
        "wall_width_px": width,
    }
    json.dump(truth, open(out / f"{name}.truth.json", "w"), indent=1)
    print(name, truth)


if __name__ == "__main__":
    main(*sys.argv[1:5])
