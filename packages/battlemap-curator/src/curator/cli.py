"""battlemap-curator: inventory, classify, decide, de-grid, publish.

Composition root. The originals folder is only ever read. Work files and
the catalog live in the data dir; `publish` copies results into a sibling
`curated/` folder. Runbook: docs/ops/battlemap-curator.md.
"""

import argparse
import hashlib
import html
import os
import shutil
import sys
import time
from collections.abc import Sequence
from pathlib import Path

import numpy as np

from curator.adapters import imaging
from curator.adapters.catalog import COLUMNS, Catalog, Entry
from curator.adapters.inpaint import Inpainter, Lama, Telea, fetch_lama
from curator.adapters.server import Server
from curator.domain import grid, names, taxonomy
from curator.domain.decide import actions

# The originals folder: --source, or BATTLEMAP_SOURCE. No default, because
# where the Reddit intake drops its images is the operator's own setup.
SOURCE_ENV = "BATTLEMAP_SOURCE"
IMAGE_EXTS = {".jpg", ".jpeg", ".png", ".webp"}


def data_dir() -> Path:
    """$XDG_DATA_HOME/battlemap-curator; a relative XDG_DATA_HOME is ignored,
    as the XDG spec says, so the data never lands under the cwd (a repo)."""
    xdg = os.environ.get("XDG_DATA_HOME")
    base = (
        Path(xdg)
        if xdg and Path(xdg).is_absolute()
        else Path.home() / ".local" / "share"
    )
    return base / "battlemap-curator"


