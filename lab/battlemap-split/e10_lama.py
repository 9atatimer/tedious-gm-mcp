"""E10: LaMa in-fill with a given mask (the true mask: in-fill alone is measured).

Maps are 4800x5200 and LaMa is trained on 256 px crops, so it runs on tiles:
every TILE x TILE window (stride STRIDE) holding any mask pixel is inpainted
and only its masked pixels are pasted back. The background is the dressed map
outside the mask, so recomposition holds by construction.

The published big-lama TorchScript was saved on CUDA, so it is loaded with
map_location="cpu" and run on the CPU (MPS failed on it in E1).
Usage: e10_lama.py <e9_out> <run_dir> <name> [<name> ...]
"""
import os
import sys
import time
from pathlib import Path

import numpy as np
import torch
from PIL import Image

Image.MAX_IMAGE_PIXELS = None
TILE = 1024
STRIDE = 896
METHOD = "oracle-lama"


def lama_model():
    from simple_lama_inpainting import SimpleLama
    load = torch.jit.load
    torch.jit.load = lambda f, *a, **k: load(f, map_location="cpu")
    try:
        return SimpleLama(device=torch.device("cpu"))
    finally:
        torch.jit.load = load


def starts(n: int):
    s = list(range(0, max(n - TILE, 0) + 1, STRIDE))
    if s[-1] + TILE < n:
        s.append(n - TILE)
    return s


def main(e9: str, run: str, *names: str) -> None:
    e9p, out = Path(e9), Path(run) / METHOD
    out.mkdir(parents=True, exist_ok=True)
    lama = lama_model()
    for name in names:
        t0 = time.time()
        dressed = np.asarray(Image.open(e9p / f"{name}.dressed.png").convert("RGB"))
        mask = np.asarray(Image.open(e9p / f"{name}.staging-mask.png").convert("L")) > 0
        bg = dressed.copy()
        h, w = mask.shape
        tiles = 0
        for y in starts(h):
            for x in starts(w):
                m = mask[y:y + TILE, x:x + TILE]
                if not m.any():
                    continue
                img = Image.fromarray(dressed[y:y + TILE, x:x + TILE])
                fill = np.asarray(lama(img, Image.fromarray(m.astype(np.uint8) * 255)))[: m.shape[0], : m.shape[1]]
                bg[y:y + TILE, x:x + TILE][m] = fill[m]
                tiles += 1
        Image.fromarray(mask.astype(np.uint8) * 255).save(out / f"{name}.mask.png")
        Image.fromarray(bg).save(out / f"{name}.background.png")
        print(name, "tiles", tiles, "seconds", round(time.time() - t0), flush=True)


if __name__ == "__main__":
    torch.set_num_threads(os.cpu_count() or 8)
    main(*sys.argv[1:])
