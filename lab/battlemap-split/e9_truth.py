"""E9: build the answer key for one exported twin pair.

Inputs: <name>.dressed.png, <name>.empty.png (Dungeondraft exports, same lighting)
        and <name>.dressed.dungeondraft_map (for the walls).
Outputs, beside the PNGs:
  <name>.staging-mask.png  white where dressed differs from empty (the staging,
                           shadows included), only inside staging props' boxes
                           widened for shadows: Dungeondraft re-randomises
                           floor detail on every render, so the raw difference
                           also marks floor noise away from any prop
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
SHADOW_PAD_CELLS = 0.2      # how far past a prop's box its shadow may reach
CLOSE_PX = 15               # gaps inside one prop's mask closed up to this size
GROW_PX = 3                 # the solid mask is widened by this much


def walls(map_path: Path, scale: float):
    d = json.load(open(map_path))
    level = str(d["header"].get("editor_state", {}).get("current_level", 0))
    for w in d["world"]["levels"][level].get("walls", []):
        nums = [float(n) for n in re.findall(r"-?\d+(?:\.\d+)?", w["points"].split("(", 1)[1])]
        pts = np.array(nums, np.float32).reshape(-1, 2) * scale
        yield pts.astype(np.int32), w.get("loop") == "True"


def staging_boxes(maps_dir: Path, name: str, sizes: dict, scale: float, shape) -> np.ndarray:
    """Union of every staging prop's drawn rectangle, from the staging manifest.

    The mod's Prop.Rect and Sprite rect came back zero-sized (2026-12-10), so
    each box is the texture's pixel size (texture_sizes.py; Dungeondraft draws
    textures at 256 px per cell, one pixel per world unit) scaled, rotated and
    centred on the prop's position.
    """
    gate = np.zeros(shape, np.uint8)
    manifest = json.load(open(maps_dir / f"{name}.staging.json"))["staging"]
    for o in manifest:
        size = sizes.get(o["texture"])
        if size is None:
            continue
        x, y = (float(n) for n in re.findall(r"-?\d+(?:\.\d+)?", o["position"].split("(", 1)[1])[:2])
        sx, sy = (float(n) for n in re.findall(r"-?\d+(?:\.\d+)?", o.get("scale", "Vector2( 1, 1 )").split("(", 1)[1])[:2])
        w, h = size[0] * abs(sx), size[1] * abs(sy)
        c, s_ = np.cos(float(o["rotation"])), np.sin(float(o["rotation"]))
        corners = [(-w / 2, -h / 2), (w / 2, -h / 2), (w / 2, h / 2), (-w / 2, h / 2)]
        pts = np.array([(x + c * u - s_ * v, y + s_ * u + c * v) for u, v in corners], np.float32) * scale
        cv2.fillPoly(gate, [pts.astype(np.int32)], 1)
    return gate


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
    sizes = json.load(open(out.parent / "texture-sizes.json"))
    gate = staging_boxes(Path(maps_dir), name, sizes, scale, mask.shape)
    raw_frac = float(mask.mean())
    if gate.any():
        pad = max(1, int(SHADOW_PAD_CELLS * int(ppi)))
        gate = cv2.dilate(gate, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * pad + 1, 2 * pad + 1)))
        mask &= gate
        # A prop whose colours sit near the floor's leaves holes and ragged
        # edges below the threshold; inpainting then smears those leftovers
        # inward (seen 2026-12-11). Make each prop solid: close gaps, fill
        # holes, widen by a few pixels, all within the prop boxes.
        k = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (CLOSE_PX, CLOSE_PX))
        mask = cv2.morphologyEx(mask, cv2.MORPH_CLOSE, k)
        contours, _ = cv2.findContours(mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
        cv2.drawContours(mask, contours, -1, 1, thickness=cv2.FILLED)
        mask = cv2.dilate(mask, np.ones((2 * GROW_PX + 1, 2 * GROW_PX + 1), np.uint8)) & gate
    wall = np.zeros(mask.shape, np.uint8)
    width = max(2, int(WALL_WIDTH_CELLS * int(ppi)))
    for pts, loop in walls(Path(maps_dir) / f"{name}.dressed.dungeondraft_map", scale):
        cv2.polylines(wall, [pts], loop, 1, thickness=width)
    Image.fromarray(mask * 255).save(out / f"{name}.staging-mask.png")
    Image.fromarray(wall * 255).save(out / f"{name}.wall-mask.png")
    truth = {
        "size": [int(mask.shape[1]), int(mask.shape[0])],
        "staging_frac": round(float(mask.mean()), 4),
        "raw_diff_frac": round(raw_frac, 4),
        "gated": bool(gate.any()),
        "wall_frac": round(float(wall.mean()), 4),
        "staging_on_walls_frac": round(float((mask & wall).sum() / max(wall.sum(), 1)), 4),
        "diff_threshold": DIFF_THRESHOLD,
        "wall_width_px": width,
    }
    json.dump(truth, open(out / f"{name}.truth.json", "w"), indent=1)
    print(name, truth)


if __name__ == "__main__":
    main(*sys.argv[1:5])
