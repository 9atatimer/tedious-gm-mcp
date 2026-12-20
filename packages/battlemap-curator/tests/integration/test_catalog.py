"""The catalog on a real SQLite file in a temp dir."""

from pathlib import Path

from curator.adapters.catalog import Catalog, Entry
from curator.domain.taxonomy import Answer


def _entry(name: str, sha: str) -> Entry:
    return Entry(name, sha, None, None, name, None, 100, 100)


def test_identical_files_are_classified_once_and_share_the_answer(
    tmp_path: Path,
) -> None:
    cat = Catalog(tmp_path / "c.db")
    assert (
        cat.add([_entry("a.jpg", "s1"), _entry("b.jpg", "s1"), _entry("c.jpg", "s2")])
        == 3
    )
    assert cat.add([_entry("a.jpg", "s1")]) == 0
    assert cat.unclassified() == ["a.jpg", "c.jpg"]
    cat.classify("a.jpg", Answer("BATTLEMAP", "FANTASY", "CAVE", "NONE", "x"), "p", "m")
    assert cat.unclassified() == ["c.jpg"]
    labels = {i.name: i.label for i in cat.items()}
    assert labels == {"a.jpg": "BATTLEMAP", "b.jpg": "BATTLEMAP", "c.jpg": None}


def test_pending_work_is_the_rows_with_an_action_and_no_outcome(tmp_path: Path) -> None:
    cat = Catalog(tmp_path / "c.db")
    cat.add([_entry("a.jpg", "s1"), _entry("b.jpg", "s2")])
    cat.set_actions({"a.jpg": "degrid", "b.jpg": "degrid"})
    cat.set_outcome("a.jpg", "clean", "/out/a.jpg", 0.9, 0.03)
    assert [r["name"] for r in cat.pending(["degrid"])] == ["b.jpg"]
    assert ("degrid", 2) in cat.tally("action")


def test_a_changed_action_clears_the_old_outcome(tmp_path: Path) -> None:
    cat = Catalog(tmp_path / "c.db")
    cat.add([_entry("a.jpg", "s1"), _entry("b.jpg", "s2")])
    cat.set_actions({"a.jpg": "degrid", "b.jpg": "degrid"})
    cat.set_outcome("a.jpg", "clean", "/out/a.jpg", 0.9, 0.03)
    cat.set_outcome("b.jpg", "clean", "/out/b.jpg", 0.9, 0.03)
    cat.set_actions({"a.jpg": "variant", "b.jpg": "degrid"})
    rows = {r["name"]: r for r in cat.records()}
    assert (rows["a.jpg"]["outcome"], rows["a.jpg"]["output"]) == (None, None)
    assert (rows["b.jpg"]["outcome"], rows["b.jpg"]["output"]) == (
        "clean",
        "/out/b.jpg",
    )
