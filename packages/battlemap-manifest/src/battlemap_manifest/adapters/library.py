"""Walk a library: its files, their tags and its manifests. Read-only."""

import os
from collections.abc import Callable, Collection, Sequence
from pathlib import Path

from battlemap_manifest.domain.check import is_map_file
from battlemap_manifest.domain.manifest import Manifest, Problem, nfc, parse

MANIFEST = "manifest.csv"

TagReader = Callable[[Path], frozenset[str]]


def _fail(error: OSError) -> None:
    raise error  # an unreadable folder must not look like an empty one


def list_files(root: Path) -> tuple[list[str], list[str]]:
    """Every file, and every symbolic link, from the root, '/'-separated.

    Hidden files and folders are left out. Links are never followed.
    """
    found: list[str] = []
    links: list[str] = []
    for folder, folders, names in os.walk(root, onerror=_fail):
        folders[:] = sorted(name for name in folders if not name.startswith("."))
        base = Path(folder).relative_to(root)
        here = Path(folder)
        links += [(base / n).as_posix() for n in folders if (here / n).is_symlink()]
        for name in sorted(n for n in names if not n.startswith(".")):
            into = links if (here / name).is_symlink() else found
            into.append((base / name).as_posix())
    return found, links


def read_file_tags(
    root: Path,
    files: Sequence[str],
    named: Collection[str],
    ignored: Collection[str],
    tags_of: TagReader,
) -> dict[str, frozenset[str]]:
    """Each file with its tags.

    Tags are read for map files and for every file a row names; any other
    file's, and an ignored file's, are never compared with anything.
    """

    def wanted(path: str) -> bool:
        return nfc(path) not in ignored and (is_map_file(path) or nfc(path) in named)

    return {f: tags_of(root / f) if wanted(f) else frozenset() for f in files}


def read_manifest(path: Path, *, folder: str, name: str) -> Manifest:
    try:
        text = path.read_text(encoding="utf-8-sig")
    except UnicodeDecodeError:
        return Manifest(name, folder, (), (Problem(name, 1, "not UTF-8 text"),))
    return parse(text, folder=folder, name=name)


def read_manifests(
    root: Path, files: Sequence[str], links: Sequence[str], extra: Sequence[Path]
) -> list[Manifest]:
    """The library's manifests, then each extra one as if it sat at the root.

    A manifest that is a link is not read, but it still counts as a bad one:
    a farther manifest must not step in for it.
    """
    inside = [
        read_manifest(root / f, folder=f.rpartition("/")[0], name=f)
        for f in files
        if f.rpartition("/")[2] == MANIFEST
    ]
    linked = [
        Manifest(f, f.rpartition("/")[0], (), (Problem(f, 1, "a link; not read"),))
        for f in links
        if f.rpartition("/")[2] == MANIFEST
    ]
    return inside + linked + [read_manifest(p, folder="", name=str(p)) for p in extra]
