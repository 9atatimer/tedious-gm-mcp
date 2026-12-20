"""File names from the Reddit intake parse into post id, part and grid cells.

The names are made up in the intake's shape: `<title>-<post id>[-<part>]`."""

from curator.domain.names import Name, parse


def test_a_gallery_part_with_a_grid_size() -> None:
    assert parse("Frozen-Mill-Ruins-52x29-1abc2de-02.jpg") == Name(
        "Frozen-Mill-Ruins-52x29", "1abc2de", 2, (52, 29)
    )


def test_a_single_image_post_with_no_part() -> None:
    name = parse("Marsh-Crossing-22x40-Battlemap-by-Some-Cartographer-1xyz3ab.jpg")
    assert (name.post_id, name.part, name.cells) == ("1xyz3ab", None, (22, 40))


def test_a_name_with_no_grid_size_and_no_post_id() -> None:
    name = parse("haunted-manor.png")
    assert name == Name("haunted-manor", None, None, None)


def test_an_implausible_size_is_not_a_grid() -> None:
    assert parse("Map-1920x1080-1abcd2e.png").cells is None
