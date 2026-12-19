"""publish refuses a destination that overlaps the originals."""

from pathlib import Path

import pytest

from curator.adapters.catalog import Catalog
from curator.cli import publish


@pytest.mark.parametrize("dest", ["src", "src/curated"])
def test_a_destination_in_the_source_is_refused(tmp_path: Path, dest: str) -> None:
    (tmp_path / "src").mkdir()
    cat = Catalog(tmp_path / "c.db")
    with pytest.raises(SystemExit, match="outside"):
        publish(cat, tmp_path / "src", tmp_path / dest)
    assert sorted(p.name for p in (tmp_path / "src").iterdir()) == []


def test_a_source_inside_the_destination_is_refused(tmp_path: Path) -> None:
    (tmp_path / "out" / "src").mkdir(parents=True)
    cat = Catalog(tmp_path / "c.db")
    with pytest.raises(SystemExit, match="outside"):
        publish(cat, tmp_path / "out" / "src", tmp_path / "out")
