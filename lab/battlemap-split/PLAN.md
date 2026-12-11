# Battlemap split -- lab plan

A working log for the experiments behind `docs/concepts/battlemap-split/`.
It lives on `feat/battlemap-split` only, and is verbose on purpose: what
we tried, what it showed, what comes next. It is not a design record;
what survives the experiments is written into the concept or a design
record when the branch lands, and this file is dropped or squashed then.

## Aim

Two corpora from the one library, in this order:

- **The evaluation corpus first.** Small (20 to 40 maps), every label
  checked by eye, never trained on. Variant sets where the empty variant
  is the right answer, and dd2vtt maps whose labels were verified. Whole
  creators are held out, so a score says whether a model works on an
  artist it never saw. Every candidate is scored on it, starting with the
  zero-shot pipeline of E1 and E2 as the baseline.
- **The training corpus second.** Large: every dd2vtt map not held out,
  labelled programmatically from its walls, portals and object outlines,
  without hand checking.

E3 to E5 decide what the dd2vtt labels are worth; both corpora depend on
that answer.

## The target (owner, 2026-12-10)

source map -> split -> {background, props}, and background with props on
top looks exactly like the source map. Fuzzy prop edges are still a win:
most of the time nothing moves and nobody can tell; when something must
move, it can.

How the split guarantees it, whatever the model's quality:

- The props layer is the source's own pixels, cut out by the prop mask.
- The background is the source's own pixels outside the mask; only under
  the mask does the eraser's fill appear.
- So stacking the layers reproduces the source exactly. The eraser's work
  shows only in the gap a moved prop leaves; a loose mask only means a
  little floor travels with the prop.
- In Foundry: the background is the scene image, each prop a tile.

This is the acceptance test for every experiment: recomposition equals
the source, pixel for pixel; then, with props moved, how good the gaps
look.

## The bundle: a meta-map (owner, 2026-12-10)

The split is bundled into a meta-map of our own, which the DM assistant
reads to recompose the source map with movable props. It should work with
Foundry, Roll20 and other VTTs.

Proposed, not decided: make it Universal VTT (the format `.dd2vtt` files
already are: image, `line_of_sight`, `portals`, `lights`, `resolution`)
plus a props layer. The image is the background; walls, doors and lights
are carried over from the source when it has them; a new list holds each
prop's image, position, size and rotation. A VTT that ignores the props
list still gets a usable empty map; ours recomposes the full one.

Who reads Universal VTT (searched 2026-12-10; `.uvtt`, `.dd2vtt` and
`.df2vtt` are one format under three names):

- Roll20 natively, from the Page Menu: walls, doors, windows and lights
  become editable Dynamic Lighting objects (Dynamic Lighting needs a
  subscription).
  https://help.roll20.net/hc/en-us/articles/41643201127831-Universal-Virtual-Tabletop-UVTT-Support
- Foundry through the Universal Battlemap Importer module, verified for
  Foundry 14. https://foundryvtt.com/packages/dd-import/
- Fantasy Grounds through third-party converters, e.g. uvtt2fgu.
  https://github.com/Imagix/uvtt2fgu
- Written by Dungeondraft, Dungeon Alchemist, Dungeon Fog, Arkenforge and
  MapForge; Czepeku sells maps in it.
- Owlbear Rodeo: nothing found either way.

To find out: whether Roll20's and Foundry's importers ignore an extra
top-level props key or reject the file; how big a bundle gets with base64
images.

## Approach (owner, 2026-12-10)

- **One eraser.** A pretrained image model with a LoRA tuned to erase
  staging: a dressed map in, the same map without its staging out,
  shadows included.
- **Staging from the difference.** The staging pieces are recovered from
  the difference between input and output, cleaned up; coarse cutouts
  are enough.
- **Training data with known answers.** Maps that are unstaged, or staged
  precisely enough that we know which pixels are staging: human-made
  empty rooms with real prop images pasted on (with shadows), and the
  sellers' own empty/dressed variants.
- **Three piles.** Training (large); validation (small, same artists,
  checked while training); test (small, never trained on: artists the
  model never saw, plus real empty/dressed variant sets).
- The two-stage route (find a mask, then LaMa) is the fallback; the same
  data trains it.

## Ground rules

- **The bar is human-made maps.** The owner's library of bought maps is
  the only training and test material. ComfyUI maps are never training or
  test data (owner, 2026-12-09).
- **Bought maps never enter the repo,** a commit, a PR, an issue or any
  upload. They stay in the owner's Dropbox, read from disk at
  `~/Library/CloudStorage/Dropbox/Game Stuff/Battlemaps`.
- **Everything derived stays out of the checkout:** extracted images,
  labels, datasets, model weights, the Python env and model caches go to
  `${XDG_DATA_HOME:-~/.local/share}/battlemap-split/`. Code that writes
  data fails if its data dir resolves inside the repo.
- **Nothing global.** The Python env is a `uv` project here; Hugging Face
  and torch caches are pointed into the data dir.
- **Every experiment states its one question first,** then its result,
  here, before the next one starts.

