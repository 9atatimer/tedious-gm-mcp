"""The taxonomy, the batch prompt, and the model's answer.

Pure. The label and setting definitions are the ones the metal-racetrack
eval measured (tds-utils PR#967, battlemap findings), so that
measured accuracy carries over; site and grid are added. Answers are scored
by position, because models misspell long file names when they copy them.
"""

from collections.abc import Sequence
from dataclasses import dataclass

LABELS = ("BATTLEMAP", "INPROGRESS", "WORLDMAP", "TABLETOP", "OTHER")
SETTINGS = ("FANTASY", "MODERN", "POSTAPOC", "SCIFI", "OTHER")
SITES = (
    "DUNGEON", "CAVE", "TAVERN", "TOWN", "CASTLE", "TEMPLE", "INTERIOR",
    "FOREST", "SWAMP", "DESERT", "MOUNTAIN", "COAST", "SHIP", "ARCTIC",
    "ROAD", "PLANAR", "OTHER",
)  # fmt: skip
GRIDS = ("SQUARE", "HEX", "NONE")

_PROMPT = """\
Classify {n} images. They are attached to this message, in the same order as these file names. Do nothing else.

{names}

Labels (pick exactly one per image, judging only what the image shows, not the file name):
BATTLEMAP - a clean top-down tactical RPG map of a room, dungeon, or small area with no miniatures or tokens on it.
INPROGRESS - a battlemap that HAS tokens, miniatures, numbered markers, or game pieces on it.
WORLDMAP - a regional, continental, or world map (kingdoms, cities, coastlines, hex-crawl).
TABLETOP - a photograph of a physical tabletop with 3D terrain or painted miniatures.
OTHER - anything else (blank template, advertisement, meme, cover art, character art, isometric art).
Statues, furniture and creatures painted into the map art are not tokens. An image that pairs a top-down map with art or text is labelled by its map.

Also give a setting tag: one of {settings}.
Also give the main place shown: one of {sites}.
Also give the grid drawn over the map: SQUARE (square grid lines), HEX (hexagon grid), or NONE (no grid lines drawn).

Reply with exactly {n} lines and nothing else, in the order given:
<file name only>|<LABEL>|<SETTING>|<PLACE>|<GRID>|<one line, max 12 words, describing the image>
"""  # noqa: E501


@dataclass(frozen=True)
class Answer:
    label: str | None
    setting: str | None
    site: str | None
    grid: str | None
    description: str

    @property
    def complete(self) -> bool:
        return None not in (self.label, self.setting, self.site, self.grid)


def prompt(names: Sequence[str]) -> str:
    return _PROMPT.format(
        n=len(names),
        names="\n".join(names),
        settings=", ".join(SETTINGS),
        sites=", ".join(SITES),
    )


def _pick(value: str, allowed: Sequence[str]) -> str | None:
    value = value.strip().upper()
    return value if value in allowed else None


def parse(text: str, count: int) -> list[Answer] | None:
    """The answers in prompt order, or None when the model did not reply
    with `count` rows. A model that reasons first may write rows before its
    final ones, so the last `count` rows are the answer."""
    rows = []
    for line in text.splitlines():
        parts = [p.strip() for p in line.split("|")]
        if len(parts) < 5 or not parts[0]:
            continue
        rows.append(
            Answer(
                label=_pick(parts[1], LABELS),
                setting=_pick(parts[2], SETTINGS),
                site=_pick(parts[3], SITES),
                grid=_pick(parts[4], GRIDS),
                description="|".join(parts[5:]),
            )
        )
    return rows[-count:] if len(rows) >= count else None
