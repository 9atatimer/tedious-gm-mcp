"""E9: write a dressed and an empty twin of a .dungeondraft_map.

dressed: objects whose texture we cannot render (pack assets we lack) removed.
empty:   dressed minus every staging object (see staging_categories.json).
Also writes <name>.staging.json: each staging object's texture, transform, layer.
Usage: make_twins.py <src.dungeondraft_map> <out_dir>
"""
import copy
import json
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[2]
CATS = json.load(open(HERE / "staging_categories.json"))


def category(texture: str) -> str:
    return "/".join(texture.split("/")[4:-1])


def is_staging(texture: str) -> bool:
    cat = category(texture)
    return not any(cat.startswith(p) for p in CATS["feature_prefixes"])


def renderable(texture: str) -> bool:
    return texture.startswith("res://textures/")


def main(src: str, out: str) -> None:
    out_dir = Path(out).resolve()
    if out_dir.is_relative_to(REPO):
        sys.exit("refusing to write derived map data inside the repo")
    out_dir.mkdir(parents=True, exist_ok=True)
    d = json.load(open(src))
    name = Path(src).stem
    dressed, empty = copy.deepcopy(d), copy.deepcopy(d)
    staging, counts = [], {"kept_feature": 0, "staging": 0, "dropped_unrenderable": 0}
    for lk in d["world"]["levels"]:
        objs = d["world"]["levels"][lk].get("objects", [])
        keep_d, keep_e = [], []
        for o in objs:
            if not renderable(o["texture"]):
                counts["dropped_unrenderable"] += 1
                continue
            keep_d.append(o)
            if is_staging(o["texture"]):
                counts["staging"] += 1
                staging.append({"level": lk, **{k: o[k] for k in ("texture", "position", "rotation", "scale", "mirror", "layer", "shadow", "node_id") if k in o}})
            else:
                counts["kept_feature"] += 1
                keep_e.append(o)
        dressed["world"]["levels"][lk]["objects"] = keep_d
        empty["world"]["levels"][lk]["objects"] = keep_e
    json.dump(dressed, open(out_dir / f"{name}.dressed.dungeondraft_map", "w"), indent="\t")
    json.dump(empty, open(out_dir / f"{name}.empty.dungeondraft_map", "w"), indent="\t")
    json.dump({"source": src, "counts": counts, "staging": staging}, open(out_dir / f"{name}.staging.json", "w"), indent=1)
    print(name, counts)


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