## Vocabulary (from the concept)

- **Surface:** terrain and floors.
- **Features:** walls, rivers, ditches, trees -- kept.
- **Staging:** what was set down -- props, bodies, furniture -- removed.
- Doors: take-it-or-leave-it.

## The material

Counted 2026-12-10, by file size, without unpacking anything:

- 260 `.dd2vtt` files loose in the library (10.5 GB), every one also
  inside a zip.
- 422 `.dd2vtt` entries inside 41 local zips (one zip is online-only and
  was not read); 150 of them are not loose.
- About **410 distinct Dungeondraft maps** in all.
- About 4,800 images besides (webp, jpeg, jpg, png), and 40 GIMP `.xcf`
  files (Caves of Chaos), not yet looked at.
- Variant sets: the same map sold empty and dressed
  (`057 SpiderCaveAndVariants`: Empty, Temple, Webbed), day and night,
  tree variants, roof and canopy overlays.

A `.dd2vtt` (format 0.3) is JSON: `resolution` (`map_size` in grid
squares, `pixels_per_grid`, `map_origin`), `line_of_sight` (wall
polylines, in grid units), `objects_line_of_sight` (polygons of objects
that block sight), `portals` (doors and windows: position, bounds,
rotation, closed), `lights`, `environment`, and `image` (the rendered map,
base64). Icy Prison's base level: 221 walls, 154 object outlines, 67
portals, 326 lights, 100x100 squares at 100 px.

`objects_line_of_sight` matters: those are outlines of placed objects --
likely staging, with exact shapes -- for free.

## TODO

