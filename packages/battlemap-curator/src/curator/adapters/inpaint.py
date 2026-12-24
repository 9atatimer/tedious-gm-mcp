"""Fill masked pixels: LaMa (big-lama, local torch) or OpenCV Telea.

LaMa is the TorchScript export of big-lama (Apache-2.0) that the
simple-lama-inpainting project publishes; `fetch_lama` downloads it once
into the data dir. A map can be many thousands of pixels on a side, so LaMa
runs on tiles that hold mask pixels, each with a margin of context. Only
masked pixels are ever taken from the fill: the caller composites.
"""

import hashlib
import urllib.request
from pathlib import Path
from typing import Any, Protocol

import cv2
import numpy as np
from numpy.typing import NDArray

LAMA_URL = (
    "https://github.com/enesmsahin/simple-lama-inpainting/releases/download/"
    "v0.1.0/big-lama.pt"
)
# TorchScript can carry code: the weights load only when they match this.
LAMA_SHA256 = "7ba7aa7ac37a4d41fdbbeba3a2af7ead18058552997e3a3cd1a3b2210c9e6b4c"
_TILE = 1024
_MARGIN = 64

Pixels = NDArray[np.uint8]


class Inpainter(Protocol):
    def fill(self, bgr: Pixels, mask: NDArray[np.bool_]) -> Pixels: ...


class Telea:
    def fill(self, bgr: Pixels, mask: NDArray[np.bool_]) -> Pixels:
        m = mask.astype(np.uint8) * 255
        return np.asarray(cv2.inpaint(bgr, m, 3, cv2.INPAINT_TELEA), dtype=np.uint8)


def _verified(path: Path) -> Path:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for block in iter(lambda: f.read(1 << 20), b""):
            h.update(block)
    if h.hexdigest() != LAMA_SHA256:
        raise ValueError(f"{path}: sha256 {h.hexdigest()} is not the pinned LaMa")
    return path


def fetch_lama(models: Path) -> Path:
    """The pinned LaMa weights, downloaded once and checked every time."""
    out = models / "big-lama.pt"
    if not out.exists():
        models.mkdir(parents=True, exist_ok=True)
        tmp = out.with_suffix(".part")
        urllib.request.urlretrieve(LAMA_URL, tmp)
        _verified(tmp).rename(out)
    return _verified(out)


class Lama:
    def __init__(self, weights: Path) -> None:
        import torch

        self._torch: Any = torch
        self._device = "mps" if torch.backends.mps.is_available() else "cpu"
        # Through the Any-typed handle: mypy reads torch.jit differently on the
        # CPU wheel (Linux CI) and the PyPI one (macOS).
        self._model = self._torch.jit.load(
            str(weights), map_location=self._device
        ).eval()

    @property
    def device(self) -> str:
        return self._device

    def fill(self, bgr: Pixels, mask: NDArray[np.bool_]) -> Pixels:
        out = bgr.copy()
        h, w = mask.shape
        for y0 in range(0, h, _TILE):
            for x0 in range(0, w, _TILE):
                y1, x1 = min(h, y0 + _TILE), min(w, x0 + _TILE)
                if not mask[y0:y1, x0:x1].any():
                    continue
                cy0, cx0 = max(0, y0 - _MARGIN), max(0, x0 - _MARGIN)
                cy1, cx1 = min(h, y1 + _MARGIN), min(w, x1 + _MARGIN)
                filled = self._tile(bgr[cy0:cy1, cx0:cx1], mask[cy0:cy1, cx0:cx1])
                inner = filled[y0 - cy0 : y1 - cy0, x0 - cx0 : x1 - cx0]
                keep = mask[y0:y1, x0:x1, None]
                out[y0:y1, x0:x1] = np.where(keep, inner, out[y0:y1, x0:x1])
        return out

    def _tile(self, bgr: Pixels, mask: NDArray[np.bool_]) -> Pixels:
        torch = self._torch
        h, w = mask.shape
        ph, pw = (8 - h % 8) % 8, (8 - w % 8) % 8
        rgb = np.pad(bgr[..., ::-1], ((0, ph), (0, pw), (0, 0)), mode="reflect")
        m = np.pad(mask, ((0, ph), (0, pw)), mode="constant")
        img_t = torch.from_numpy(rgb.copy()).permute(2, 0, 1)[None].float() / 255
        mask_t = torch.from_numpy(m.astype(np.float32))[None, None]
        with torch.inference_mode():
            res = self._model(img_t.to(self._device), mask_t.to(self._device))
        arr = res[0].permute(1, 2, 0).cpu().numpy()
        arr = np.clip(arr * 255, 0, 255).astype(np.uint8)[:h, :w, ::-1]
        return np.ascontiguousarray(arr)
