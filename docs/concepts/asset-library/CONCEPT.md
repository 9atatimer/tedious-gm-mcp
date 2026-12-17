# Asset library

> **Phase:** 1 -- CONCEPT. Unfunded, non-binding, not a design record.
> **Date:** 2026-12-16 **Author:** Todd (captured with AI assistance)

## The idea

A GM's assets sit on disk by the tens of thousands: battlemaps, tokens,
portraits, scene art, music, ambience, sound effects. They are named by
whoever sold them and organized by whoever unzipped them. Finding the
right one means remembering which pack it came in. In the middle of a
session there is no time for that.

Tag the library by what is in each asset, and let anyone who needs an
asset find it by what they want: a snowy cave at night, animated, no
grid; a dwarf in heavy armor; rain on a tavern roof. The owner already
built this for battlemaps (`SKETCH.battlemap-tag-browser.md`): a catalog
of every file, edited by hand, and a page made from it that shows the
library as cards and filters them by tags. The owner thinks the same
problem holds for every kind of asset, and that it is a common one.

It is a quality-of-life offering of the AI GM, and it serves two users.
The AI GM uses it for its own purposes: when it sets a scene, dresses an
NPC or cues a sound, it asks the library for what fits. The human uses it
to see quickly what is available, and to pick one in a moment.

Language models help keep the library. They help categorize an asset --
reading its name and its folder, or looking at it -- and they help
pre-process it and store it where it can be found again. Assets that do
not exist yet come from pipelines: a map generated on demand, scene art,
a battlemap split into a background and its props. Those go into the same
library, tagged when they are made, so the next search finds them beside
the bought ones.

## Story sets

| File                  | Theme                                                                              |
| --------------------- | ---------------------------------------------------------------------------------- |
| STORIES.the-gm.md     | the human looks over what is there and picks one in a moment                       |
| STORIES.the-ai-gm.md  | the AI GM finds what it needs for its own work                                     |
| STORIES.cataloging.md | models help describe the library, and the human stays in charge of the description |
| STORIES.pipelines.md  | pre-processing, generated assets, and where everything is kept                     |

## Notes

**Settled by the owner, 2026-12-16** (in the sketch and in session):

- Tags describe what is on an asset. Cataloging does not change the
  files; grid, size and resolution belong to a later step, reprocessing.
  (Since 2026-12-17 the tags sit on the files themselves; their content
  is still unchanged.)
- The catalog is the one editable record. The browsing page is made from
  it and never writes back. (The catalog file was reversed on 2026-12-17,
  below; the page still never writes back.)
- Tags are flat and lowercase. Groups (terrain, climate, time and so on)
  are only for display.
- A tag read from a file or folder name is trusted. A tag guessed from the
  picture is marked as guessed, so a human can review it.
- Variants of one map -- grid or no grid, animated or still, one format or
  another -- are one map with several files.
- The browsing page works offline from the library itself, with nothing
  installed and no server.
- The idea covers every kind of on-disk asset, not only battlemaps:
  maps, tokens, audio, whatever else is on disk.
- It is an offering of the AI GM, for its own use and for the human's.
- Language models assist with categorizing, pre-processing, and storing
  and retrieving assets, including assets made on demand by pipelines.

**Settled by the owner, 2026-12-17:**

