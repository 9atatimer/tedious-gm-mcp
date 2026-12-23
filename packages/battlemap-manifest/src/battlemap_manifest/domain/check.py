"""Compare manifests with the files and the tags the files carry.

The tags on a file are the record; a manifest is a proposal. A file whose
row is invalid, repeated or moved has no winner: a farther manifest never
steps in for it.
"""

from collections import defaultdict
from collections.abc import Iterable, Mapping, Sequence
from dataclasses import dataclass
from enum import Enum

from battlemap_manifest.domain.manifest import Manifest, Row, nfc

MAP_EXTENSIONS = frozenset(
    {"jpg", "jpeg", "png", "webp", "mp4", "webm", "mov", "m4v", "dd2vtt"}
)


class Level(Enum):
    RED = "red"
    READY = "ready to apply"
    AMBER = "amber"


class Code(Enum):
    """In report order."""

    INVALID = "INVALID"
    AMBIGUOUS = "AMBIGUOUS"
    MOVED = "MOVED"
    CONFLICT = "CONFLICT"
    DELTA = "DELTA"
    MISSING = "MISSING"
    MISSED = "MISSED"
    READY = "READY"
    DUPLICATE = "DUPLICATE"

    @property
    def level(self) -> Level:
        if self is Code.READY:
            return Level.READY
        return Level.AMBER if self is Code.DUPLICATE else Level.RED


@dataclass(frozen=True, slots=True)
class Finding:
    code: Code
    path: str | None
    details: tuple[str, ...] = ()
    tags: frozenset[str] = frozenset()

    @property
    def level(self) -> Level:
        return self.code.level


@dataclass(frozen=True, slots=True)
class Result:
    findings: tuple[Finding, ...]
    matched: int

    @property
    def failed(self) -> bool:
        return any(f.level is Level.RED for f in self.findings)

    def at(self, level: Level) -> tuple[Finding, ...]:
        return tuple(f for f in self.findings if f.level is level)


def is_map_file(path: str) -> bool:
    return path.rpartition(".")[2].lower() in MAP_EXTENSIONS


def check(manifests: Sequence[Manifest], files: Mapping[str, frozenset[str]]) -> Result:
    """Judge every row and every file.

    Args:
        manifests: Every manifest that applies to the library.
        files: Each file in the library, from its root, with its tags.
    """
    on_disk = {nfc(p): frozenset(nfc(t) for t in tags) for p, tags in files.items()}
    findings, blocked = _unusable(manifests)
    rows_for: dict[str, list[Row]] = defaultdict(list)
    for manifest in sorted(manifests, key=_depth, reverse=True):  # nearest first
        for row in manifest.rows:
            rows_for[row.path].append(row)

    matched = 0
    for path, rows in rows_for.items():
        if path in blocked:
            continue
        judged = _judge(path, rows, on_disk.get(path))
        findings.extend(judged)
        matched += not judged
    covered = blocked | rows_for.keys()
    findings.extend(
        Finding(Code.MISSED, path, tags=tags)
        for path, tags in on_disk.items()
        if is_map_file(path) and path not in covered
    )
    order = list(Code)
    findings.sort(key=lambda f: (order.index(f.code), f.path or ""))
    return Result(tuple(findings), matched)


def _depth(manifest: Manifest) -> int:
    return len(manifest.folder.split("/")) if manifest.folder else 0


def _unusable(manifests: Iterable[Manifest]) -> tuple[list[Finding], set[str]]:
    """Rows with no winner, and the files they block."""
    findings: list[Finding] = []
    blocked: set[str] = set()
    paths_of: dict[str, set[str]] = defaultdict(set)
    rows_with: dict[str, list[Row]] = defaultdict(list)
    for manifest in manifests:
        for bad in manifest.problems:
            where = f"{bad.manifest}:{bad.line}"
            findings.append(
                Finding(Code.INVALID, bad.path, (f"{where}  {bad.reason}",))
            )
            if bad.path:
                blocked.add(bad.path)
        here: dict[str, list[Row]] = defaultdict(list)
        for row in manifest.rows:
            here[row.path].append(row)
            if row.file_id:
                paths_of[row.file_id].add(row.path)
                rows_with[row.file_id].append(row)
        for path, rows in here.items():
            if len(rows) > 1:
                where = ", ".join(row.where for row in rows)
                findings.append(Finding(Code.AMBIGUOUS, path, (f"listed at {where}",)))
                blocked.add(path)
    for file_id, paths in paths_of.items():
        if len(paths) > 1:
            details = tuple(f"{r.where}  {r.path}" for r in rows_with[file_id])
            findings.append(Finding(Code.MOVED, min(paths), details))
            blocked |= paths
    return findings, blocked


def _judge(
    path: str, rows: Sequence[Row], on_file: frozenset[str] | None
) -> list[Finding]:
    """One file's findings; none means the manifest matches the file."""
    nearest = rows[0]
    if on_file is None:
        listed = ", ".join(row.where for row in rows)
        return [Finding(Code.MISSING, path, (f"listed at {listed}",))]
    found: list[Finding] = []
    agree = all(row.agrees_with(nearest) for row in rows)
    if not agree:
        found.append(Finding(Code.CONFLICT, path, _differences(rows)))
    if on_file and on_file != nearest.file_tags:
        found.append(Finding(Code.DELTA, path, _delta(nearest, on_file)))
    if not on_file and agree:
        found.append(Finding(Code.READY, path, tags=nearest.file_tags))
    if agree and len(rows) > 1:
        listed = ", ".join(row.where for row in rows)
        found.append(Finding(Code.DUPLICATE, path, (f"same in {listed}",)))
    return found


def _differences(rows: Sequence[Row]) -> tuple[str, ...]:
    """Per row, only what the rows do not all share."""
    shared = frozenset.intersection(*(row.tags for row in rows))
    lines = []
    for i, row in enumerate(rows):
        parts = sorted(row.tags - shared)
        if len({r.creator for r in rows}) > 1:
            parts.append(f"creator={row.creator or '(blank)'}")
        if len({r.file_id for r in rows} - {""}) > 1:
            parts.append(f"file_id={row.file_id or '(blank)'}")
        label = "nearest" if i == 0 else "farther"
        lines.append(f"{label}: {row.where}  {'; '.join(parts) or '(nothing extra)'}")
    return tuple(lines)


def _delta(row: Row, on_file: frozenset[str]) -> tuple[str, ...]:
    only_file = "; ".join(sorted(on_file - row.file_tags)) or "(nothing extra)"
    only_row = "; ".join(sorted(row.file_tags - on_file)) or "(nothing extra)"
    return (f"only on the file: {only_file}", f"only in {row.where}: {only_row}")
