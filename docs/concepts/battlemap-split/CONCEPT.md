# Battlemap split

> **Phase:** 1 -- CONCEPT. Unfunded, non-binding, not a design record.
> **Date:** 2026-12-09 **Author:** Todd (captured with AI assistance)

## The idea

Split a battlemap into two layers: its **terrain** and its **staging**.
Terrain is what the room is built from -- the floor, the walls, the
doors. Staging is what was set down in it -- bodies, chests, barrels,
tables, rugs, bookcases. Out of one flat image come a clean terrain map
and a set of staging pieces, each cut out on its own so it can be placed,
moved or left off.

The maps that matter are the ones people make and sell. The quality bar
is a human-made battlemap, and a model is judged against maps of that
quality.

ComfyUI's maps are trash, and are never used to train or judge a model:
garbage in, garbage out. Generation often puts bodies and chests or doors
where the scene does not want them, and if the split happens to clean
those up too, that is a relief, not an expectation.

It helps most with pre-made interior battlemaps. A bought or
downloaded tavern comes dressed for someone else's story. Split, its
terrain can be dressed again for this one, and reused across scenes, and
its staging becomes a library of props.

The owner pictures this as a pipeline, perhaps around a model trained at
home on maps built for the purpose. The owner's sketch of how it might
work is kept beside this note in `SKETCH.two-stage-pipeline.md`.

The owner sharpened the idea on 2026-12-09: train a model to remove any
staging, leaving just the **surface** (terrain and floors) and the
**features** (walls, rivers, ditches, trees). That alone would get 80%
of the way there, or 90%, or maybe all of it. Cutting the staging out
as pieces of its own comes after.

On 2026-12-10 the owner named the result. A source map goes through the
split and comes out as two layers of artwork, a background and the
props, bundled as one meta-map. Put back together, they look exactly like
the source; but now the props can be removed, rotated and moved. Fuzzy
edges are still a win: most of the time nothing moves and no one will
ever know, and when something must move, it can.

It is a tool of the AI GM's workbench. The AI GM takes a staged map
through it and gets back a background fit for the map layer and a set of
staging tiles, and can put the source map back together on the table with
the tiles movable. The VTT the players use is no more interesting than the
model that does the split or the pipeline the art came from: Foundry and
Roll20 are just what the players interact through.

## Story sets

| File                      | Theme                                                         |
| ------------------------- | ------------------------------------------------------------- |
| STORIES.generated-maps.md | Fixing what ComfyUI put in a map, without generating it again |
| STORIES.pre-made-maps.md  | Customizing and reusing interior maps someone else made       |

## Notes

**Settled by the owner, 2026-12-09:**

- A map holds surface (terrain and floors), features (walls, rivers,
  ditches, trees) and staging. Removing the staging and keeping the
  surface and features is most of the value; cutting staging out as
  pieces is second. Walls are never taken for staging.
- Coarse cutouts of the staging are good enough; a pixel-perfect edge is
  not the aim.
- The shadow a piece of staging casts goes with it: the terrain that comes
  back has no shadow where the piece stood.
- The quality bar is human-made, bought maps. ComfyUI maps are never
  training or test data; it working on them would be a relief, nothing
  more.
- Doors are take-it-or-leave-it. Moving or removing a door is a
  medium-to-advanced manipulation: welcome if the split gives it
  naturally, not required if it does not, and something to improve later.

**Settled by the owner, 2026-12-10:**

- The output is a background and a set of props that recompose to look
  exactly like the source map, with the props movable. Fuzzy edges are
  acceptable.
- The split, its bundle and its use belong to the AI GM's workbench. The
  VTT, the splitting model and the art pipeline (ComfyUI or any other) are
  each interchangeable; none of them defines the tool.
- The training material is human-made maps that are unstaged or staged
  precisely enough that we know what is staging and what is background;
  most of it trains, a small part checks the training, and a part the
  model never sees tests it.
- One approach approved for the experiments: a pretrained image model
  with a LoRA tuned to erase staging, with the staging recovered from the
  difference.

**Still open:**

- Where this lives: in this repo, beside `generate-map`, or a home of its
  own.
- What the meta-map bundle is. The lab proposes Universal VTT (the format
  Dungeondraft exports, which Roll20 and Foundry import) plus a props
  layer; a stock import of that gives the background alone, so movable
  props need the AI GM, or an importer of ours, to place them.
- Whether the split runs as part of generation, on demand on any map, or
  both.
- How far exterior maps go: rivers, ditches and trees are features, so
  outdoor maps are in view, but nothing was said about what outdoor
  staging is.

**Leans on:**

- Map generation (`generate-map` -> ComfyUI -> scene), and the finding that
  its default model's walls read well and its contents did not (#89).
- The owner's library of bought battlemaps (a shared folder, about
  106 GB), the material a model is tested against.
- Human-made maps sold in variants of one room -- the same cave empty, as
  a temple, and webbed (`057 SpiderCaveAndVariants`) -- where the empty
  variant is the right answer for the others. How many such sets the
  library holds is not yet counted.
- Dungeondraft exports (`.dd2vtt`, about 260 in the library), which carry
  each map's walls and doors as data beside the image.

**Spike, 2026-12-09** (one question: how far do off-the-shelf models get
with no training?). It ran on the wrong material: two ComfyUI maps from
the 2026-11-29 game, below the bar the owner set afterwards, so it says
little about human-made maps. They
went through text-prompted detection (Grounding DINO), box-to-mask
segmentation (SAM) and LaMa inpainting over the dilated masks, on the
M1 Max, about 40 seconds a map. The code was thrown away.

- Removal is already good. Where a mask was right, LaMa filled the floor
  and continued the walls cleanly: barrels, crates, beds and a bar counter
  were gone with no ghost and no shadow.
- Knowing what is staging is the gap. The detector's confidence on this
  art was low (0.22 to 0.37); it missed many props (chests, a long table,
  weapon racks, banners), and it took features for staging -- a whole
  storeroom labelled "shelf" and an outdoor rubble patch labelled "corpse"
  were erased, inner walls with them.
- On those maps, telling staging from surface and features was the weak
  part, and removal the strong one. Whether that holds on human-made maps
  is the next question.

**Spike, 2026-12-09, second** (one question: on a human-made map, how
does each stage do on its own?). `057 SpiderCaveAndVariants` from the
owner's library: Temple and Webbed, each against Empty, at 2048 px. The
code was thrown away.

- Zero-shot detection failed on human art, worse than on ComfyUI's. It
  found 7% and 19% of the staging, and took the cave's glowing pools -- a
  feature -- for egg sacs and erased them. A trained model is needed to
  tell staging from features.
- A variant pair is not a clean label by pixel difference alone. The
  creator lit each variant differently, so walls and floors differ
  between Temple and Empty as well as the staging, and the difference
  traced every wall. A label from a pair needs the lighting change taken
  out first, or pairs that differ only in staging.
- Removal could not be judged: given that noisy mask, LaMa smeared the
  walls it covered. Removal wants re-testing once a clean mask exists.
- The library holds more structure than variants: overlay layers (roofs,
  canopies), day and night versions of one map, tree variants, and
  Dungeondraft exports carrying walls and doors.
