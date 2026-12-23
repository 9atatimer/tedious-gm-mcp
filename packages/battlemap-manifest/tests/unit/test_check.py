"""The agreed table: what is silent, ready, amber and red."""

from battlemap_manifest.domain.check import Code, Finding, Level, check
from battlemap_manifest.domain.manifest import parse

HEAD = "creator,filename,filepath,tags,file_id\n"
FILE = "Coasts/A.webp"


def run(
    manifests: dict[str, str], files: dict[str, set[str]]
) -> list[tuple[Code, str | None]]:
    return [(f.code, f.path) for f in findings(manifests, files)]


def findings(
    manifests: dict[str, str], files: dict[str, set[str]]
) -> tuple[Finding, ...]:
    """manifests: folder -> rows. files: path -> tags on the file."""
    parsed = [
        parse(HEAD + rows, folder=folder, name=f"{folder}/manifest.csv".lstrip("/"))
        for folder, rows in manifests.items()
    ]
    return check(
        parsed, {path: frozenset(tags) for path, tags in files.items()}
    ).findings


def test_a_match_is_silent() -> None:
    row = "Dransky,A.webp,Coasts,coast;map:a,id:1\n"
    assert run({"": row}, {FILE: {"map:a", "coast", "creator:dransky"}}) == []


def test_an_untagged_file_with_a_row_is_ready_to_apply() -> None:
    result = findings({"": ",A.webp,Coasts,map:a,\n"}, {FILE: set()})
    assert [(f.code, f.level) for f in result] == [(Code.READY, Level.READY)]
    assert result[0].tags == {"map:a"}


def test_different_tags_on_the_file_are_red_and_show_the_delta() -> None:
    result = findings({"": ",A.webp,Coasts,map:a;coast,\n"}, {FILE: {"map:a", "bay"}})
    assert [(f.code, f.level) for f in result] == [(Code.DELTA, Level.RED)]
    assert "bay" in " ".join(result[0].details)
    assert "coast" in " ".join(result[0].details)
    assert "map:a" not in " ".join(result[0].details)


def test_two_manifests_that_agree_are_amber() -> None:
    result = findings(
        {
            "": ",A.webp,Coasts,map:a;coast,\n",
            "Coasts": ",A.webp,.,coast;map:a,id:1\n",
        },
        {FILE: {"map:a", "coast"}},
    )
    assert [(f.code, f.level) for f in result] == [(Code.DUPLICATE, Level.AMBER)]


def test_agreeing_manifests_leave_an_untagged_file_ready() -> None:
    row = {"": ",A.webp,Coasts,map:a,\n", "Coasts": ",A.webp,.,map:a,\n"}
    assert run(row, {FILE: set()}) == [
        (Code.READY, FILE),
        (Code.DUPLICATE, FILE),
    ]


def test_two_manifests_that_differ_are_red_and_never_ready() -> None:
    result = findings(
        {
            "": ",A.webp,Coasts,map:a;season:summer,\n",
            "Coasts": ",A.webp,.,map:a;season:winter,\n",
        },
        {FILE: set()},
    )
    assert [(f.code, f.level) for f in result] == [(Code.CONFLICT, Level.RED)]
    assert "nearest: Coasts/manifest.csv:2" in result[0].details[0]
    assert "season:winter" in result[0].details[0]
    assert "season:summer" in result[0].details[1]


def test_a_blank_creator_is_not_filled_in_from_above() -> None:
    manifests = {
        "": "Dransky,A.webp,Coasts,map:a,\n",
        "Coasts": ",A.webp,.,map:a,\n",
    }
    assert run(manifests, {FILE: set()}) == [(Code.CONFLICT, FILE)]


def test_different_file_ids_conflict() -> None:
    manifests = {"": ",A.webp,Coasts,map:a,id:1\n", "Coasts": ",A.webp,.,map:a,id:2\n"}
    assert run(manifests, {FILE: set()}) == [(Code.CONFLICT, FILE)]


def test_the_file_differing_from_the_nearest_row_is_also_reported() -> None:
    manifests = {
        "": ",A.webp,Coasts,map:a,\n",
        "Coasts": ",A.webp,.,map:b,\n",
    }
    assert run(manifests, {FILE: {"map:a"}}) == [
        (Code.CONFLICT, FILE),
        (Code.DELTA, FILE),
    ]


def test_a_file_the_nearer_manifest_skips_uses_the_one_above() -> None:
    manifests = {
        "": ",A.webp,Coasts,map:a,\n",
        "Coasts": ",B.webp,.,map:b,\n",
    }
    files = {FILE: {"map:a"}, "Coasts/B.webp": {"map:b"}}
    assert run(manifests, files) == []


def test_two_rows_in_one_manifest_are_red_with_no_winner() -> None:
    rows = ",A.webp,Coasts,map:a,\n,A.webp,Coasts,map:a,\n"
    assert run({"": rows}, {FILE: set()}) == [(Code.AMBIGUOUS, FILE)]


def test_a_file_no_manifest_covers_is_red() -> None:
    result = findings({}, {FILE: set()})
    assert [(f.code, f.level) for f in result] == [(Code.MISSED, Level.RED)]