- **E9 -- five test maps with a perfect answer key (five done, one art
  style).** Nalavara plus four dressings of its floor plan (`restage.py`);
  keys built (`e9_truth.py`, `texture_sizes.py`). Still wanted for art
  variety: the four big artist maps, once their community packs are
  installed (owner approved downloads, 2026-12-11).
  The pipeline works; the material is the gap. Next, owner's choice:
  stage our own maps (a script places built-in and Forgotten Adventures
  props on empty floor plans; exact answer key, little art variety), or
  fetch the free community packs the four big artist maps need
  (Cassestereo Overhaul covers 32% of their props, Birdies Expansion 10%,
  Skront's Wooden Stuff and Caves and Cliffs about 10% more). Open bug:
  the mod's prop-box dump reads the level before Dungeondraft switches to
  the saved one (Hill of Sorcery levels all dumped 15 boxes).
- **E10 -- the bake-off (harness built, references scored).** Reference
  in-fill error on the five Nalavara maps, true mask given: do nothing
  33.8-36.8, OpenCV Telea 16.7-18.6, Navier-Stokes 16.7-18.5. The true
  mask itself touches 4.6-6.9% of wall pixels, so wall_hit is judged
  against the truth's own figure. LaMa with the true mask: 8.8-9.8,
  half Telea's error, and by eye floors and walls continue cleanly. The
  erasing half works off the shelf on this art; the open problem is
  isolation (finding the staging). Next: the isolation candidates, each
  scored with LaMa as the fill.
- **E10 plan, as first written --** Every candidate run on the five maps and
  scored apart: isolation (staging found, wrongly taken, any feature
  touched = out), in-fill given the true mask (error against the empty
  twin), recomposition (must be exact), run time on the M1 Max, licence,
  whether it can take a LoRA later. Candidates: text-prompted detection +
  SAM (baseline); SAM automatic masks filtered by the walls; a vision LLM
  pointing at props + SAM; frozen DINOv2 + small head; classic texture and
  shadow analysis; instruction-based image editors, props from the
  difference; object-removal models (OmniEraser, RORem, licences first).
  In-fill: LaMa, a diffusion inpainter, PatchMatch. One or two artist
  variant pairs (SpiderCave) as a by-eye sanity check.
- **E4b -- is there a prop source?** First step of the approved approach:
  find prop images with transparent backgrounds (asset packs) and
  human-made empty rooms in the library. Earlier framing, kept for
  context -- where can a staging label come from? E4 showed dd2vtt
  carries no staging. Candidates: variant pairs with the lighting change
  taken out (E6); props composited onto human-made empty maps, with
  shadows, as the sketch proposes but on human terrain; Dungeondraft asset
  packs, if the library holds any, as the prop source. Find what the
  library has before choosing.
- **E5 -- index the library.** One pass over all ~410 dd2vtt (loose and
  zipped, deduplicated by content hash): creator, size, grid, counts of
  walls, objects, portals and lights, whether a variant sibling exists.
  Output: a manifest in the data dir, a summary here.
- **E6 -- a clean label from a variant pair.** Take the lighting change
  out of a dressed/empty pair (match each variant's lighting to the other,
  or diff in a lighting-invariant space) and see whether what is left is
  only the staging.
- **E7 -- removal with a clean mask.** Re-run LaMa on a dressed variant
  with the mask from E4 or E6, and judge it against the empty variant:
  walls intact, floors plausible, no ghosting.
- **E8 -- a first trained staging segmenter.** Per `RESEARCH.md`: start
  with a frozen DINOv2 backbone and a light head, then SAM with LoRA;
  pixels no label vouches for are ignored in the loss, not counted as
  surface; copy-paste multiplies labelled props. Only after E3 to E6 say
  what labels exist. Questions to settle then: which labels, which model,
  how tiles are cut, what is held out for testing (whole creators, not
  just whole maps).

## TODONE

- **E1, 2026-12-09 -- zero-shot on ComfyUI maps.** Grounding DINO + SAM +
  LaMa on two maps from the 2026-11-29 game. Removal looked clean where
  the mask was right; detection was low-confidence and took features for
  staging. Superseded: ComfyUI maps are below the bar.
- **E2, 2026-12-09 -- zero-shot on a human-made variant set.** SpiderCave
  Temple and Webbed against Empty, at 2048 px. Detection found 7% and 19%
  of the staging and erased the glowing pools (a feature) as "egg sacs".
  The pixel difference between variants traced every wall, because each
  variant is lit differently. Removal could not be judged on that mask.
  Conclusion: zero-shot detection is not usable; a trained model is
  needed, and its labels need a better source than a raw pixel diff.
- **E3, 2026-12-10 -- dd2vtt walls line up with the image: yes,
  exactly.** `e3_overlay.py` drew `line_of_sight`, `objects_line_of_sight`
  and `portals` at `pixels_per_grid` over the embedded image of four maps
  (SpiderCave Temple, Asian Pagoda Temple 1st floor, Mad Scientist Tower
  dungeon, Gildenglade underground). Image size equals `map_size` x
  `pixels_per_grid` on all four, and walls and doors sit on the drawn
  walls and doors with no visible offset. The polyline runs along the
  wall's line, not its drawn thickness, so a wall mask is the polyline
  widened to the drawn wall. Outputs:
  `~/.local/share/battlemap-split/e3/`.
- **E4, 2026-12-10 -- `objects_line_of_sight` is not a staging label.**
  On Mad Scientist Tower its four outlines are the room's four pillars;
  the table, chairs, shelves, crates and barrels have none. Across the
  260 loose maps only 52 have any object outline (1,009 in all), beside
  10,558 walls and 6,005 portals. So dd2vtt gives a near-perfect
  **features** label (walls, doors, windows, sight-blocking pillars) and
  no staging label. That is still half the job: it marks what the
  removal must never touch.
- **E9, 2026-12-10 -- the twin-export pipeline.** How it runs, end to
  end (details and every misstep in `LOG.md`):
  - `dd/make_twins.py` writes a dressed and an empty twin of a
    `.dungeondraft_map` (pack objects removed from both, staging removed
    from the empty one, pack manifest emptied, pack floors/paths/lights
    pointed at default textures, optional level), plus a staging manifest.
  - `dd/make_queue.py` queues the twins; the driver mod (`dd/mod/`,
    enabled once from Dungeondraft's Mods panel, folder
    `~/.local/share/battlemap-split/dd-mods`) opens each, turns the grid
    off, dumps prop boxes, exports a PNG at 100 px per cell, and opens the
    next. Opening the first map is the only GUI step.
  - `e9_truth.py` makes the answer key: staging mask from the twin
    difference, wall mask from the map's wall polylines.
    Results: Nalavara's Dungeon is a faithful pair (4800x5200, 8.8% of
    pixels differ, walls exact, 1.5% of staging touches a wall). Hill of
    Sorcery is not usable: built mostly from packs we lack, it no longer
    looks like the artist's map, and its twins differ by 0.67%.
    Findings that shape the bake-off:
  - Dungeondraft re-randomises floor detail on every render, so the
    staging mask must be the difference gated by prop boxes, and in-fill
    must be scored with a texture-tolerant measure, not per-pixel error.
  - The Universal VTT export does not work from a mod (`Start(3, ...)`
    writes only an image; `ExportForVTT` returns nothing useful); walls
    come from the map JSON instead.
  - A modal dialog (missing packs) stops mods' per-frame updates.
- **E9a, 2026-12-10 -- what Dungeondraft gives us.** Dungeondraft 1.2.0
  is installed, unused (no maps, no packs active). Asset packs on disk:
  `FA_Starter_Pack_v3.0` and `CH-Forest-Demo` (Downloads), four "A Day
  At" modern packs (Dropbox). One source map in the library
  (`004 OrcCamp/.../NalavarasDungeon.dungeondraft_map`) needs 23 packs we
  lack. The `.dungeondraft_map` format is JSON: `world.levels.<n>` holds
  `layers`, `walls`, `portals`, `materials`, `paths`, `lights` and
  `objects`; each object has `position`, `rotation`, `scale`, `mirror`,
  `texture` (e.g. `res://textures/objects/supplies/sacks/sack_06.png`),
  `layer` and `shadow`. Nalavara's level 0 has 563 objects.
- **E0, 2026-12-10 -- count the material.** About 410 distinct dd2vtt
  maps; see The material.
