"""E3: draw a dd2vtt's walls, object outlines and portals over its own image.

Usage: e3_overlay.py <map.dd2vtt> <out.jpg>
Red: walls (line_of_sight). Blue: objects_line_of_sight. Yellow: portals.
"""
import base64
import io
import json
import sys
from pathlib import Path

from PIL import Image, ImageDraw

Image.MAX_IMAGE_PIXELS = None
REPO = Path(__file__).resolve().parents[2]


def main(src: str, out: str) -> None:
    if Path(out).resolve().is_relative_to(REPO):
        sys.exit("refusing to write derived map data inside the repo")
    d = json.load(open(src))
    img = Image.open(io.BytesIO(base64.b64decode(d["image"]))).convert("RGB")
    res = d["resolution"]
    ppg = res["pixels_per_grid"]
    ox, oy = res["map_origin"]["x"], res["map_origin"]["y"]
    size = (res["map_size"]["x"] * ppg, res["map_size"]["y"] * ppg)

    def px(p):
        return ((p["x"] - ox) * ppg, (p["y"] - oy) * ppg)

    orig = img.size
    draw = ImageDraw.Draw(img)
    w = max(2, ppg // 25)
    for line in d.get("line_of_sight", []):
        draw.line([px(p) for p in line], fill=(255, 0, 0), width=w)
    for poly in d.get("objects_line_of_sight", []):
        draw.line([px(p) for p in poly] + [px(poly[0])], fill=(0, 120, 255), width=w)
    for portal in d.get("portals", []):
        draw.line([px(p) for p in portal["bounds"]], fill=(255, 220, 0), width=2 * w)
    img.thumbnail((2048, 2048))
    Path(out).parent.mkdir(parents=True, exist_ok=True)
    img.save(out, quality=88)
    print(json.dumps({"image_px": orig, "expected_px": size, "ppg": ppg,
                      "walls": len(d.get("line_of_sight", [])), "objects": len(d.get("objects_line_of_sight", [])),
                      "portals": len(d.get("portals", []))}))


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
