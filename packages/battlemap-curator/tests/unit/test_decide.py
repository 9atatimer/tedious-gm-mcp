"""Each image gets one action from its label, its grid and its siblings."""

from curator.domain.decide import Item, actions


def test_each_kind_of_image_gets_its_action() -> None:
    result = actions(
        [
            Item("a-1aaaaa1.jpg", "s1", "1aaaaa1", "BATTLEMAP", "NONE"),
            Item("b-1bbbbb1.jpg", "s2", "1bbbbb1", "BATTLEMAP", "SQUARE"),
            Item("c-1ccccc1.jpg", "s3", "1ccccc1", "BATTLEMAP", "HEX"),
            Item("d-1ddddd1.jpg", "s4", "1ddddd1", "WORLDMAP", "NONE"),
            Item("e-1eeeee1.jpg", "s5", "1eeeee1", None, None),
            Item("f-1fffff1.jpg", "s6", "1fffff1", "BATTLEMAP", None),
        ]
    )
    assert result == {
        "a-1aaaaa1.jpg": "copy",
        "b-1bbbbb1.jpg": "degrid",
        "c-1ccccc1.jpg": "review",
        "d-1ddddd1.jpg": "catalog",
        "e-1eeeee1.jpg": "unclassified",
        "f-1fffff1.jpg": "review",
    }


def test_a_gridded_part_with_a_gridless_sibling_is_a_variant() -> None:
    result = actions(
        [
            Item("m-1abcde2-01.jpg", "s1", "1abcde2", "BATTLEMAP", "SQUARE"),
            Item("m-1abcde2-02.jpg", "s2", "1abcde2", "BATTLEMAP", "NONE"),
        ]
    )
    assert result == {"m-1abcde2-01.jpg": "variant", "m-1abcde2-02.jpg": "copy"}


def test_a_byte_identical_repost_is_a_duplicate_of_the_first_name() -> None:
    result = actions(
        [
            Item("z-1zzzzz1.jpg", "same", "1zzzzz1", "BATTLEMAP", "NONE"),
            Item("a-1aaaaa1.jpg", "same", "1aaaaa1", "BATTLEMAP", "NONE"),
        ]
    )
    assert result == {"a-1aaaaa1.jpg": "copy", "z-1zzzzz1.jpg": "duplicate"}


def test_a_classified_copy_wins_over_a_newer_unclassified_twin() -> None:
    result = actions(
        [
            Item("b-1bbbbb1.jpg", "same", "1bbbbb1", "BATTLEMAP", "NONE"),
            Item("a-1aaaaa1.jpg", "same", "1aaaaa1", None, None),
        ]
    )
    assert result == {"b-1bbbbb1.jpg": "copy", "a-1aaaaa1.jpg": "duplicate"}
