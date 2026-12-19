# battlemap-curator

`packages/battlemap-curator/bin/battlemap-curator` classifies the Reddit
battlemaps that the owner's intake collects in a Dropbox folder, and
removes the grid from square-gridded maps. It uses only local models:
MTPLX (Qwen4-35B-A3B) to classify, and LaMa or OpenCV to fill. It does not
use Claude or any paid inference. It is a Python (uv) package beside the
npm workspaces; `gate.yml`'s `battlemap-curator` job runs its tests, lint
and types.

- Source (read only): the intake's folder, given as `--source <dir>` or
  `BATTLEMAP_SOURCE`. Every step except `eval`, `decide` and `report`
  needs it.
- Output: the sibling folder `curated/`: `<LABEL>/<SITE>/<name>` for
  each kept map, `_review/<name>` for each map that needs a person, and
  `catalog.tsv` for every image.
- Data dir: `~/.local/share/battlemap-curator/` (`$XDG_DATA_HOME`):
  `catalog.db`, `small/` (768 px copies), `clean/` (de-gridded maps),
  `models/big-lama.pt`, `sheet/`, `logs/`, `originals.sha256`.

## Run

Run the steps in this order. Each step resumes where it stopped. Give the
originals folder before the step: `battlemap-curator --source <dir>
inventory`, or set `BATTLEMAP_SOURCE`. The catalog records the folder it
was built from and refuses another; when the intake folder moves (Dropbox
can move between `~/Dropbox` and `~/Library/CloudStorage`), pass
`--rebind-source` once.

Checks, from `packages/battlemap-curator`: `uv run pytest`,
`uv run ruff check src tests`, `uv run mypy` (CI runs the same).

- `shasum -a 256` every original into `originals.sha256` (the inventory
  reads it; it is also the check that the originals did not change).
- `battlemap-curator inventory` -- add new files to the catalog.
- `battlemap-curator eval <set>` -- check the prompt on the 25-image
  reference set before a full run, and after each prompt change. `<set>`
  holds `images/` and `reference_labels.psv`, one `name|label|setting`
  line per image; it is Reddit content, so it is kept outside this public
  repo. `eval` prints the counts and enforces nothing: the bar is label
  agreement of 46/50 or better at the default two runs.
- `battlemap-curator classify` -- MTPLX, batches of 5. About 2.2 s per
  image with free memory, 5 s under memory pressure.
- `battlemap-curator decide` -- assign each file an action: `copy`
  (gridless battlemap), `degrid`, `variant` (a gridded part of a post
  that has a gridless part), `catalog` (not a battlemap), `duplicate`
  (byte-identical to a file that wins; a classified file always wins),
  `review` (a battlemap with a hex grid or no grid value), `unclassified`
  (no label yet; `classify` asks again). A file whose action changes
  loses its old de-grid outcome.
- `battlemap-curator degrid [--limit N] [--inpaint lama|telea]` -- about
  6 s per map with LaMa on MPS.
- `battlemap-curator sheet` -- a local before/after page; `open` it.
- `battlemap-curator publish` -- copy into `curated/`. It never
  overwrites a map, so a map that is re-classified later keeps its old
  copy under the old `<LABEL>/<SITE>/` (remove it by hand).
  `catalog.tsv` is rewritten on every run. It refuses a `--dest` that is
  the source folder, inside it, or around it.
- `battlemap-curator report` -- counts per label, site, grid, action and
  outcome.

To run `degrid` again after a change, clear the outcomes first:
`sqlite3 ~/.local/share/battlemap-curator/catalog.db "update images set outcome=NULL, output=NULL, reduction=NULL, mask_fraction=NULL where action='degrid'"`.

## How the de-gridder decides

- It finds the grid from the column and row medians of a thin-line
  response. The cell count in the file name (`30x20`) narrows the period
  search. When one axis is found, it seeds the other (cells are square).
- It snaps each line to its own peak. A period that is wrong by a
  fraction of a pixel drifts several pixels across a large map.
- It masks the full band of each line and fills it with LaMa.
- A result passes when the line response at the line positions falls by
  60% or more, no pixel outside the mask changed, and the mask is at most
  20% of the image. Map art is drawn to the grid (curbs, tile edges), so
  a perfect fill does not remove all of the signal. A map that fails goes
  to `_review/` unchanged. The reduction is a mean over the lines, so
  strong lines can carry a few faint ones past the bar.
- The verdict also sends to `_review/`, unchanged: a map where only one
  axis of the grid is found (`review:one axis only`), and a file that a
  re-encode would change beyond the mask (`review:rotated` for an EXIF
  rotation, `review:16-bit`, `review:color profile` for a profile other
  than sRGB).
- A clean map is re-encoded: JPEG at quality 95, PNG lossless. Pixels
  outside the mask are untouched in memory; a JPEG's encoder still
  changes them slightly on disk.
- The LaMa weights are pinned by sha256 (`LAMA_SHA256` in
  `packages/battlemap-curator/src/curator/adapters/inpaint.py`); a mismatched file is
  refused, not loaded.

## Gotchas

- Stop ComfyUI before a classify run. With ComfyUI (11 GB) loaded,
  MTPLX's memory guard answered HTTP 507 about 100 times and classify ran
  at 5 s per image instead of 2.2 s. The client waits and retries a 507.
- MTPLX serves on `:8020`, because ComfyUI uses `:8000`.
- Most grids in this set are faint translucent overlays, light on dark
  ground. A median of raw pixel values does not see them.
- Telea smears textured floors and scores worse than LaMa on wide
  masks. Use it only for a quick dry run.
- Watermarks, logos and marketing text are not changed. The owner handles
  them case by case.
