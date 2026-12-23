"""manifest.ignore: which library files the check leaves out, by .gitignore rules."""

from collections.abc import Collection
from dataclasses import dataclass
from pathlib import Path

from pathspec import GitIgnoreSpec
from pathspec.patterns.gitignore.base import GitIgnorePatternError

from battlemap_manifest.domain.manifest import nfc

IGNORE = "manifest.ignore"


@dataclass(frozen=True, slots=True)
class IgnoreList:
    """One spec for the whole list, and one per pattern with where it stands."""

    whole: GitIgnoreSpec
    each: tuple[tuple[str, GitIgnoreSpec], ...]

    def ignored(self, paths: Collection[str]) -> frozenset[str]:
        """The paths left out, in Unicode NFC. The last matching pattern wins."""
        return frozenset(nfc(p) for p in paths if self.whole.match_file(nfc(p)))

    def unused(self, paths: Collection[str]) -> tuple[str, ...]:
        """The patterns that match none of the paths, with their lines."""
        known = [nfc(p) for p in paths]
        return tuple(
            where
            for where, spec in self.each
            if not any(p.match_file(k) for p in spec.patterns for k in known)
        )


def parse_ignore(text: str) -> IgnoreList:
    """Read the list.

    Raises:
        OSError: A pattern is not valid. The list is never applied in part.
    """
    lines = nfc(text).splitlines()
    each: list[tuple[str, GitIgnoreSpec]] = []
    for number, line in enumerate(lines, 1):
        if not line.strip() or line.startswith("#"):
            continue
        try:
            each.append(
                (f"{IGNORE}:{number}  {line}", GitIgnoreSpec.from_lines([line]))
            )
        except GitIgnorePatternError as exc:
            raise OSError(f"{IGNORE}:{number} bad pattern '{line}'") from exc
    return IgnoreList(GitIgnoreSpec.from_lines(lines), tuple(each))


def read_ignore(root: Path) -> IgnoreList:
    """The library's own list; without one, nothing is left out."""
    try:
        text = (root / IGNORE).read_text(encoding="utf-8-sig")
    except FileNotFoundError:
        return parse_ignore("")
    except UnicodeDecodeError as exc:
        raise OSError(f"{IGNORE} is not UTF-8 text") from exc
    return parse_ignore(text)
