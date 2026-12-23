"""Compare manifests with the files and the tags the files carry.

The tags on a file are the record; a manifest is a proposal. A file whose
row is invalid, repeated or moved has no winner: a farther manifest never
steps in for it. When a manifest has a bad row that names no file, nobody
knows which file it meant, so every file below that manifest that only a
farther one covers is held back.
"""

from collections import defaultdict
from collections.abc import Collection, Iterable, Mapping, Sequence
from dataclasses import dataclass
from enum import Enum

from battlemap_manifest.domain.manifest import Manifest, Row, agree, nfc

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
    HELD = "HELD"
    LINK = "LINK"
    IGNORED = "IGNORED"
    CONFLICT = "CONFLICT"
    DELTA = "DELTA"
    MISSING = "MISSING"
    MISSED = "MISSED"
    READY = "READY"
    DUPLICATE = "DUPLICATE"
    UNUSED = "UNUSED"

    @property
    def level(self) -> Level:
        if self is Code.READY:
            return Level.READY
        return Level.AMBER if self in (Code.DUPLICATE, Code.UNUSED) else Level.RED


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
    ignored: int

    @property
    def failed(self) -> bool:
        return any(f.level is Level.RED for f in self.findings)

    def at(self, level: Level) -> tuple[Finding, ...]:
        return tuple(f for f in self.findings if f.level is level)


def is_map_file(path: str) -> bool:
    return path.rpartition(".")[2].lower() in MAP_EXTENSIONS


def check(
    manifests: Sequence[Manifest],
    files: Mapping[str, frozenset[str]],
    *,
    links: Sequence[str] = (),
    ignored: Collection[str] = (),
    unused: Sequence[str] = (),
) -> Result:
    """Judge every row and every file.

    Args:
        manifests: Every manifest that applies to the library.
        files: Each file in the library, from its root, with its tags.
        links: Symbolic links in the library; they are reported, not followed.
        ignored: Paths the owner left out of the check.
        unused: Ignore patterns that match nothing.
    """
    on_disk = {nfc(p): frozenset(nfc(t) for t in tags) for p, tags in files.items()}
    findings, blocked = _unusable(manifests)
    left_out = {nfc(path) for path in ignored}
    seen_links = {nfc(link) for link in links} - left_out
    findings += [Finding(Code.LINK, link, ("not followed",)) for link in seen_links]
    findings += [Finding(Code.UNUSED, pattern) for pattern in unused]
    blocked |= seen_links
    nearest_first = sorted(manifests, key=lambda m: _depth(m.folder), reverse=True)
    rows_for: dict[str, list[Row]] = defaultdict(list)
    source: dict[str, Manifest] = {}
    for manifest in nearest_first:
        for row in manifest.rows:
            rows_for[row.path].append(row)
            source.setdefault(row.path, manifest)
    for path in left_out & rows_for.keys():
        listed = ", ".join(row.where for row in rows_for[path])
        findings.append(Finding(Code.IGNORED, path, (f"but listed at {listed}",)))
    blocked |= left_out
    held = _held(nearest_first, source, blocked)
    findings += held
    blocked |= {f.path for f in held if f.path}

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
    skipped = sum(is_map_file(path) for path in left_out & on_disk.keys())
    return Result(tuple(findings), matched, skipped)


def _depth(folder: str) -> int:
    return len(folder.split("/")) if folder else 0


def _held(
    nearest_first: Sequence[Manifest],
    source: Mapping[str, Manifest],
    blocked: Collection[str],
) -> list[Finding]:
    """Files whose row may be overridden by a nearer row that names no file."""
    unsure = [m for m in nearest_first if any(p.path is None for p in m.problems)]
    return [
        Finding(
            Code.HELD,
            path,
            (f"{doubt.name} is nearer and has a bad row that may be this file's",),
        )
        for path, used in source.items()
        if path not in blocked
        for doubt in [m for m in unsure if _overrides(m, used, path)][:1]
    ]


def _overrides(doubt: Manifest, used: Manifest, path: str) -> bool:
    """Whether `doubt` is nearer to the file than the manifest in use."""
    nearer = _depth(doubt.folder) > _depth(used.folder)
    return nearer and path.startswith(f"{nfc(doubt.folder)}/")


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
    same = agree(rows)
    if not same:
        found.append(Finding(Code.CONFLICT, path, _differences(rows)))
    if on_file and on_file != nearest.file_tags:
        found.append(Finding(Code.DELTA, path, _delta(nearest, on_file)))
    if not on_file and same:
        found.append(Finding(Code.READY, path, tags=nearest.file_tags))
    if same and len(rows) > 1:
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