- A catalog file beside the library (the sketch's `catalog.csv`) is not
  viable as the record: it can only drift from the files or be corrupted.
- There are two concerns: tags (describing assets) and search (finding
  them).
- The MVP foundation for both is macOS's own file tags. When a richer
  catalog is needed -- a SQLite database, holding far more than tags --
  it comes in as another way of keeping the tags concern, and nothing
  above it changes.

For the architecture record (not settled, the agent's reading): the
file-tags way of keeping tags has to show a guessed or rejected tag and a
map's variant group somehow, while the GM also sees the same tags in
Finder; and it holds no recipe. Only Finder tags, Finder comments and
star ratings sync through Dropbox (spike below), so anything beyond plain
tags must fit in those.

**Spike, 2026-12-17** (one question: can macOS file tags carry the
library's tags, on Dropbox?). One Dansky pack, `Dark_Forest_Clearing_Free`
(a webp, an mp4, a webm), tagged with its name-derived tags from the
sketch's catalog. The tags were left on the pack; the script was thrown
away.

- Writing tags changed no file's content or modified time.
- Spotlight found them at once: AND and NOT work
  (`forest` and not `animated` gave only the still), and Finder's
  `tag:clearing` works. Matching is case-sensitive unless asked otherwise.
  A query took about 60 ms.
- Spotlight refused to scope a tag query to the Dropbox folder
  (`mdfind -onlyin` returned nothing for tags there, though it works for
  names); a query over the whole machine, filtered by path, works.
- Tags survived a rename and a move (`mv`), `cp`, and `ditto` with
  `--sequesterRsrc`. They were dropped by `zip`/`unzip`, `ditto --norsrc`,
  `rsync -a` (even with `--extended-attributes`, the macOS build) and by
  rewriting the bytes into a new file.
- Dropbox documents syncing Finder tags, Finder comments and star ratings,
  to other Macs and as their equivalents on Windows and Linux
  (help.dropbox.com/sync/extended-attributes, updated 2024-12-18). It does
  not list attributes of any other name, so a hidden attribute of our own
  would not sync. Not yet seen on a second machine.
- Quick Look made thumbnails of the webp and the mp4, and hung on the
  webm. Spotlight records no size or length for webm (427 of the 1,064
  battlemap files), so webm previews and facts need pre-processing.

**Owner, 2026-12-17:** no Spotlight. Tag search is a command-line tool
of our own. Measured the same day: walking the battlemap library
(58,866 files) and reading each file's tags directly, with no Spotlight,
answers an AND/NOT query in under 2 seconds; finding which files carry
tags at all takes 1.7 seconds with `find -xattrname`. Finder appends a
colour to a coloured tag's name, which a reader strips.

**Owner, 2026-12-17:** the file-tags tool is `tag`. It is installed
from Homebrew for now; the owner forked it to `9atatimer/tag` so its gaps
can be fixed here. When a change to it is needed, make it in the fork and
build from the fork instead of working around it. Its gaps are issues
on this repo: #129 (no exclusion in `--match`) and #130 (a recursive match
is about 3.5 times slower than reading the tags directly).

**Still open:**

- How a pick in the browsing page reaches the AI GM or the table.
- Whether a model may look at bought art off the GM's machine.
- How far pre-processing goes: grid detection, size in squares,
  previews, removing duplicates.
- Whether file tags survive the Dropbox sync between machines (the MVP
  depends on it).

**Leans on:**

- The owner's battlemap catalog and page, built 2026-12-16 for the Dansky
  packs: 1,064 files, 219 maps, 33 packs. The page sits at the root of
  the battlemap library (`Dropbox/Game Stuff/Battlemaps`, about 247 GB).
- The other libraries in `Dropbox/Game Stuff`: tokens, sound effects,
  art, Roll20 assets, many of them still zipped.
- The asset library mirrored from Forge and symlinked into the Foundry
  data directory (`docs/DEV-ENVIRONMENT.md`), and the `foundry-artwork`
  skill's finding that art libraries are named, not tagged.
- Map generation (`generate-map`), the scene-art lab (`lab/scene-art/`)
  and the battlemap split (`docs/concepts/battlemap-split/`), which make
  assets that would enter the library.

**Prior art, read 2026-12-17 at the owner's request** (`PRIOR_ART.*.md`):
tag tools that leave files alone and keep their own catalog (TagStudio,
TMSU, Hydrus), tags on the file itself (macOS Finder tags, Windows file
streams, names and sidecars in TagSpaces, XMP sidecars), tags as folders
(git-annex views), local AI labelling and search by description (Immich,
PhotoPrism), and asset browsers inside Foundry. None of them marks a tag
as a model's guess, groups variants of one map, or answers an AI's
described need.
