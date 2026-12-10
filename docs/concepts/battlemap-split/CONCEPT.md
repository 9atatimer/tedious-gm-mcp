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

This matters most for the maps ComfyUI makes for us. Generation often puts
bodies and chests or doors where the scene does not want them, and today
the only fix is to generate again and hope. A model that can split the
map lets the GM keep the room and remove or adjust what is in it.

It helps just as much with pre-made interior battlemaps. A bought or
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

We may find a better home for this than this repo; it is captured here
first because map generation lives here.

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
- It is wanted first for ComfyUI's maps, and for pre-made interior maps.
- Doors are take-it-or-leave-it. Moving or removing a door is a
  medium-to-advanced manipulation: welcome if the split gives it
  naturally, not required if it does not, and something to improve later.

**Still open:**

- Where this lives: in this repo, beside `generate-map`, or a home of its
  own.
- Whether staging pieces come back as tokens, tiles, or plain images the
  GM places.
- Whether the split runs as part of generation, on demand on any map, or
  both.
- How far exterior maps go: rivers, ditches and trees are features, so
  outdoor maps are in view, but nothing was said about what outdoor
  staging is.

**Leans on:**

- Map generation (`generate-map` -> ComfyUI -> scene), and the finding that
  its default model's walls read well and its contents did not (#89).
- A set of maps split by hand, or built from separate layers, to learn
  from. None exists yet.

**Spike, 2026-12-09** (one question: how far do off-the-shelf models get
on our ComfyUI maps with no training?). Two maps from the 2026-11-29 game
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
- So the part worth training is the one that tells staging from surface
  and features. An off-the-shelf inpainter may do for the removal.
- Training pairs need not be composited by hand: ComfyUI can render a room
  empty and then the same room dressed, in our own art style, with the
  difference as the label. That is an alternative to the sketch's
  composited assets, not yet tried.
