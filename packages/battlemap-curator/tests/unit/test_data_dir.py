"""The data dir never resolves inside the repository."""

from pathlib import Path

import pytest

from curator.cli import data_dir

REPO = Path(__file__).resolve().parents[4]


def test_the_default_data_dir_is_outside_the_repo(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.delenv("XDG_DATA_HOME", raising=False)
    assert not data_dir().resolve().is_relative_to(REPO)


def test_xdg_data_home_moves_the_data_dir(
    monkeypatch: pytest.MonkeyPatch, tmp_path: Path
) -> None:
    monkeypatch.setenv("XDG_DATA_HOME", str(tmp_path))
    assert data_dir() == tmp_path / "battlemap-curator"


def test_a_relative_xdg_data_home_is_ignored(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("XDG_DATA_HOME", ".cache")
    assert data_dir() == Path.home() / ".local" / "share" / "battlemap-curator"
