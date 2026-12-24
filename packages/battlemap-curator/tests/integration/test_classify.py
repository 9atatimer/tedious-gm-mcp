"""classify against a fake model server, on small real image files."""

from pathlib import Path
from typing import Any

import pytest
from PIL import Image

from curator import cli
from curator.adapters.catalog import Catalog, Entry


class FakeServer:
    """Records start/stop; answers with whatever `reply` holds."""

    stopped = False
    fail_start = False
    reply = "nothing useful"

    def __init__(self, log_path: Path) -> None:
        self.model = "fake"

    def start(self) -> None:
        if FakeServer.fail_start:
            raise TimeoutError("mtplx did not answer")

    def stop(self) -> None:
        FakeServer.stopped = True

    def ask(self, content: list[dict[str, Any]], max_tokens: int = 2048) -> str:
        return FakeServer.reply


@pytest.fixture
def setup(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> tuple[Catalog, Path]:
    monkeypatch.setattr(cli, "Server", FakeServer)
    FakeServer.stopped, FakeServer.fail_start = False, False
    src = tmp_path / "src"
    src.mkdir()
    Image.new("RGB", (8, 8)).save(src / "a.png")
    cat = Catalog(tmp_path / "c.db")
    cat.add([Entry("a.png", "s1", None, None, "a", None, 8, 8)])
    return cat, src


def test_a_failed_start_still_stops_the_server(
    setup: tuple[Catalog, Path], tmp_path: Path
) -> None:
    cat, src = setup
    FakeServer.fail_start = True
    with pytest.raises(TimeoutError):
        cli.classify(cat, src, tmp_path / "data", None, 5)
    assert FakeServer.stopped


def test_an_unanswered_single_image_is_counted_incomplete(
    setup: tuple[Catalog, Path], tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    cat, src = setup
    cli.classify(cat, src, tmp_path / "data", None, 5)
    out = capsys.readouterr()
    assert "incomplete=1" in out.out
    assert "no answer for a.png" in out.err
    assert cat.unclassified() == ["a.png"]
