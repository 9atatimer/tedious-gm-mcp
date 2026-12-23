"""Rows: which are valid, and which file each one names."""

import pytest

from battlemap_manifest.domain.manifest import parse

HEAD = "creator,filename,filepath,tags,file_id\n"


def problem(row: str, *, folder: str = "") -> str:
    """The one problem a single-row manifest gives, or ''."""
    parsed = parse(HEAD + row, folder=folder, name="manifest.csv")
    assert len(parsed.rows) + len(parsed.problems) == 1
    return parsed.problems[0].reason if parsed.problems else ""


def test_row_resolves_against_its_manifests_folder() -> None:
    text = HEAD + "Dransky,A.webp,Coastline01,map:a;coast,id:1\n"
    row = parse(text, folder="Coasts", name="Coasts/manifest.csv").rows[0]
    assert row.path == "Coasts/Coastline01/A.webp"
    assert row.line == 2
    assert row.tags == {"map:a", "coast"}


def test_dot_means_the_manifests_own_folder() -> None:
    text = HEAD + ",A.webp,.,map:a,\n"
    assert parse(text, folder="Coasts", name="m").rows[0].path == "Coasts/A.webp"
    assert parse(text, folder="", name="m").rows[0].path == "A.webp"


def test_creator_becomes_a_tag_on_the_file() -> None:
    row = parse(HEAD + "Brooks Pingston,A.jpg,.,map:a,\n", folder="", name="m").rows[0]
    assert row.file_tags == {"map:a", "creator:brooks-pingston"}
    assert row.tags == {"map:a"}


@pytest.mark.parametrize(
    ("tags", "reason"),
    [
        ("map:a;time:day;time:night", "time: used twice"),
        ("map:a;season:summary", "season:summary"),
        ("map:a;mood:grim", "unknown key mood:"),
        ("forest", "no map:"),
        ("", "no map:"),
        ("map:a;Forest", "Forest"),
        ("map:a;dark forest", "dark forest"),
        ("map:", "map:"),
        ("map:a;creator:x", "unknown key creator:"),
    ],
)
def test_bad_tags_are_invalid(tags: str, reason: str) -> None:
    assert reason in problem(f",A.webp,.,{tags},\n")


@pytest.mark.parametrize("folder", ["/abs", "../up", "a/../../b", "a\\b", ""])
def test_bad_folders_are_invalid(folder: str) -> None:
    assert "path" in problem(f",A.webp,{folder},map:a,\n")


@pytest.mark.parametrize("name", ["", "a/b.webp", ".."])
def test_bad_file_names_are_invalid(name: str) -> None:
    assert "name" in problem(f",{name},.,map:a,\n")


def test_an_invalid_row_still_names_its_file_when_it_can() -> None:
    bad = parse(HEAD + ",A.webp,.,forest,\n", folder="", name="m").problems[0]
    assert (bad.path, bad.line) == ("A.webp", 2)


def test_a_row_with_the_wrong_number_of_cells_is_invalid() -> None:
    assert "columns" in problem("A.webp,.\n")


def test_a_manifest_without_the_columns_is_one_problem() -> None:
    parsed = parse("name,tags\nA,map:a\n", folder="", name="m")
    assert parsed.rows == ()
    assert "columns" in parsed.problems[0].reason


def test_a_creator_with_no_usable_letters_is_invalid() -> None:
    assert "creator" in problem("???,A.webp,.,map:a,\n")


def test_accents_match_in_both_unicode_forms() -> None:
    text = HEAD + ",Cafe\u0301.webp,.,map:a,\n"
    assert parse(text, folder="", name="m").rows[0].path == "Caf\u00e9.webp"


@pytest.mark.parametrize(
    "rows",
    [
        ',A.webp,.,map:a,"id:1\n,B.webp,.,map:b,\n',  # never closed
        ',A.webp,.,map:a,"id:1\n,B.webp,.,map:b,"\n',  # closed a row too late
    ],
)
def test_a_stray_quote_never_swallows_rows_in_silence(rows: str) -> None:
    parsed = parse(HEAD + rows, folder="", name="m")
    assert parsed.rows == ()
    assert [p.line for p in parsed.problems] == [2]
