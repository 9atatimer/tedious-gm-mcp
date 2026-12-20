"""What a file name says: the Reddit post id, the part, the title, the grid.

The Reddit intake names a file `<title>-<post id>[-<part>].<ext>`, and a title
often carries the map's size in grid cells, such as `52x29`. The cell count
is the de-gridder's prior for the grid period.
"""

import re
from dataclasses import dataclass

# A Reddit id is base36 and, in practice, always holds a digit; requiring
# one keeps a lowercase title word from being read as the id.
_NAME = re.compile(
    r"^(?P<title>.+)-(?P<post>(?=[a-z]*\d)[0-9a-z]{5,8})"
    r"(?:-(?P<part>\d{2}))?\.(?P<ext>[A-Za-z]+)$"
)
_CELLS = re.compile(r"(?<!\d)(\d{1,3})\s*[xX]\s*(\d{1,3})(?!\d)")


@dataclass(frozen=True)
class Name:
    title: str
    post_id: str | None
    part: int | None
    cells: tuple[int, int] | None


def parse(name: str) -> Name:
    m = _NAME.match(name)
    title = m.group("title") if m else name.rsplit(".", 1)[0]
    return Name(
        title=title,
        post_id=m.group("post") if m else None,
        part=int(m.group("part")) if m and m.group("part") else None,
        cells=_cells(title),
    )


def _cells(title: str) -> tuple[int, int] | None:
    for m in _CELLS.finditer(title):
        cols, rows = int(m.group(1)), int(m.group(2))
        if 4 <= cols <= 200 and 4 <= rows <= 200:
            return cols, rows
    return None
