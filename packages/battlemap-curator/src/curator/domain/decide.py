"""What happens to each image, from its classification and its siblings.

Pure. Only a battlemap is kept. A gridless battlemap is copied unchanged; a
square-gridded one is de-gridded, unless the same post also has a gridless
battlemap, which already is the clean version. A hex grid, or a battlemap
answer with no grid value, goes to review. Of byte-identical files, a
classified one wins (the first by name among them) and the rest are
duplicates.
"""

from collections import defaultdict
from collections.abc import Iterable
from dataclasses import dataclass


@dataclass(frozen=True)
class Item:
    name: str
    sha256: str
    post_id: str | None
    label: str | None
    grid: str | None


def actions(items: Iterable[Item]) -> dict[str, str]:
    # A classified copy wins its sha256 group: a twin found by a later
    # inventory has no answer of its own and would drop the image.
    items = sorted(items, key=lambda i: (i.label is None, i.name))
    seen: set[str] = set()
    unique = []
    result: dict[str, str] = {}
    for item in items:
        if item.sha256 in seen:
            result[item.name] = "duplicate"
        else:
            seen.add(item.sha256)
            unique.append(item)
    gridless_posts: dict[str, bool] = defaultdict(bool)
    for item in unique:
        if item.post_id and item.label == "BATTLEMAP" and item.grid == "NONE":
            gridless_posts[item.post_id] = True
    for item in unique:
        result[item.name] = _action(item, gridless_posts)
    return result


def _action(item: Item, gridless_posts: dict[str, bool]) -> str:
    if item.label is None:
        return "unclassified"
    if item.label != "BATTLEMAP":
        return "catalog"
    if item.grid == "NONE":
        return "copy"
    if item.grid == "SQUARE":
        has_clean = item.post_id is not None and gridless_posts[item.post_id]
        return "variant" if has_clean else "degrid"
    return "review"
