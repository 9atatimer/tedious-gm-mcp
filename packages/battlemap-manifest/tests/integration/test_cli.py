"""The command over a real folder tree; file tags come from a fake reader."""

import os
import plistlib
import subprocess
import sys
from collections.abc import Mapping
from pathlib import Path

import pytest

from battlemap_manifest.adapters.filetags import read_tags
from battlemap_manifest.cli import run

HEAD = "creator,filename,filepath,tags,file_id\n"


def library(tmp_path: Path) -> Path:
    root = tmp_path / "Battlemaps"
    (root / "Coasts").mkdir(parents=True)
    for name in ("Match.webp", "New.webp", "Differs.webp", "Missed.webp"):
        (root / "Coasts" / name).write_bytes(b"art")
    (root / "manifest.csv").write_text(
        HEAD
        + ",Match.webp,Coasts,map:match,\n"
        + ",New.webp,Coasts,map:new;forest,\n"
        + ",Differs.webp,Coasts,map:differs,\n"
    )
    return root


def fake(tags: Mapping[str, set[str]]):  # type: ignore[no-untyped-def]
    return lambda path: frozenset(tags.get(path.name, set()))


TAGS = {"Match.webp": {"map:match"}, "Differs.webp": {"map:other"}}


def test_each_kind_has_its_own_section(
    tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    code = run([str(library(tmp_path))], tags_of=fake(TAGS))
    out = capsys.readouterr().out
    assert code == 1
    assert "READY TO APPLY (1)" in out
    assert "New.webp" in out.split("READY TO APPLY (1)")[1]
    assert "RED (2)" in out
    assert "Match.webp" not in out
    assert "red 2, ready to apply 1, amber 0, matched 1" in out


def test_ready_alone_passes(tmp_path: Path) -> None:
    root = tmp_path / "Battlemaps"
    root.mkdir()
    (root / "A.webp").write_bytes(b"art")
    (root / "manifest.csv").write_text(HEAD + ",A.webp,.,map:a,\n")
    assert run([str(root)], tags_of=fake({})) == 0


def test_missed_files_are_totalled_by_folder_unless_listed(
    tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    root = library(tmp_path)
    run([str(root)], tags_of=fake(TAGS))
    short = capsys.readouterr().out
    assert "Missed.webp" not in short
    assert "1  Coasts" in short
    run([str(root), "--list-missed"], tags_of=fake(TAGS))
    assert "Coasts/Missed.webp" in capsys.readouterr().out


def test_a_manifest_outside_the_library_is_read_as_if_at_its_root(
    tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    root = library(tmp_path)
    extra = tmp_path / "preview.csv"
    extra.write_text(HEAD + ",Missed.webp,Coasts,map:missed,\n")
    run([str(root), "--manifest", str(extra)], tags_of=fake(TAGS))
    assert "ready to apply 2" in capsys.readouterr().out


def test_checking_changes_nothing(tmp_path: Path) -> None:
    root = library(tmp_path)
    before = {p: p.stat().st_mtime_ns for p in root.rglob("*")}
    run([str(root)], tags_of=fake(TAGS))
    assert {p: p.stat().st_mtime_ns for p in root.rglob("*")} == before


def test_a_missing_library_is_a_usage_error(tmp_path: Path) -> None:
    assert run([str(tmp_path / "nope")], tags_of=fake({})) == 2


def test_an_unreadable_manifest_is_red(
    tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    root = tmp_path / "Battlemaps"
    root.mkdir()
    (root / "manifest.csv").write_bytes(b"\xff\xfe\x00bad")
    assert run([str(root)], tags_of=fake({})) == 1
    assert "UTF-8" in capsys.readouterr().out


def test_control_characters_in_names_never_reach_the_terminal(
    tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    root = tmp_path / "Battlemaps"
    root.mkdir()
    (root / "a\x1b[31m.webp").write_bytes(b"art")
    run([str(root), "--list-missed"], tags_of=fake({}))
    assert "\x1b" not in capsys.readouterr().out


def test_tags_are_read_for_any_file_a_row_names(
    tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    root = tmp_path / "Battlemaps"
    root.mkdir()
    (root / "a.gif").write_bytes(b"art")
    (root / "manifest.csv").write_text(HEAD + ",a.gif,.,map:a,\n")
    assert run([str(root)], tags_of=fake({"a.gif": {"map:other"}})) == 1
    assert "DELTA  a.gif" in capsys.readouterr().out


def test_the_librarys_ignore_file_is_applied(
    tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    root = library(tmp_path)
    (root / "manifest.ignore").write_text("Missed.webp\nDiffers.webp\n*.typo\n")
    assert run([str(root)], tags_of=fake(TAGS)) == 1
    out = capsys.readouterr().out
    assert "MISSED" not in out
    assert "IGNORED  Coasts/Differs.webp" in out
    assert "UNUSED  manifest.ignore:3  *.typo" in out
    assert "red 1, ready to apply 1, amber 1, matched 1, ignored 2" in out


def test_a_linked_ignore_file_is_not_followed(
    tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    root = library(tmp_path)
    (tmp_path / "outside").write_text("*\n")
    (root / "manifest.ignore").symlink_to(tmp_path / "outside")
    assert run([str(root)], tags_of=fake(TAGS)) == 2
    assert "manifest.ignore is a link" in capsys.readouterr().err


@pytest.mark.parametrize("data", [b"!\n", b"\xff\xfe"])
def test_an_ignore_file_that_cannot_be_used_stops_the_check(
    tmp_path: Path, data: bytes, capsys: pytest.CaptureFixture[str]
) -> None:
    root = library(tmp_path)
    (root / "manifest.ignore").write_bytes(data)
    assert run([str(root)], tags_of=fake(TAGS)) == 2
    assert "manifest.ignore" in capsys.readouterr().err


def test_links_are_reported_and_never_followed(
    tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    root, outside = tmp_path / "Battlemaps", tmp_path / "outside"
    root.mkdir()
    outside.mkdir()
    (outside / "B.webp").write_bytes(b"art")
    (root / "Pack").symlink_to(outside)
    (root / "gone.webp").symlink_to(tmp_path / "nowhere")
    assert run([str(root)], tags_of=fake({})) == 1
    out = capsys.readouterr().out
    assert "LINK  Pack" in out
    assert "LINK  gone.webp" in out
    assert "B.webp" not in out


def test_a_linked_manifest_holds_back_the_farther_one(
    tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    root = tmp_path / "Battlemaps"
    (root / "Coasts").mkdir(parents=True)
    (root / "Coasts" / "A.webp").write_bytes(b"art")
    (root / "manifest.csv").write_text(HEAD + ",A.webp,Coasts,map:old,\n")
    (tmp_path / "new.csv").write_text(HEAD + ",A.webp,.,map:new,\n")
    (root / "Coasts" / "manifest.csv").symlink_to(tmp_path / "new.csv")
    assert run([str(root)], tags_of=fake({})) == 1
    out = capsys.readouterr().out
    assert "HELD  Coasts/A.webp" in out
    assert "ready to apply 0" in out


def test_an_error_never_sends_control_characters_to_the_terminal(
    tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    root = tmp_path / "Battlemaps"
    root.mkdir()
    (root / "a\x1b[2J.webp").write_bytes(b"art")

    def broken(path: Path) -> frozenset[str]:
        raise OSError(f"unreadable file tags on {path}")

    assert run([str(root)], tags_of=broken) == 2
    assert "\x1b" not in capsys.readouterr().err


@pytest.mark.skipif(sys.platform != "darwin", reason="macOS file tags")
@pytest.mark.parametrize(
    "data",
    [
        b"junk",
        b"<?xml version='1.0'?><plist>",
        plistlib.dumps(5),
        plistlib.dumps([5]),
        b"<?xml version='1.0'?><plist><date>x</date></plist>",
        b"<?xml version='1.0' encoding='nope'?><plist></plist>",
        b"<?xml version='1.0'?><plist><key>k</key></plist>",
    ],
)
def test_damaged_file_tags_are_an_error_that_names_the_file(
    tmp_path: Path, data: bytes
) -> None:
    art = tmp_path / "a.webp"
    art.write_bytes(b"art")
    name = "com.apple.metadata:_kMDItemUserTags"
    subprocess.run(["xattr", "-wx", name, data.hex(), os.fspath(art)], check=True)
    with pytest.raises(OSError, match="a.webp"):
        read_tags(art)


@pytest.mark.skipif(sys.platform != "darwin", reason="macOS file tags")
def test_reads_real_file_tags_without_their_colour(tmp_path: Path) -> None:
    art = tmp_path / "a.webp"
    art.write_bytes(b"art")
    assert read_tags(art) == frozenset()
    data = plistlib.dumps(["map:a", "Red\n6"], fmt=plistlib.FMT_BINARY).hex()
    name = "com.apple.metadata:_kMDItemUserTags"
    subprocess.run(["xattr", "-wx", name, data, os.fspath(art)], check=True)
    assert read_tags(art) == {"map:a", "Red"}


@pytest.mark.skipif(sys.platform != "darwin", reason="macOS file tags")
def test_a_tag_read_that_fails_is_never_taken_for_no_tags(tmp_path: Path) -> None:
    with pytest.raises(OSError):
        read_tags(tmp_path / "gone.webp")
