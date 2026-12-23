"""Manifest rows: what a valid row is, and which file it names.

A manifest describes files in its own folder and below. Paths are kept
relative to the library root, in Unicode NFC, because macOS and Dropbox can
store the same accent differently.
"""

import csv
import io
import re
import unicodedata
from collections.abc import Sequence
from dataclasses import dataclass

COLUMNS = ("creator", "filename", "filepath", "tags", "file_id")

# None: any slug.
KEYS: dict[str, frozenset[str] | None] = {
    "map": None,
    "pack": None,
    "campaign": None,
    "time": frozenset({"day", "night", "morning", "evening"}),
    "season": frozenset({"spring", "summer", "autumn", "winter"}),
    "weather": frozenset({"rain", "storm", "snow", "fog"}),
    "grid": frozenset({"yes", "no"}),
    "motion": frozenset({"static", "animated"}),
    "audio": frozenset({"yes", "no"}),
    "layer": frozenset({"base", "overlay", "roof", "vtt"}),
    "level": frozenset({"surface", "underground", "upper"}),
    "staged": frozenset({"no", "partial", "yes"}),
    "view": frozenset({"map", "scene"}),
}

SLUG = re.compile(r"[a-z0-9]+(?:-[a-z0-9]+)*")


@dataclass(frozen=True, slots=True)
class Row:
    """One valid row. `path` is relative to the library root."""

    path: str
    manifest: str
    line: int
    creator: str
    tags: frozenset[str]
    file_id: str

    @property
    def file_tags(self) -> frozenset[str]:
        """The tags the file itself should carry: the creator is one of them."""
        if not self.creator:
            return self.tags
        return self.tags | {f"creator:{slug(self.creator)}"}

    @property
    def where(self) -> str:
        return f"{self.manifest}:{self.line}"


@dataclass(frozen=True, slots=True)
class Problem:
    """A row, or a whole manifest, that cannot be used.

    `path` is None when it is not known which file, or files, it described.
    """

    manifest: str
    line: int
    reason: str
    path: str | None = None


@dataclass(frozen=True, slots=True)
class Manifest:
    name: str
    folder: str
    rows: tuple[Row, ...]
    problems: tuple[Problem, ...]


def nfc(text: str) -> str:
    return unicodedata.normalize("NFC", text)


def slug(text: str) -> str:
    """'Brooks Pingston' -> 'brooks-pingston'; '' when nothing is usable."""
    plain = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode()
    return "-".join(re.findall(r"[a-z0-9]+", plain.lower()))


def tag_problem(tags: list[str]) -> str:
    """Why these tags are invalid, or ''."""
    seen: set[str] = set()
    for tag in tags:
        key, colon, value = tag.partition(":")
        if not colon:
            if not SLUG.fullmatch(tag):
                return f"bad tag '{tag}': lowercase letters, digits and '-' only"
            continue
        if key not in KEYS:
            return f"unknown key {key}:"
        if key in seen:
            return f"{key}: used twice"
        seen.add(key)
        allowed = KEYS[key]
        if not SLUG.fullmatch(value) or (allowed is not None and value not in allowed):
            return f"bad value {tag}"
    return "" if "map" in seen else "no map: tag"


def resolve(folder: str, filepath: str, filename: str) -> str | None:
    """The file's path from the library root, or None for a bad path."""
    if filename in ("", ".", "..") or "/" in filename or "\\" in filename:
        return None
    if not filepath or filepath.startswith("/") or "\\" in filepath:
        return None
    parts = [part for part in filepath.split("/") if part not in ("", ".")]
    if ".." in parts:
        return None
    base = [folder] if folder else []
    return nfc("/".join([*base, *parts, filename]))


def agree(rows: Sequence[Row]) -> bool:
    """Same content in every row; a blank file_id agrees with a filled one."""
    ids = {row.file_id for row in rows} - {""}
    content = {(row.creator, row.tags) for row in rows}
    return len(content) == 1 and len(ids) < 2


def parse(text: str, *, folder: str, name: str) -> Manifest:
    """Read one manifest.

    Args:
        text: The CSV text.
        folder: The manifest's folder from the library root; '' for the root.
        name: What to call the manifest in a report.

    A manifest that is not well-formed CSV gives no rows at all: a stray quote
    can swallow the rows after it, so none of them can be trusted.
    """
    reader = csv.reader(io.StringIO(text, newline=""), strict=True)
    line = 1
    rows: list[Row] = []
    problems: list[Problem] = []
    try:
        header = next(reader, [])
        if tuple(header) != COLUMNS:
            reason = f"the columns must be {','.join(COLUMNS)}"
            return Manifest(name, folder, (), (Problem(name, 1, reason),))
        line = reader.line_num + 1
        for cells in reader:
            if cells:
                parsed = _row(cells, folder=folder, name=name, line=line)
                if isinstance(parsed, Row):
                    rows.append(parsed)
                else:
                    problems.append(parsed)
            line = reader.line_num + 1
    except csv.Error as exc:
        reason = f"not readable as CSV from here on: {exc}"
        return Manifest(name, folder, (), (Problem(name, line, reason),))
    return Manifest(name, folder, tuple(rows), tuple(problems))


def _row(cells: list[str], *, folder: str, name: str, line: int) -> Row | Problem:
    if len(cells) != len(COLUMNS):
        reason = f"{len(cells)} columns, not {len(COLUMNS)}"
        return Problem(name, line, reason)
    if any("\n" in cell or "\r" in cell for cell in cells):
        reason = "a line break inside a cell: look for a stray quote"
        return Problem(name, line, reason)
    creator, filename, filepath, tag_text, file_id = cells
    path = resolve(folder, filepath, filename)
    if path is None:
        reason = f"bad file name or path: '{filename}' in '{filepath}'"
        return Problem(name, line, reason)
    tags = [tag for tag in tag_text.split(";") if tag_text]
    reason = tag_problem(tags)
    if not reason and creator and not slug(creator):
        reason = f"creator '{creator}' has no letters a tag can hold"
    if reason:
        return Problem(name, line, reason, path)
    return Row(path, name, line, creator, frozenset(tags), file_id)
