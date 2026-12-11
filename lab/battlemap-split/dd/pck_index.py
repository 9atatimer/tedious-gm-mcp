"""List the file paths inside a Godot 3 .pck (Dungeondraft.pck, *.dungeondraft_pack).

Format: "GDPC", u32 pack version, u32 major, u32 minor, u32 patch, 16 x u32
reserved, u32 file count, then per file: u32 path length, path bytes (padded),
u64 offset, u64 size, 16-byte md5.
Usage: pck_index.py <file.pck> [prefix]
"""
import struct
import sys


def paths(f):
    if f.read(4) != b"GDPC":
        raise SystemExit("not a Godot pack")
    f.read(4 * 4 + 16 * 4)
    (count,) = struct.unpack("<I", f.read(4))
    for _ in range(count):
        (n,) = struct.unpack("<I", f.read(4))
        p = f.read(n).rstrip(b"\0").decode("utf-8", "replace")
        f.read(8 + 8 + 16)
        yield p


if __name__ == "__main__":
    pre = sys.argv[2] if len(sys.argv) > 2 else ""
    with open(sys.argv[1], "rb") as f:
        for p in paths(f):
            if p.startswith(pre):
                print(p)
