# Battlemaps tag browser -- concept, design, architecture

> **Origin:** the owner's own concept, design and architecture for the
> battlemap catalog and its page, written 2026-12-16 and kept here as
> given (ASCII only). It describes what was built in
> `Dropbox/Game Stuff/Battlemaps/`. A sketch, not a design record: the
> design phase re-derives what it takes from it.

## Concept

A local, offline way to see and filter the battlemap library by its content, using tags.
Step two of the workflow is download -> **catalog** -> reprocess. The catalog only describes
what is on each map. It doesn't change the files and leaves grid, size and resolution to reprocessing.

Two artifacts, one source of truth:

- **`catalog.csv`**: one row per file. This is the editable record.
- **`index.html`**: a single self-contained page generated from the CSV. It sits at the library
  root and shows the real files through relative links. It needs no server, network or install.
  You open it with a double-click or `open`.

## Data model (`catalog.csv`)

| Column          | Meaning                                                                             |
| --------------- | ----------------------------------------------------------------------------------- |
| `path`          | Path relative to the library root (`Dansky/<pack>/.../<file>`)                      |
| `map`           | Logical map name. Variants (grid/no grid, mp4/webm/static) share one value          |
| `pack`          | Top-level folder the file came from (one extracted zip)                             |
| `kind`          | `battlemap` or `scenery` (scene illustrations, not playable maps)                   |
| `format`        | File extension: webm, mp4, mov, webp, png, jpg                                      |
| `tags`          | `;`-separated content tags (every tag, inferred ones included)                      |
| `inferred_tags` | Subset of `tags` guessed from the scene rather than read from a file or folder name |
| `creator`       | Map author                                                                          |
| `campaign`      | Published adventure the pack belongs to, or blank                                   |

Current contents: 1,064 files, 219 maps and 33 packs. There are 986 battlemap files and 78 scenery files.
By format: 427 webm, 223 mp4, 221 webp, 109 mov, 55 png and 29 jpg.

### Tag vocabulary

The tags are flat and lowercase, grouped only for display:

- **Terrain:** cave, forest, city, town, village, coast, dungeon, tavern, temple, crypt, ship, ruins...
- **Setting:** indoor, outdoor, underground
- **Climate:** snow, ice, lava, volcano, tropical, hell, storm, rain...
- **Time:** day, night, evening, morning
- **Format:** animated, static
- **Other:** anything not in a group above. Groups are a display hint, not a schema constraint.

Name-derived tags are trusted. Inferred tags are shown in italics so you can review them.

## UI design

The page has two panes and a dark theme, with no dependencies.

**Sidebar (filters)**

- Free-text search over map name, folder, file name and tags. All words must match.
- View toggle: **one card per map** (variants grouped) or **one card per file**.
- Kind checkboxes (battlemap / scenery), plus Campaign and Folder dropdowns.
- Tag chips by group, each with a live count of matches _within the current results_.
- **Tri-state chips:** one click requires the tag (blue), the next excludes it (red, struck through), and a third clears it.
  Requires are ANDed, and excludes are NOT.

**Main grid**

- Responsive card grid. A size slider sets the card width from 180 to 520 px.
- Each card shows a preview, title, campaign, file count, pack, tags and a scrollable list of variant files.
  Each variant link opens the file.
- The preview picks the cheapest representative file in this order: still images first (webp > jpg > png), then
  webm > mp4 > mov. Within each, it prefers no-grid variants and avoids files over 40 MB.
- Badge on each preview: static/animated plus the format.
- Videos are muted and looping. They play on hover, or all play while visible if "Play videos" is on.

## Architecture

```
catalog.csv --(generator)--> index.html
                              +- embedded JSON blob  D = {dirs,maps,packs,camps,kinds,tags,rows}
                              +- CATS  (display grouping of tags)
                              +- vanilla JS: state -> match() -> render()
```

**Embedded data.** The CSV is normalized into lookup tables (`dirs`, `maps`, `packs`, `camps`,
`kinds`, `tags`). Each row is an array of indexes into them, plus grid flag and size in MB.
That keeps about 1,000 rows to roughly 120 KB, and the page works from `file://`, where `fetch()` of a local CSV is blocked.

**State.** There is one object: `{tags: Map(tag -> +1|-1), kinds, camp, pack, q, view}`. Every control
writes to it and calls `render()`.

**Filtering.** `match(file)` is a pure predicate that checks kind, campaign, folder, tag requires and excludes, then text.
It runs over all files on each change. At this scale, a linear scan takes milliseconds.

**Rendering.** `render()` rebuilds the tag sidebar (with result counts) and the grid as HTML strings.
In map view it groups hits by lowercased `map`, takes the union of their tags and picks a preview.

**Media loading.** Media uses `data-src` plus an `IntersectionObserver` with a 400 px margin, so only cards near the
viewport fetch anything, and videos pause when off screen. This matters because the library is about 34 GB,
and most of it is video.

**Paths.** Links are relative and percent-encoded per segment, so the page must stay at the library root
(`/Game Stuff/Battlemaps/`). Moving it breaks every preview.

**Escaping.** All catalog strings go through `esc()` before they reach the HTML.

## Maintenance

- **Edit tags:** change `catalog.csv`, then regenerate `index.html`. The page never writes back.
- **New packs:** extract next to `Dansky/` (or another creator folder), add rows, and regenerate.
- **Known gap:** the build found 34 of the 35 extracted Dansky folders, so one pack may be missing rows.

## Possible next steps

- Keep the generator script beside the CSV so regeneration is one command.
- Add a "reprocessed" column once the reprocessing step runs, to filter on done/not done.
- Optionally mirror tags to macOS Finder tags for Smart Folders.
