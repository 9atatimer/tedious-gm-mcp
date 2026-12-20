"""The command line: which commands need the originals folder, and the
catalog's binding to the folder it was built from. Every test keeps the data
dir in a temp dir."""

from pathlib import Path

import pytest

from curator.adapters.catalog import Catalog
from curator.cli import main


@pytest.fixture
def data(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Path:
    monkeypatch.setenv("XDG_DATA_HOME", str(tmp_path / "xdg"))
    monkeypatch.delenv("BATTLEMAP_SOURCE", raising=False)
    return tmp_path / "xdg" / "battlemap-curator"


def _folder(tmp_path: Path, name: str) -> Path:
    folder = tmp_path / name
    folder.mkdir()
    return folder


@pytest.mark.parametrize("cmd", ["inventory", "classify", "degrid", "publish", "sheet"])
def test_a_command_that_reads_originals_needs_a_source(data: Path, cmd: str) -> None:
    with pytest.raises(SystemExit) as exit_:
        main([cmd])
    assert exit_.value.code == 2
    assert not (data / "catalog.db").exists()


def test_an_empty_source_variable_counts_as_unset(
    data: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setenv("BATTLEMAP_SOURCE", "")
    with pytest.raises(SystemExit) as exit_:
        main(["inventory"])
    assert exit_.value.code == 2


@pytest.mark.parametrize("cmd", ["decide", "report"])
def test_catalog_commands_need_no_source(data: Path, cmd: str) -> None:
    assert main([cmd]) == 0


def test_eval_needs_no_source(data: Path, tmp_path: Path) -> None:
    # A root with no reference set fails before the model server starts.
    with pytest.raises(FileNotFoundError):
        main(["eval", str(tmp_path / "no-set")])


def test_the_flag_beats_the_variable(
    data: Path, tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setenv("BATTLEMAP_SOURCE", str(_folder(tmp_path, "a")))
    b = _folder(tmp_path, "b")
    assert main(["--source", str(b), "inventory"]) == 0
    assert Catalog(data / "catalog.db").source() == str(b.resolve())


def test_a_different_source_is_refused_until_rebound(
    data: Path, tmp_path: Path
) -> None:
    a, b = _folder(tmp_path, "a"), _folder(tmp_path, "b")
    assert main(["--source", str(a), "inventory"]) == 0
    with pytest.raises(SystemExit) as exit_:
        main(["--source", str(b), "inventory"])
    assert exit_.value.code == 2
    assert main(["--source", str(b), "--rebind-source", "inventory"]) == 0
    assert Catalog(data / "catalog.db").source() == str(b.resolve())


def test_a_source_that_is_not_a_folder_is_refused_and_not_recorded(
    data: Path, tmp_path: Path
) -> None:
    with pytest.raises(SystemExit) as exit_:
        main(["--source", str(tmp_path / "typo"), "inventory"])
    assert exit_.value.code == 2
    assert not (data / "catalog.db").exists()
