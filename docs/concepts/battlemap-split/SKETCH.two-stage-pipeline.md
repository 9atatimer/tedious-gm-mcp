# Sketch -- a two-stage pipeline

> The owner's sketch of how a battlemap split might work, kept as given
> on 2026-12-09. It is mechanism: unreviewed, and not a decision. Phase 2
> decides what the split must do; phase 3 re-derives how, and may keep,
> change or drop any of this. The model names are candidates, none of them
> on `docs/TECH_RADAR.md`.

Two stages run over each map: one finds the staging, the other rebuilds
the terrain beneath it. Both are trained on maps composited for the
purpose, so the right answer is known for every example.

## The training set: synthetic composites

A script (Pillow or OpenCV) composites VTT assets into training triplets:
5,000 to 10,000 tiles at 512x512 or 1024x1024.

- **Terrain target** (`terrain.png`): tileable floor textures, with walls
  and doors. Walls are baked into this layer so the model learns to keep
  them and never classify them as staging.
- **Staging layer:** prop PNGs scattered over the terrain, rotated and
  scaled at random. Each prop's binary mask (or a COCO-format polygon) is
  kept as the instance segmentation label.
- **Composite input** (`composite.png`): the staging rendered onto the
  terrain with randomized drop shadows (offset, blur radius, opacity) and
  small global lighting and colour shifts. Shadows exist only in the
  composite, never in the masks or the terrain target.
- **Edge cases:** props flush against walls (bookcases, chests), and
  overlapping props (a rug under a table), so the model learns wall
  boundaries and clustered objects.

## Stage 1: find the staging (instance segmentation)

Coarse cutouts are enough, so no alpha-matting network is needed.

- **Model:** YOLO11-seg (or YOLOv8-seg) for speed and simple training, or
  Mask2Former with a ResNet-50 backbone for cleaner edges where props
  overlap.
- **Classes:** one, `staging`.
- **Pieces out:** for each predicted instance mask, crop its bounding box
  from the composite and apply the mask as the alpha channel, giving a
  transparent PNG.

## Stage 2: rebuild the terrain (inpainting)

- **Model:** LaMa (Large Mask Inpainting). Its Fast Fourier Convolutions
  are good at repeating textures -- floorboards, flagstones -- and straight
  wall edges.
- **Shadows by dilation:** take the union of every Stage 1 mask and dilate
  it by 10 to 25 pixels, scaled to the map's grid size, before LaMa sees
  it. The inpainter then erases the drop shadow around each prop too.
- **Training:** fine-tune a pretrained LaMa checkpoint on
  `(composite.png, dilated mask) -> terrain.png` pairs, so it adapts to VTT
  art styles and wall geometry.

## Whole maps

A full battlemap (4000x4000 px, say) is larger than either model takes.
Both stages run over a sliding window, 1024x1024 tiles overlapping by a
quarter:

- Stage 1's overlapping instance masks are merged by non-maximum
  suppression or an IoU threshold before pieces are cut.
- Stage 2's overlapping tiles are blended by linear feathering across the
  overlap.
