"""degrid_one on real files in a temp dir, with a fake inpainter."""

from pathlib import Path

import cv2
import numpy as np
from PIL import Image

from curator.adapters import imaging
from curator.cli import degrid_one

PERIOD = 40


class Floor:
    """Fills every masked pixel with the plain floor colour."""

    def fill(self, bgr: np.ndarray, mask: np.ndarray) -> np.ndarray:
        out = bgr.copy()
        out[mask] = 128
        return out


def _map(vertical: bool, horizontal: bool) -> np.ndarray:
    img = np.full((400, 400, 3), 128, dtype=np.uint8)
    for x in range(5, 400, PERIOD):
        if vertical:
            img[:, x : x + 2] = 40
        if horizontal:
            img[x : x + 2, :] = 40
    return img


def _row() -> dict[str, object]:
    return {"width": 400, "height": 400, "cols": 10, "rows": 10}


def test_a_full_grid_is_cleaned(tmp_path: Path) -> None:
    src = tmp_path / "m.png"
    imaging.save(_map(True, True), src)
    outcome, _, _ = degrid_one(src, _row(), Floor(), tmp_path / "out" / "m.png")
    assert outcome == "clean"


def test_a_map_with_one_axis_found_goes_to_review(tmp_path: Path) -> None:
    src = tmp_path / "m.png"
    imaging.save(_map(True, False), src)
    out = tmp_path / "out" / "m.png"
    outcome, _, _ = degrid_one(src, _row(), Floor(), out)
    assert outcome == "review:one axis only"
    assert not out.exists()


def test_an_exif_rotated_map_goes_to_review_unchanged(tmp_path: Path) -> None:
    src = tmp_path / "m.jpg"
    rgb = cv2.cvtColor(_map(True, True), cv2.COLOR_BGR2RGB)
    exif = Image.Exif()
    exif[0x0112] = 6
    Image.fromarray(rgb).save(src, "JPEG", exif=exif)
    outcome, _, _ = degrid_one(src, _row(), Floor(), tmp_path / "out" / "m.jpg")
    assert outcome == "review:rotated"


def test_a_16_bit_map_goes_to_review_unchanged(tmp_path: Path) -> None:
    src = tmp_path / "m.png"
    cv2.imwrite(str(src), _map(True, True).astype(np.uint16) * 257)
    outcome, _, _ = degrid_one(src, _row(), Floor(), tmp_path / "out" / "m.png")
    assert outcome == "review:16-bit"


def test_an_orientation_tag_of_zero_counts_as_upright(tmp_path: Path) -> None:
    src = tmp_path / "m.jpg"
    rgb = cv2.cvtColor(_map(True, True), cv2.COLOR_BGR2RGB)
    exif = Image.Exif()
    exif[0x0112] = 0
    Image.fromarray(rgb).save(src, "JPEG", exif=exif, quality=100)
    outcome, _, _ = degrid_one(src, _row(), Floor(), tmp_path / "out" / "m.jpg")
    assert outcome != "review:rotated"


def test_a_map_with_a_non_srgb_profile_goes_to_review(tmp_path: Path) -> None:
    from PIL import ImageCms

    src = tmp_path / "m.png"
    profile = ImageCms.ImageCmsProfile(ImageCms.createProfile("LAB"))
    rgb = cv2.cvtColor(_map(True, True), cv2.COLOR_BGR2RGB)
    Image.fromarray(rgb).save(src, "PNG", icc_profile=profile.tobytes())
    outcome, _, _ = degrid_one(src, _row(), Floor(), tmp_path / "out" / "m.png")
    assert outcome == "review:color profile"
