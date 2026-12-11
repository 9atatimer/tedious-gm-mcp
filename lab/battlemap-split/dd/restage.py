"""E9b: dress an artist's floor plan with new staging we control.

Takes a dressed twin from make_twins.py and writes <name>-S<seed>.dressed /
.empty twins plus a staging manifest. Every staging object keeps its artist's
position (plausible by construction: in rooms, against walls) but gets a
random different texture from the same category of Dungeondraft's built-in
assets, and a new rotation and mirror. Some objects are dropped and some are
duplicated nearby, so density varies between seeds. Features are untouched.

Usage: restage.py <maps_dir> <name> <default-objects.txt> <seed> [<seed> ...]
default-objects.txt: pck_index.py output for res://textures/objects/.
"""
import copy
import json
import math
import random
import re
import sys
from collections import defaultdict
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from make_twins import category, is_staging  # noqa: E402

DROP_P = 0.2         # chance an artist's staging object is left out
DUPLICATE_P = 0.15   # chance an object gets a nearby extra
JITTER_UNITS = 96    # how far an extra lands, in world units (256 per cell)


def catalog(listing: Path):
    by_cat = defaultdict(list)
    for line in open(listing):
        t = line.strip().removesuffix(".import")
        if t.endswith((".png", ".webp")) and is_staging(t):
            by_cat[category(t)].append(t)
    return by_cat


def vec(s: str):
    # after "(": the "2" in "Vector2" is not a coordinate
    x, y = (float(n) for n in re.findall(r"-?\d+(?:\.\d+)?", s.split("(", 1)[1])[:2])
    return x, y


def restage(src: dict, by_cat, rng: random.Random):
    d = copy.deepcopy(src)
    next_id = int(d["world"]["next_node_id"], 16)
    manifest = []
    for lk, lv in d["world"]["levels"].items():
        kept, staged = [], []
        for o in lv.get("objects", []):
            if not is_staging(o["texture"]):
                kept.append(o)
                continue
            if rng.random() < DROP_P:
                continue
            choices = by_cat.get(category(o["texture"])) or [o["texture"]]
            copies = [o] + ([o] if rng.random() < DUPLICATE_P else [])
            for n, base in enumerate(copies):
                p = copy.deepcopy(base)
                p["texture"] = rng.choice(choices)
                p["rotation"] = rng.choice([0.0, math.pi / 2, math.pi, -math.pi / 2, float(base["rotation"])])
                p["mirror"] = rng.random() < 0.5
                if n:
                    x, y = vec(base["position"])
                    x += rng.uniform(-JITTER_UNITS, JITTER_UNITS)
                    y += rng.uniform(-JITTER_UNITS, JITTER_UNITS)
                    p["position"] = f"Vector2( {x:.1f}, {y:.1f} )"
                p["node_id"] = format(next_id, "x")
                next_id += 1
                staged.append(p)
                manifest.append({"level": lk, **{k: p[k] for k in ("texture", "position", "rotation", "scale", "mirror", "layer", "shadow", "node_id") if k in p}})
        lv["objects"] = kept + staged
    d["world"]["next_node_id"] = format(next_id, "x")
    return d, manifest


def main(maps_dir: str, name: str, listing: str, *seeds: str) -> None:
    m = Path(maps_dir)
    src = json.load(open(m / f"{name}.dressed.dungeondraft_map"))
    empty = json.load(open(m / f"{name}.empty.dungeondraft_map"))
    by_cat = catalog(Path(listing))
    for seed in seeds:
        out, manifest = restage(src, by_cat, random.Random(int(seed)))
        tag = f"{name}-S{seed}"
        json.dump(out, open(m / f"{tag}.dressed.dungeondraft_map", "w"), indent="\t")
        json.dump(empty, open(m / f"{tag}.empty.dungeondraft_map", "w"), indent="\t")
        json.dump({"source": name, "seed": int(seed), "staging": manifest}, open(m / f"{tag}.staging.json", "w"), indent=1)
        print(tag, "staging objects:", len(manifest))


if __name__ == "__main__":
    main(*sys.argv[1:])
