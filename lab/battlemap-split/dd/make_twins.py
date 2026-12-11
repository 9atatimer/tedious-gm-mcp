"""E9: write a dressed and an empty twin of a .dungeondraft_map.

dressed: objects whose texture we cannot render (pack assets we lack) removed.
empty:   dressed minus every staging object (see staging_categories.json).
Also writes <name>.staging.json: each staging object's texture, transform, layer.
Usage: make_twins.py <src.dungeondraft_map> <out_dir> [level]
With a level, the twins open on that level (Dungeondraft exports the open
level) and are named <name>-L<level>.
"""
import copy
import json
import re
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


def main(src: str, out: str, level: str = "") -> None:
    out_dir = Path(out).resolve()
    if out_dir.is_relative_to(REPO):
        sys.exit("refusing to write derived map data inside the repo")
    out_dir.mkdir(parents=True, exist_ok=True)
    d = json.load(open(src))
    name = Path(src).stem + (f"-L{level}" if level else "")
    if level:
        d["header"]["editor_state"]["current_level"] = int(level)
    # The twins use only default assets, so drop the pack manifest: a listed
    # pack we lack opens a modal "Missing Custom Assets" dialog on load, and
    # while it is open the driver mod gets no update() ticks (2026-12-10).
    d["header"]["asset_manifest"] = []
    for mem in d["header"].get("editor_state", {}).values():
        if isinstance(mem, dict) and "selected" in mem:
            mem["selected"] = []
    # Floors, paths, patterns, walls and lights from packs we lack hung
    # Dungeondraft in "Generating thumbnails" for 25 min (Hill of Sorcery,
    # 2026-12-10). Point each at a default texture of the same section.
    for lv in d["world"]["levels"].values():
        for sec in ("tiles", "patterns", "paths", "walls", "lights", "materials", "terrain", "cave", "water"):
            if sec not in lv:
                continue
            text = json.dumps(lv[sec])
            defaults = re.findall(r'res://textures/[^"\\]+', text)
            if not defaults and sec == "lights":
                defaults = ["res://textures/lights/fragments.png"]
            if "res://packs/" in text and defaults:
                text = re.sub(r'res://packs/[^"\\]+', defaults[0], text)
                lv[sec] = json.loads(text)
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
    main(*sys.argv[1:4])
