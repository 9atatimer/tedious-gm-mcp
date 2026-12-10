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

- **E3 -- do dd2vtt walls line up with the image?** Extract one map's
  image and draw `line_of_sight`, `objects_line_of_sight` and `portals`
  over it at `pixels_per_grid`. Pass: walls sit on the drawn walls to
  within a few pixels, on three maps by different creators.
- **E4 -- what do `objects_line_of_sight` outline?** On the same maps,
  judge by eye which outlines are staging (furniture, crates, statues),
  which are features (pillars, trees, rock), and what staging has no
  outline at all. This decides whether it is a staging label, a partial
  one, or a feature label.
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
- **E8 -- a first trained staging segmenter.** Only after E3 to E6 say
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
- **E0, 2026-12-10 -- count the material.** About 410 distinct dd2vtt
  maps; see The material.
