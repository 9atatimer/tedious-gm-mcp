"""Image files: size, the model's small copy, full-size load and save.

The model sees a JPEG no larger than 768 px on a side (the metal-racetrack
eval, tds-utils PR#967: about 500 prompt tokens and no loss of label
accuracy), cached in the data dir, one per file name, upright, with any
transparency on white. The de-gridder works on the full-size image and
refuses what a re-encode would change beyond the mask: an EXIF rotation, a
16-bit image, or a colour profile other than sRGB.
"""

import base64
import io
import os
from pathlib import Path

import cv2
import numpy as np
from numpy.typing import NDArray
from PIL import Image, ImageCms, ImageOps

# Maps are large; a few exceed Pillow's decompression-bomb default.
Image.MAX_IMAGE_PIXELS = 400_000_000

Pixels = NDArray[np.uint8]


def size(path: Path) -> tuple[int, int]:
    with Image.open(path) as img:
        return img.size


class Unsupported(ValueError):
    """An image the de-gridder sends to review unchanged; str() is why."""


def _upright_rgb(src: Image.Image) -> Image.Image:
    img = ImageOps.exif_transpose(src)
    if img.mode in ("RGBA", "LA", "P"):
        rgba = img.convert("RGBA")
        white = Image.new("RGBA", rgba.size, (255, 255, 255, 255))
        img = Image.alpha_composite(white, rgba)
    return img.convert("RGB")


def small_copy(path: Path, cache: Path, max_side: int = 768) -> Path:
    """The model's copy, keyed by the full file name (x.png and x.jpg are two
    images) and written whole or not at all."""
    out = cache / f"{path.name}.jpg"
    if not out.exists():
        cache.mkdir(parents=True, exist_ok=True)
        with Image.open(path) as src:
            rgb = _upright_rgb(src)
        rgb.thumbnail((max_side, max_side))
        tmp = out.with_name(out.name + ".part")
        rgb.save(tmp, "JPEG", quality=85)
        os.replace(tmp, out)
    return out


def data_url(path: Path) -> str:
    return "data:image/jpeg;base64," + base64.b64encode(path.read_bytes()).decode()


def _refusal(path: Path) -> str | None:
    """Why a re-encode of this file would change more than the mask, if so."""
    with Image.open(path) as img:
        if img.getexif().get(0x0112, 1) not in (0, 1):
            return "rotated"
        icc = img.info.get("icc_profile")
    if icc:
        profile = ImageCms.ImageCmsProfile(io.BytesIO(icc))
        if "srgb" not in ImageCms.getProfileDescription(profile).lower():
            return "color profile"
    return None


def load(path: Path) -> Pixels:
    """BGR or BGRA, 8 bit, as stored. Raises Unsupported for a file whose
    saved result would differ outside the mask (see _refusal), or 16-bit."""
    reason = _refusal(path)
    if reason:
        raise Unsupported(reason)
    data = np.frombuffer(path.read_bytes(), dtype=np.uint8)
    img = cv2.imdecode(data, cv2.IMREAD_UNCHANGED)
    if img is None:
        raise ValueError(f"cannot decode {path}")
    if img.dtype != np.uint8:
        raise Unsupported("16-bit")
    if img.ndim == 2:
        img = cv2.cvtColor(img, cv2.COLOR_GRAY2BGR)
    return np.asarray(img, dtype=np.uint8)


def gray(img: Pixels) -> NDArray[np.float32]:
    bgr = img[..., :3]
    return (np.asarray(cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY)) / np.float32(255)).astype(
        np.float32
    )


def save(img: Pixels, path: Path) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    ext = path.suffix.lower()
    params = [cv2.IMWRITE_JPEG_QUALITY, 95] if ext in (".jpg", ".jpeg") else []
    ok, buf = cv2.imencode(ext, img, params)
    if not ok:
        raise ValueError(f"cannot encode {path}")
    path.write_bytes(buf.tobytes())


def jpeg_bytes(path: Path, max_side: int) -> bytes:
    with Image.open(path) as src:
        rgb = _upright_rgb(src)
    rgb.thumbnail((max_side, max_side))
    out = io.BytesIO()
    rgb.save(out, "JPEG", quality=80)
    return out.getvalue()
