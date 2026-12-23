"""manifest.ignore: .gitignore rules over library paths."""

import pytest

from battlemap_manifest.adapters.ignore import parse_ignore

LIST = """\
# Foundry previews
*-thumb.webp

Pack/#0_PROPS/
/Unsorted/stray.png
!keep-thumb.webp
"""


@pytest.mark.parametrize(
    ("path", "ignored"),
    [
        ("a/b/x-thumb.webp", True),
        ("Pack/#0_PROPS/deep/er/y.png", True),
        ("Other/Pack/#0_PROPS/y.png", False),
        ("Unsorted/stray.png", True),
        ("More/Unsorted/stray.png", False),
        ("a/keep-thumb.webp", False),
        ("a/map.webp", False),
    ],
)
def test_patterns_follow_gitignore(path: str, ignored: bool) -> None:
    assert (path in parse_ignore(LIST).ignored([path])) is ignored


def test_patterns_that_match_nothing_are_named_with_their_line() -> None:
    unused = parse_ignore(LIST).unused(["x-thumb.webp", "Unsorted/stray.png"])
    assert unused == (
        "manifest.ignore:4  Pack/#0_PROPS/",
        "manifest.ignore:6  !keep-thumb.webp",
    )


def test_accents_match_in_both_unicode_forms() -> None:
    assert parse_ignore("Cafe\u0301/\n").ignored(["Caf\u00e9/a.png"])


def test_an_empty_list_ignores_nothing() -> None:
    assert parse_ignore("").ignored(["a.png"]) == frozenset()
    assert parse_ignore("# note\n\n").unused(["a.png"]) == ()


def test_a_bad_pattern_is_an_error_that_names_its_line() -> None:
    with pytest.raises(OSError, match="manifest.ignore:2"):
        parse_ignore("a\n!\n")


@pytest.mark.parametrize("pattern", ["[Day-Night] Tavern/", "Maps [z-a]/"])
def test_a_reversed_range_is_a_bad_pattern(pattern: str) -> None:
    with pytest.raises(OSError, match="manifest.ignore:1"):
        parse_ignore(pattern + "\n")


@pytest.mark.parametrize(
    "patterns",
    ["!*.webp\nPack/", "Pack/\n!Pack/keep.webp", "Pack/\n!Pack/**", "Pack/*\n!Pack/"],
)
def test_nothing_inside_an_ignored_folder_comes_back(patterns: str) -> None:
    assert parse_ignore(patterns).ignored(["Pack/keep.webp"])


def test_a_folder_that_comes_back_brings_its_files() -> None:
    found = parse_ignore("/*\n!/Pack/\n").ignored(["Pack/a.webp", "b.webp"])
    assert found == {"b.webp"}
