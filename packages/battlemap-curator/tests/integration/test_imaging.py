"""The model's small copy: one per file name, upright, alpha on white."""

from pathlib import Path

from PIL import Image

from curator.adapters.imaging import small_copy


def test_two_files_that_share_a_stem_get_their_own_copies(tmp_path: Path) -> None:
    Image.new("RGB", (8, 8), (255, 0, 0)).save(tmp_path / "x.png")
    Image.new("RGB", (8, 8), (0, 0, 255)).save(tmp_path / "x.jpg")
    a = small_copy(tmp_path / "x.png", tmp_path / "cache")
    b = small_copy(tmp_path / "x.jpg", tmp_path / "cache")
    assert a != b
    assert Image.open(a).getpixel((4, 4))[0] > 200
    assert Image.open(b).getpixel((4, 4))[2] > 200


def test_an_exif_rotated_image_is_sent_upright(tmp_path: Path) -> None:
    exif = Image.Exif()
    exif[0x0112] = 6
    Image.new("RGB", (20, 10)).save(tmp_path / "r.jpg", "JPEG", exif=exif)
    with Image.open(small_copy(tmp_path / "r.jpg", tmp_path / "cache")) as img:
        assert img.size == (10, 20)


def test_transparency_is_composited_onto_white(tmp_path: Path) -> None:
    Image.new("RGBA", (8, 8), (0, 0, 0, 0)).save(tmp_path / "t.png")
    with Image.open(small_copy(tmp_path / "t.png", tmp_path / "cache")) as img:
        assert min(img.getpixel((4, 4))) > 240


def test_no_partial_file_is_left_beside_the_copy(tmp_path: Path) -> None:
    Image.new("RGB", (8, 8)).save(tmp_path / "p.png")
    small_copy(tmp_path / "p.png", tmp_path / "cache")
    assert [p.name for p in (tmp_path / "cache").iterdir()] == ["p.png.jpg"]
