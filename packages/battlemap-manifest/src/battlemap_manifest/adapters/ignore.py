"""manifest.ignore: which library files the check leaves out, by .gitignore rules.

pathspec reads each pattern. How patterns combine is done here, because its own
lists differ from git when a `!` meets an ignored folder: git decides each
folder first, and nothing inside an ignored folder comes back.
"""

import re
from collections.abc import Collection
from dataclasses import dataclass
from pathlib import Path

from pathspec.patterns.gitignore.base import GitIgnorePatternError
from pathspec.patterns.gitignore.spec import GitIgnoreSpecPattern

from battlemap_manifest.domain.manifest import nfc

IGNORE = "manifest.ignore"
SLASH = "ps_d"  # pathspec's name for the slash after a matched folder


@dataclass(frozen=True, slots=True)
class Pattern:
    """One line of the list. `include` is False for a `!` line."""

    where: str
    include: bool
    regex: re.Pattern[str]

    def names(self, path: str) -> bool:
        """Whether it names this path itself, not only a folder around it.

        A folder's path ends in '/'.
        """
        for match in self.regex.finditer(path):
            if not match.groupdict().get(SLASH):
                # 'Pack/**' matches all of 'Pack/' but names only what is in it.
                return not (path.endswith("/") and match.end() == len(path))
            if match.end(SLASH) == len(path):
                return True
        return False


@dataclass(frozen=True, slots=True)
class IgnoreList:
    patterns: tuple[Pattern, ...]

    def ignored(self, paths: Collection[str]) -> frozenset[str]:
        """The paths left out, in Unicode NFC."""
        folders: dict[str, bool] = {"": False}
        return frozenset(
            nfc(path) for path in paths if self._leaves_out(nfc(path), folders)
        )

    def unused(self, paths: Collection[str]) -> tuple[str, ...]:
        """The patterns that match none of the paths, with their lines."""
        known = [nfc(path) for path in paths]
        return tuple(
            pattern.where
            for pattern in self.patterns
            if not any(pattern.regex.search(path) for path in known)
        )

    def _leaves_out(self, path: str, folders: dict[str, bool]) -> bool:
        """`folders` remembers each folder's answer."""
        parent = path.rstrip("/").rpartition("/")[0]
        parent += "/" if parent else ""
        if parent not in folders:
            folders[parent] = self._leaves_out(parent, folders)
        if folders[parent]:
            return True
        for pattern in reversed(self.patterns):  # the last match wins
            if pattern.names(path):
                return pattern.include
        return False


def parse_ignore(text: str) -> IgnoreList:
    """Read the list.

    Raises:
        OSError: A pattern is not valid. The list is never applied in part.
    """
    patterns: list[Pattern] = []
    for number, line in enumerate(nfc(text).splitlines(), 1):
        try:
            parsed = GitIgnoreSpecPattern(line)
        except (GitIgnorePatternError, re.error) as exc:
            raise OSError(f"{IGNORE}:{number} bad pattern '{line}'") from exc
        if parsed.include is not None and parsed.regex is not None:
            where = f"{IGNORE}:{number}  {line}"
            patterns.append(Pattern(where, parsed.include, parsed.regex))
    return IgnoreList(tuple(patterns))


def read_ignore(root: Path) -> IgnoreList:
    """The library's own list; without one, nothing is left out.

    Raises:
        OSError: The list is a link, or cannot be read or used.
    """
    if (root / IGNORE).is_symlink():
        raise OSError(f"{IGNORE} is a link; links are not followed")
    try:
        text = (root / IGNORE).read_text(encoding="utf-8-sig")
    except FileNotFoundError:
        return parse_ignore("")
    except UnicodeDecodeError as exc:
        raise OSError(f"{IGNORE} is not UTF-8 text") from exc
    return parse_ignore(text)
