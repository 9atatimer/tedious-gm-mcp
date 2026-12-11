"""E10: reference methods that bracket every real candidate.

- nothing:        mask empty, background = the dressed map. The floor to beat.
- oracle-telea:   the true staging mask, filled by OpenCV's Telea inpainting.
                  Isolation is perfect by construction; measures a cheap fill.
- oracle-ns:      the true mask, filled by OpenCV's Navier-Stokes inpainting.

Every method builds its background the same way so recomposition holds:
the dressed pixels outside its mask, its fill inside.
Usage: e10_baselines.py <e9_out> <run_dir> <name> [<name> ...]
"""
import sys
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

Image.MAX_IMAGE_PIXELS = None
INPAINT_RADIUS = 5


def write(run: Path, method: str, name: str, mask: np.ndarray, bg: np.ndarray) -> None:
    d = run / method
    d.mkdir(parents=True, exist_ok=True)
    Image.fromarray(mask.astype(np.uint8) * 255).save(d / f"{name}.mask.png")
    Image.fromarray(bg).save(d / f"{name}.background.png")


def main(e9: str, run: str, *names: str) -> None:
    e9p, runp = Path(e9), Path(run)
    for name in names:
        dressed = np.asarray(Image.open(e9p / f"{name}.dressed.png").convert("RGB"))
        truth = np.asarray(Image.open(e9p / f"{name}.staging-mask.png").convert("L")) > 0
        write(runp, "nothing", name, np.zeros_like(truth), dressed)
        m8 = truth.astype(np.uint8) * 255
        for method, flag in (("oracle-telea", cv2.INPAINT_TELEA), ("oracle-ns", cv2.INPAINT_NS)):
            fill = cv2.inpaint(dressed[..., ::-1].copy(), m8, INPAINT_RADIUS, flag)[..., ::-1]
            bg = np.where(truth[..., None], fill, dressed)
            write(runp, method, name, truth, bg)
        print(name, "done")


if __name__ == "__main__":
    main(*sys.argv[1:])
