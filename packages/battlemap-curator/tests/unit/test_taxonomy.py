"""The batch prompt lists the names in order; answers parse by position."""

from curator.domain.taxonomy import Answer, parse, prompt


def test_the_prompt_lists_every_name_in_order_and_the_row_format() -> None:
    text = prompt(["a.png", "b.jpg"])
    assert "Classify 2 images" in text
    assert "a.png\nb.jpg" in text
    assert "<file name only>|<LABEL>|<SETTING>|<PLACE>|<GRID>|" in text


def test_answers_parse_in_order_and_stray_text_is_ignored() -> None:
    text = (
        "Here:\n"
        "a.png|BATTLEMAP|FANTASY|DUNGEON|SQUARE|a crypt\n"
        "misspelt.jpg | worldmap | scifi | other | none | a star chart\n"
    )
    assert parse(text, 2) == [
        Answer("BATTLEMAP", "FANTASY", "DUNGEON", "SQUARE", "a crypt"),
        Answer("WORLDMAP", "SCIFI", "OTHER", "NONE", "a star chart"),
    ]


def test_too_few_rows_is_no_answer() -> None:
    assert parse("a.png|BATTLEMAP|FANTASY|DUNGEON|SQUARE|x\n", 2) is None


def test_the_last_rows_are_the_answer_when_the_model_drafts_first() -> None:
    text = "x|OTHER|OTHER|OTHER|NONE|draft\ny|BATTLEMAP|MODERN|TOWN|NONE|final\n"
    answers = parse(text, 1)
    assert answers is not None and answers[0].label == "BATTLEMAP"


def test_a_value_outside_the_taxonomy_leaves_the_answer_incomplete() -> None:
    answers = parse("a|BATTLEMAP|FANTASY|VOLCANO|SQUARE|lava\n", 1)
    assert answers is not None
    assert answers[0].site is None and not answers[0].complete
