"""Pixel size of every prop texture inside a Godot 3 pack (Dungeondraft.pck).

Each res://textures/...png has a .import text entry naming a .stex; a .stex
starts "GDST", then u16 width, u16 custom width, u16 height, u16 custom height.
Writes {texture: [w, h]} as JSON. Usage: texture_sizes.py <pack> <out.json> [prefix]
"""
import json
import re
import struct
import sys


def entries(f):
    assert f.read(4) == b"GDPC"
    f.read(4 * 4 + 16 * 4)
    (count,) = struct.unpack("<I", f.read(4))
    for _ in range(count):
        (n,) = struct.unpack("<I", f.read(4))
        p = f.read(n).rstrip(b"\0").decode("utf-8", "replace")
        off, size = struct.unpack("<QQ", f.read(16))
        f.read(16)
        yield p, off, size


def main(pack: str, out: str, prefix: str = "res://textures/objects/") -> None:
    with open(pack, "rb") as f:
        index = {p: (o, s) for p, o, s in entries(f)}
        sizes = {}
        for p, (o, s) in index.items():
            if not (p.startswith(prefix) and p.endswith(".import")):
                continue
            f.seek(o)
            text = f.read(s).decode("utf-8", "replace")
            m = re.search(r'path(?:\.s3tc|\.etc2)?="(res://\.import/[^"]+\.stex)"', text)
            if not m or m.group(1) not in index:
                continue
            so, _ = index[m.group(1)]
            f.seek(so)
            head = f.read(12)
            if head[:4] != b"GDST":
                continue
            w, wc, h, hc = struct.unpack("<HHHH", head[4:12])
            sizes[p.removesuffix(".import")] = [wc or w, hc or h]
    json.dump(sizes, open(out, "w"))
    print(len(sizes), "textures sized")


if __name__ == "__main__":
    main(*sys.argv[1:])
