"""Walk a library: its files, their tags and its manifests. Read-only."""

import os
from collections.abc import Callable, Sequence
from pathlib import Path

from battlemap_manifest.domain.check import is_map_file
from battlemap_manifest.domain.manifest import Manifest, Problem, parse

MANIFEST = "manifest.csv"

TagReader = Callable[[Path], frozenset[str]]


def _fail(error: OSError) -> None:
    raise error  # an unreadable folder must not look like an empty one


def list_files(root: Path) -> list[str]:
    """Every file from the root, '/'-separated, without hidden files."""
    found: list[str] = []
    for folder, folders, names in os.walk(root, onerror=_fail):
        folders[:] = sorted(name for name in folders if not name.startswith("."))
        base = Path(folder).relative_to(root)
        found += [(base / n).as_posix() for n in sorted(names) if n[0] != "."]
    return found


def read_file_tags(
    root: Path, files: Sequence[str], tags_of: TagReader
) -> dict[str, frozenset[str]]:
    """Each file with its tags; only map files are asked for theirs."""
    return {f: tags_of(root / f) if is_map_file(f) else frozenset() for f in files}


def read_manifest(path: Path, *, folder: str, name: str) -> Manifest:
    try:
        text = path.read_text(encoding="utf-8-sig")
    except UnicodeDecodeError:
        return Manifest(name, folder, (), (Problem(name, 1, "not UTF-8 text"),))
    return parse(text, folder=folder, name=name)


def read_manifests(
    root: Path, files: Sequence[str], extra: Sequence[Path]
) -> list[Manifest]:
    """The library's manifests, then each extra one as if it sat at the root."""
    inside = [
        read_manifest(root / f, folder=f.rpartition("/")[0], name=f)
        for f in files
        if f.rpartition("/")[2] == MANIFEST
    ]
    return inside + [read_manifest(p, folder="", name=str(p)) for p in extra]
