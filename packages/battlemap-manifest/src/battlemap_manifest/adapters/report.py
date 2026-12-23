"""The report: red first, then what is ready to apply, then amber."""

from collections import Counter
from collections.abc import Iterator, Sequence

from battlemap_manifest.domain.check import Code, Finding, Level, Result

COLOUR = {Level.RED: "31", Level.READY: "1;34", Level.AMBER: "33"}
TITLE = {
    Level.RED: "RED",
    Level.READY: "READY TO APPLY",
    Level.AMBER: "AMBER",
}


def printable(text: str) -> str:
    """File names come from strangers: no control character is printed."""
    return "".join(c if c.isprintable() else "?" for c in text)


def _folder(path: str) -> str:
    """At most two levels, so a deep pack is one line."""
    return "/".join(path.split("/")[:-1][:2]) or "(library root)"


def _missed(findings: Sequence[Finding], *, listed: bool) -> Iterator[str]:
    yield f"  MISSED  {len(findings)} map files that no manifest covers"
    if listed:
        for f in findings:
            yield f"    {f.path}{'  (has tags)' if f.tags else ''}"
        return
    for folder, count in Counter(_folder(f.path or "") for f in findings).most_common():
        yield f"    {count:>6}  {folder}"


def _section(level: Level, result: Result, *, list_missed: bool) -> Iterator[str]:
    findings = result.at(level)
    if not findings:
        return
    yield f"{TITLE[level]} ({len(findings)})"
    for f in findings:
        if f.code is Code.MISSED:
            continue
        yield f"  {f.code.value}  {f.path or '(whole manifest or row)'}"
        yield from (f"    {line}" for line in f.details)
        if f.code is Code.READY:
            yield f"    {'; '.join(sorted(f.tags))}"
    missed = [f for f in findings if f.code is Code.MISSED]
    if missed:
        yield from _missed(missed, listed=list_missed)


def render(result: Result, *, list_missed: bool, colour: bool) -> str:
    lines: list[str] = []
    for level in Level:
        section = _section(level, result, list_missed=list_missed)
        for i, line in enumerate(section):
            text = printable(line)
            if i == 0 and colour:
                text = f"\x1b[{COLOUR[level]}m{text}\x1b[0m"
            lines.append(text)
        if lines and lines[-1]:
            lines.append("")
    totals = ", ".join(f"{level.value} {len(result.at(level))}" for level in Level)
    lines.append(f"{totals}, matched {result.matched}, ignored {result.ignored}")
    return "\n".join(lines)