def _sha256(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for block in iter(lambda: f.read(1 << 20), b""):
            h.update(block)
    return h.hexdigest()


def _known_shas(data: Path) -> dict[str, str]:
    """name -> sha256 from the hydrate step's `originals.sha256`, if any."""
    known: dict[str, str] = {}
    listing = data / "originals.sha256"
    if listing.exists():
        for line in listing.read_text().splitlines():
            sha, _, file = line.partition("  ")
            known[Path(file).name] = sha
    return known


def inventory(cat: Catalog, source: Path, data: Path) -> None:
    known = _known_shas(data)
    have = cat.names()
    entries, failed = [], 0
    for path in sorted(source.iterdir()):
        if path.suffix.lower() not in IMAGE_EXTS or path.name in have:
            continue
        try:
            width, height = imaging.size(path)
        except OSError as exc:
            failed += 1
            print(f"skip {path.name}: {exc}", file=sys.stderr)
            continue
        parsed = names.parse(path.name)
        entries.append(
            Entry(
                path.name,
                known.get(path.name) or _sha256(path),
                parsed.post_id,
                parsed.part,
                parsed.title,
                parsed.cells,
                width,
                height,
            )
        )
    added = cat.add(entries)
    print(f"inventory: added={added} unreadable={failed} total={cat.count()}")


def _prompt_hash() -> str:
    return hashlib.sha256(taxonomy.prompt(["x"]).encode()).hexdigest()[:12]


def _ask(
    server: Server, paths: Sequence[Path], cache: Path
) -> list[taxonomy.Answer] | None:
    text = taxonomy.prompt([p.name for p in paths])
    content: list[dict[str, object]] = [{"type": "text", "text": text}]
    for p in paths:
        url = imaging.data_url(imaging.small_copy(p, cache))
        content.append({"type": "image_url", "image_url": {"url": url}})
    return taxonomy.parse(server.ask(content), len(paths))


def classify(
    cat: Catalog, source: Path, data: Path, limit: int | None, batch: int
) -> None:
    server = Server(data / "logs" / "mtplx.log")
    todo = cat.unclassified(limit)
    cache, phash = data / "small", _prompt_hash()
    done = incomplete = errors = 0
    started = time.monotonic()
    try:
        server.start()  # inside the try: a failed start still stops mtplx
        for i in range(0, len(todo), batch):
            group = todo[i : i + batch]
            try:
                answers = _ask(server, [source / n for n in group], cache)
                if answers is None and len(group) > 1:
                    answers = []
                    for n in group:  # one retry, one image at a time
                        single = _ask(server, [source / n], cache)
                        answers.append(
                            single[0]
                            if single
                            else taxonomy.Answer(None, None, None, None, "")
                        )
            except Exception as exc:  # noqa: BLE001 -- record and go on
                errors += len(group)
                print(f"error on {group[0]}..: {exc}", file=sys.stderr)
                continue
            if answers is None:  # a one-image batch the model did not answer
                incomplete += len(group)
                print(f"no answer for {group[0]}", file=sys.stderr)
                continue
            for n, a in zip(group, answers, strict=True):
                cat.classify(n, a, phash, server.model)
                done += 1
                incomplete += not a.complete
            if (i // batch) % 20 == 0:
                rate = (time.monotonic() - started) / max(done, 1)
                print(
                    f"classified {done}/{len(todo)} at {rate:.2f} s/image", flush=True
                )
    finally:
        server.stop()
    secs = time.monotonic() - started
    print(
        f"classify: done={done} incomplete={incomplete} errors={errors} "
        f"s_per_image={secs / max(done, 1):.2f}"
    )


def _reference(root: Path) -> dict[str, tuple[str, str]]:
    ref = {}
    for line in (root / "reference_labels.psv").read_text().splitlines():
        parts = line.split("|")
        if len(parts) >= 3:
            ref[parts[0].strip()] = (parts[1].strip(), parts[2].strip())
    return ref


def evaluate(root: Path, data: Path, runs: int) -> None:
    """The prompt on the battlemap reference set (`images/` plus
    `reference_labels.psv`, name|label|setting lines): format and agreement."""
    ref = _reference(root)
    images = sorted(p for p in (root / "images").iterdir() if p.name in ref)
    server = Server(data / "logs" / "mtplx.log")
    ok = total = labels = settings = compared = 0
    try:
        server.start()
        for _ in range(runs):
            for i in range(0, len(images), 5):
                group = images[i : i + 5]
                total += 1
                answers = _ask(server, group, data / "eval-small")
                if answers is None:
                    continue
                ok += all(a.complete for a in answers)
                for p, a in zip(group, answers, strict=True):
                    want_label, want_setting = ref[p.name]
                    compared += 1
                    labels += a.label == want_label
                    settings += a.setting == want_setting
                    if a.label != want_label:
                        print(f"miss {p.name}: {a.label} (want {want_label})")
    finally:
        server.stop()
    print(
        f"eval: format={ok}/{total} label={labels}/{compared} "
        f"setting={settings}/{compared}"
    )


def decide(cat: Catalog) -> None:
    cat.set_actions(actions(cat.items()))
    print("decide: " + " ".join(f"{a}={n}" for a, n in cat.tally("action")))


def _priors(row: dict[str, object]) -> tuple[float | None, float | None]:
    w, h = int(str(row["width"])), int(str(row["height"]))
    cols, rows = row["cols"], row["rows"]
    if not isinstance(cols, int) or not isinstance(rows, int):
        return None, None
    px, py = w / cols, h / rows
    if abs(px - py) / px > 0.1:  # the title gave rows x cols
        px, py = w / rows, h / cols
    if abs(px - py) / px > 0.1:
        return None, None
    return px, py


def degrid_one(
    path: Path, row: dict[str, object], filler: Inpainter, out: Path
) -> tuple[str, float | None, float | None]:
    try:
        img = imaging.load(path)
    except imaging.Unsupported as why:
        return f"review:{why}", None, None
    g = imaging.gray(img)
    px, py = _priors(row)
    cols = grid.find_lattice(grid.profile(g, 1), px)
    rows = grid.find_lattice(grid.profile(g, 0), py)
    # Cells are square: an axis found without the other seeds the other.
    if cols and not rows:
        rows = grid.find_lattice(grid.profile(g, 0), cols.period)
    elif rows and not cols:
        cols = grid.find_lattice(grid.profile(g, 1), rows.period)
    if cols is None and rows is None:
        return "review:no grid found", None, None
    if cols is None or rows is None:  # a square grid has both; never half-clean
        return "review:one axis only", None, None
    col_lines = grid.snap(grid.profile(g, 1), cols) if cols else None
    row_lines = grid.snap(grid.profile(g, 0), rows) if rows else None
    mask = grid.line_mask(g.shape, col_lines, row_lines)
    filled = filler.fill(np.ascontiguousarray(img[..., :3]), mask)
    result = img.copy()
    result[..., :3] = np.where(mask[..., None], filled, img[..., :3])
    verdict = grid.judge(g, imaging.gray(result), mask, col_lines, row_lines)
    if not verdict.passed:
        return f"review:{verdict.reason}", verdict.reduction, verdict.mask_fraction
    imaging.save(result, out)
    return "clean", verdict.reduction, verdict.mask_fraction


def degrid(
    cat: Catalog, source: Path, data: Path, limit: int | None, method: str
) -> None:
    filler: Inpainter = (
        Telea() if method == "telea" else Lama(fetch_lama(data / "models"))
    )
    todo = cat.pending(["degrid"], limit)
    started, counts = time.monotonic(), {"clean": 0, "review": 0, "error": 0}
    for i, row in enumerate(todo, 1):
        name = str(row["name"])
        out = data / "clean" / name
        try:
            outcome, red, frac = degrid_one(source / name, row, filler, out)
        except Exception as exc:  # noqa: BLE001 -- record and go on
            outcome, red, frac = f"error:{exc}", None, None
        cat.set_outcome(
            name, outcome, str(out) if outcome == "clean" else None, red, frac
        )
        counts[outcome.split(":")[0]] += 1
        if i % 25 == 0:
            rate = (time.monotonic() - started) / i
            print(
                f"degridded {i}/{len(todo)} at {rate:.1f} s/image {counts}", flush=True
            )
    rate = (time.monotonic() - started) / max(len(todo), 1)
    print(f"degrid: {counts} s_per_image={rate:.1f} method={method}")


def publish(cat: Catalog, source: Path, dest: Path) -> None:
    """Copy each kept map into <dest>/<LABEL>/<SITE>/ and each map that needs
    a person into <dest>/_review/. A map already there is never overwritten,
    so a re-classified map leaves its old copy; catalog.tsv is rewritten.
    Refuses a dest that overlaps the source: the originals are read-only."""
    src_dir, dest_dir = source.resolve(), dest.resolve()
    if dest_dir.is_relative_to(src_dir) or src_dir.is_relative_to(dest_dir):
        raise SystemExit(f"publish: --dest must be outside the source ({source})")
    copied = 0
    for row in cat.records():
        name, outcome = str(row["name"]), str(row["outcome"] or "")
        place = dest / str(row["label"]) / str(row["site"] or "OTHER") / name
        if row["action"] == "copy":
            src, target = source / name, place
        elif outcome == "clean":
            src, target = Path(str(row["output"])), place
        elif row["action"] == "review" or outcome.startswith(("review", "error")):
            src, target = source / name, dest / "_review" / name
        else:
            continue
        if not target.exists():
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(src, target)
            copied += 1
    tsv = dest / "catalog.tsv"
    tsv.parent.mkdir(parents=True, exist_ok=True)
    with tsv.open("w") as f:
        f.write("\t".join(COLUMNS) + "\n")
        for r in cat.rows():
            f.write("\t".join("" if v is None else str(v) for v in r) + "\n")
    print(f"publish: copied={copied} catalog={tsv}")


def sheet(cat: Catalog, source: Path, data: Path, limit: int) -> None:
    """A local HTML contact sheet: original and result side by side."""
    rows = [r for r in cat.records() if r["action"] == "degrid" and r["outcome"]][
        :limit
    ]
    out = data / "sheet"
    out.mkdir(parents=True, exist_ok=True)
    cells = []
    for r in rows:
        name = str(r["name"])
        before = out / f"{name}.before.jpg"
        before.write_bytes(imaging.jpeg_bytes(source / name, 1024))
        after_html = "<i>not cleaned</i>"
        if r["output"]:
            after = out / f"{name}.after.jpg"
            after.write_bytes(imaging.jpeg_bytes(Path(str(r["output"])), 1024))
            after_html = f'<img src="{html.escape(after.name)}">'
        cells.append(
            f"<tr><td>{html.escape(name)}<br>{html.escape(str(r['outcome']))}"
            f" reduction={r['reduction']} mask={r['mask_fraction']}</td>"
            f'<td><img src="{html.escape(before.name)}"></td><td>{after_html}</td></tr>'
        )
    page = out / "index.html"
    page.write_text(
        "<!doctype html><meta charset=utf-8><title>De-grid sheet</title>"
        "<style>img{max-width:48vw}td{vertical-align:top;font:12px sans-serif}</style>"
        "<table>" + "".join(cells) + "</table>"
    )
    print(f"sheet: {page}")


def report(cat: Catalog) -> None:
    for column in ("label", "setting", "site", "grid", "action", "outcome"):
        print(column + ": " + " ".join(f"{v}={n}" for v, n in cat.tally(column)))


def main(argv: Sequence[str] | None = None) -> int:
    ap = argparse.ArgumentParser(prog="battlemap-curator")
    ap.add_argument(
        "--source",
        type=Path,
        default=Path(os.environ[SOURCE_ENV]) if os.environ.get(SOURCE_ENV) else None,
        help=f"the originals folder (default: ${SOURCE_ENV})",
    )
    ap.add_argument(
        "--rebind-source",
        action="store_true",
        help="accept a source other than the one the catalog was built from",
    )
    sub = ap.add_subparsers(dest="cmd", required=True)
    sub.add_parser("inventory")
    c = sub.add_parser("classify")
    c.add_argument("--limit", type=int)
    c.add_argument("--batch", type=int, default=5)
    e = sub.add_parser("eval")
    e.add_argument("root", type=Path)
    e.add_argument("--runs", type=int, default=2)
    sub.add_parser("decide")
    d = sub.add_parser("degrid")
    d.add_argument("--limit", type=int)
    d.add_argument("--inpaint", choices=("lama", "telea"), default="lama")
    p = sub.add_parser("publish")
    p.add_argument("--dest", type=Path)
    s = sub.add_parser("sheet")
    s.add_argument("--limit", type=int, default=50)
    sub.add_parser("report")
    args = ap.parse_args(argv)

    data = data_dir()
    if args.cmd == "eval":
        evaluate(args.root, data, args.runs)
        return 0
    needs_source = args.cmd not in ("decide", "report")
    if needs_source and args.source is None:
        ap.error(f"--source or ${SOURCE_ENV} names the originals folder")
    if needs_source and not args.source.is_dir():
        ap.error(f"{args.source} is not a folder")
    cat = Catalog(data / "catalog.db")
    source: Path = args.source or Path(".")
    if needs_source:
        # The catalog keys rows by file name: read them from the folder it
        # was built from. A moved intake folder is accepted with
        # --rebind-source.
        folder, bound = str(source.resolve()), cat.source()
        if bound is None or args.rebind_source:
            cat.bind_source(folder)
        elif bound != folder:
            ap.error(
                f"the catalog was built from {bound}, not {folder}; "
                "pass --rebind-source if the folder moved"
            )
    if args.cmd == "inventory":
        inventory(cat, source, data)
    elif args.cmd == "classify":
        classify(cat, source, data, args.limit, args.batch)
    elif args.cmd == "decide":
        decide(cat)
    elif args.cmd == "degrid":
        degrid(cat, source, data, args.limit, args.inpaint)
    elif args.cmd == "publish":
        publish(cat, source, args.dest or source.parent / "curated")
    elif args.cmd == "sheet":
        sheet(cat, source, data, args.limit)
    elif args.cmd == "report":
        report(cat)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
