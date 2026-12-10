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

We may find a better home for this than this repo; it is captured here
first because map generation lives here.

## Story sets

| File                      | Theme                                                         |
| ------------------------- | ------------------------------------------------------------- |
| STORIES.generated-maps.md | Fixing what ComfyUI put in a map, without generating it again |
| STORIES.pre-made-maps.md  | Customizing and reusing interior maps someone else made       |

## Notes

**Settled by the owner, 2026-12-09:**

- The two layers are terrain and staging. Walls are terrain and must never
  be taken for staging.
- Coarse cutouts of the staging are good enough; a pixel-perfect edge is
  not the aim.
- The shadow a piece of staging casts goes with it: the terrain that comes
  back has no shadow where the piece stood.
- It is wanted first for ComfyUI's maps, and for pre-made interior maps.

**Still open:**

- Doors. The sketch bakes doors into terrain, yet a door ComfyUI put in
  the wrong place is one of the things the owner wants to remove or move.
  Whether a door is terrain, staging, or a third kind is not decided.
- Where this lives: in this repo, beside `generate-map`, or a home of its
  own.
- Whether staging pieces come back as tokens, tiles, or plain images the
  GM places.
- Whether the split runs as part of generation, on demand on any map, or
  both.
- Exterior maps, which the owner did not mention.

**Leans on:**

- Map generation (`generate-map` -> ComfyUI -> scene), and the finding that
  its default model's walls read well and its contents did not (#89).
- A set of maps split by hand, or built from separate layers, to learn
  from. None exists yet.
