"""The catalog: one SQLite row per file name, in the data dir.

A row carries what the name says, the image's sha256 and size, the model's
answer (with the prompt hash and model that gave it, so a prompt change is
visible per row), the action, and the de-grid outcome. Byte-identical files
share a classification: the model sees each sha256 once.
"""

import sqlite3
import time
from collections.abc import Iterable, Sequence
from dataclasses import dataclass
from pathlib import Path

from curator.domain.decide import Item
from curator.domain.taxonomy import Answer

_SCHEMA = """
CREATE TABLE IF NOT EXISTS images (
    name TEXT PRIMARY KEY,
    sha256 TEXT NOT NULL,
    post_id TEXT, part INTEGER, title TEXT, cols INTEGER, rows INTEGER,
    width INTEGER, height INTEGER,
    label TEXT, setting TEXT, site TEXT, grid TEXT, description TEXT,
    prompt_hash TEXT, model TEXT, classified_at REAL,
    action TEXT,
    outcome TEXT, reduction REAL, mask_fraction REAL, output TEXT
);
CREATE INDEX IF NOT EXISTS images_sha ON images(sha256);
CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
"""

COLUMNS = (
    "name", "sha256", "post_id", "part", "title", "cols", "rows", "width",
    "height", "label", "setting", "site", "grid", "description", "action",
    "outcome", "reduction", "mask_fraction", "output",
)  # fmt: skip


@dataclass(frozen=True)
class Entry:
    name: str
    sha256: str
    post_id: str | None
    part: int | None
    title: str
    cells: tuple[int, int] | None
    width: int
    height: int


class Catalog:
    def __init__(self, path: Path) -> None:
        path.parent.mkdir(parents=True, exist_ok=True)
        self._db = sqlite3.connect(path)
        self._db.executescript(_SCHEMA)

    def add(self, entries: Iterable[Entry]) -> int:
        """Insert names not yet in the catalog; return how many were new."""
        before = self.count()
        self._db.executemany(
            "INSERT OR IGNORE INTO images (name, sha256, post_id, part, title,"
            " cols, rows, width, height) VALUES (?,?,?,?,?,?,?,?,?)",
            [
                (
                    e.name,
                    e.sha256,
                    e.post_id,
                    e.part,
                    e.title,
                    e.cells[0] if e.cells else None,
                    e.cells[1] if e.cells else None,
                    e.width,
                    e.height,
                )  # fmt: skip
                for e in entries
            ],
        )
        self._db.commit()
        return self.count() - before

    def source(self) -> str | None:
        """The originals folder this catalog was built from, resolved."""
        row = self._db.execute("SELECT value FROM meta WHERE key='source'").fetchone()
        return str(row[0]) if row else None

    def bind_source(self, folder: str) -> None:
        self._db.execute(
            "INSERT INTO meta (key, value) VALUES ('source', ?)"
            " ON CONFLICT(key) DO UPDATE SET value=excluded.value",
            (folder,),
        )
        self._db.commit()

    def names(self) -> set[str]:
        return {r[0] for r in self._db.execute("SELECT name FROM images")}

    def count(self) -> int:
        return int(self._db.execute("SELECT count(*) FROM images").fetchone()[0])

    def unclassified(self, limit: int | None = None) -> list[str]:
        """One name per sha256 that has no answer yet, in name order."""
        sql = (
            "SELECT min(name) FROM images GROUP BY sha256"
            " HAVING max(label IS NOT NULL) = 0 ORDER BY min(name)"
        )
        rows = self._db.execute(sql + (f" LIMIT {int(limit)}" if limit else ""))
        return [r[0] for r in rows]

    def classify(self, name: str, answer: Answer, prompt_hash: str, model: str) -> None:
        """Record the answer for every name sharing this one's sha256."""
        self._db.execute(
            "UPDATE images SET label=?, setting=?, site=?, grid=?, description=?,"
            " prompt_hash=?, model=?, classified_at=?"
            " WHERE sha256 = (SELECT sha256 FROM images WHERE name=?)",
            (
                answer.label,
                answer.setting,
                answer.site,
                answer.grid,
                answer.description,
                prompt_hash,
                model,
                time.time(),
                name,
            ),  # fmt: skip
        )
        self._db.commit()

    def items(self) -> list[Item]:
        rows = self._db.execute("SELECT name, sha256, post_id, label, grid FROM images")
        return [Item(*r) for r in rows]

    def set_actions(self, actions: dict[str, str]) -> None:
        # A row whose action changes loses its old outcome: publish must not
        # act on a de-grid result for a map that is now a variant.
        self._db.executemany(
            "UPDATE images SET"
            " outcome = CASE WHEN action IS ? THEN outcome END,"
            " output = CASE WHEN action IS ? THEN output END,"
            " reduction = CASE WHEN action IS ? THEN reduction END,"
            " mask_fraction = CASE WHEN action IS ? THEN mask_fraction END,"
            " action = ? WHERE name = ?",
            [(a, a, a, a, a, n) for n, a in actions.items()],
        )
        self._db.commit()

    def pending(
        self, actions: Sequence[str], limit: int | None = None
    ) -> list[dict[str, object]]:
        marks = ",".join("?" for _ in actions)
        sql = (
            f"SELECT * FROM images WHERE action IN ({marks}) AND outcome IS NULL"
            " ORDER BY name" + (f" LIMIT {int(limit)}" if limit else "")
        )
        cur = self._db.execute(sql, tuple(actions))
        cols = [d[0] for d in cur.description]
        return [dict(zip(cols, r, strict=True)) for r in cur]

    def records(self) -> list[dict[str, object]]:
        cur = self._db.execute("SELECT * FROM images ORDER BY name")
        cols = [d[0] for d in cur.description]
        return [dict(zip(cols, r, strict=True)) for r in cur]

    def set_outcome(
        self,
        name: str,
        outcome: str,
        output: str | None,
        reduction: float | None = None,
        mask_fraction: float | None = None,
    ) -> None:
        self._db.execute(
            "UPDATE images SET outcome=?, output=?, reduction=?, mask_fraction=?"
            " WHERE name=?",
            (outcome, output, reduction, mask_fraction, name),
        )
        self._db.commit()

    def rows(self) -> list[tuple[object, ...]]:
        cols = ", ".join(COLUMNS)
        return list(self._db.execute(f"SELECT {cols} FROM images ORDER BY name"))

    def tally(self, column: str) -> list[tuple[object, int]]:
        if column not in COLUMNS:
            raise ValueError(f"unknown column {column!r}")
        sql = f"SELECT {column}, count(*) FROM images GROUP BY 1 ORDER BY 2 DESC"
        return [(r[0], int(r[1])) for r in self._db.execute(sql)]