def test_only_map_files_count_as_missed() -> None:
    files: dict[str, set[str]] = {
        "catalog.csv": set(),
        "a.zip": set(),
        "b.dd2vtt": set(),
        "C.MP4": set(),
    }
    assert run({}, files) == [(Code.MISSED, "C.MP4"), (Code.MISSED, "b.dd2vtt")]


def test_a_row_whose_file_is_gone_is_red() -> None:
    result = findings({"": ",A.webp,Coasts,map:a,\n"}, {})
    assert [(f.code, f.level) for f in result] == [(Code.MISSING, Level.RED)]


def test_one_file_id_at_two_paths_is_moved_with_no_winner() -> None:
    rows = ",A.webp,Coasts,map:a,id:1\n,A.webp,Old,map:a,id:1\n"
    result = findings({"": rows}, {FILE: set()})
    assert [f.code for f in result] == [Code.MOVED]
    assert "Old/A.webp" in " ".join(result[0].details)


def test_an_invalid_nearer_row_does_not_let_the_farther_one_win() -> None:
    manifests = {
        "": ",A.webp,Coasts,map:a,\n",
        "Coasts": ",A.webp,.,map:a;season:summary,\n",
    }
    assert run(manifests, {FILE: set()}) == [(Code.INVALID, FILE)]


def test_accents_on_disk_match_in_both_unicode_forms() -> None:
    row = {"": ",Caf\u00e9.webp,.,map:a,\n"}
    assert run(row, {"Cafe\u0301.webp": {"map:a"}}) == []


def test_red_fails_and_amber_or_ready_do_not() -> None:
    ready = check([parse(HEAD + ",A.webp,.,map:a,\n", folder="", name="m")], {})
    assert ready.failed
    rows = parse(HEAD + ",A.webp,.,map:a,\n", folder="", name="m")
    assert not check([rows], {"A.webp": frozenset()}).failed


def test_file_ids_that_differ_conflict_even_behind_a_blank_one() -> None:
    manifests = {
        "": ",A.webp,C/D,map:a,id:1\n",
        "C": ",A.webp,D,map:a,id:2\n",
        "C/D": ",A.webp,.,map:a,\n",
    }
    assert run(manifests, {"C/D/A.webp": set()}) == [(Code.CONFLICT, "C/D/A.webp")]


def test_a_nearer_row_that_names_no_file_holds_back_the_farther_manifest() -> None:
    manifests = {
        "": ",A.webp,Coasts,map:old,\n,B.webp,Else,map:b,\n",
        "Coasts": ",A.webp,.,map:new,forest,\n",  # an unquoted comma
    }
    result = findings(manifests, {FILE: set(), "Else/B.webp": set()})
    assert [(f.code, f.path) for f in result] == [
        (Code.INVALID, None),
        (Code.HELD, FILE),
        (Code.READY, "Else/B.webp"),
    ]


def test_a_nearer_manifest_with_bad_columns_holds_back_the_farther_one() -> None:
    root = parse(HEAD + ",A.webp,Coasts,map:old,\n", folder="", name="manifest.csv")
    bad = parse("name\nA\n", folder="Coasts", name="Coasts/manifest.csv")
    result = check([root, bad], {FILE: frozenset()})
    assert [f.code for f in result.findings] == [Code.INVALID, Code.HELD]


def test_a_bad_row_holds_back_nothing_its_own_manifest_lists_well() -> None:
    rows = ",A.webp,Coasts,map:a,\n,B.webp,.,map:b,oops,\n"
    assert run({"": rows}, {FILE: set()}) == [
        (Code.INVALID, None),
        (Code.READY, FILE),
    ]


def test_a_link_is_red_and_never_ready() -> None:
    rows = parse(HEAD + ",A.webp,.,map:a,\n", folder="", name="m")
    result = check([rows], {}, links=["A.webp"])
    assert [(f.code, f.path) for f in result.findings] == [(Code.LINK, "A.webp")]
    assert result.failed


def test_an_ignored_file_is_not_missed_but_is_counted() -> None:
    files = {FILE: frozenset[str](), "notes.txt": frozenset[str]()}
    result = check([], files, ignored=[FILE, "notes.txt"])
    assert result.findings == ()
    assert result.ignored == 1  # notes.txt was never going to be checked


def test_an_ignored_file_that_a_manifest_lists_is_red_and_never_ready() -> None:
    rows = parse(HEAD + ",A.webp,Coasts,map:a,\n", folder="", name="manifest.csv")
    result = check([rows], {FILE: frozenset()}, ignored=[FILE])
    assert [(f.code, f.level) for f in result.findings] == [(Code.IGNORED, Level.RED)]
    assert "manifest.csv:2" in result.findings[0].details[0]


def test_a_pattern_that_matches_nothing_is_amber() -> None:
    result = check([], {}, unused=["manifest.ignore:3  *.typo"])
    assert [(f.code, f.level) for f in result.findings] == [(Code.UNUSED, Level.AMBER)]
    assert not result.failed


def test_an_ignored_link_is_silent() -> None:
    assert check([], {}, links=["A.webp"], ignored=["A.webp"]).findings == ()
