# Scene art from a 3D blockout

A lab experiment, not product code. It paints a moment from a session --
here, the party ambushed by two mimics on the second floor of a round tower
-- with the composition held by a 3D blockout instead of the prompt.

## Why a blockout

A prompt-only render (FLUX.1-dev) got the subject right and the scale
wrong: a cathedral-height hall, and a random number of characters facing
random ways. Prompt wording fixes scale only partly (see Prompt vocabulary).
What fixes it reliably is geometry:

- Blender builds a crude set: walls, door, lintel, cylinder mannequins, an
  eye-level camera. Every number is a named choice.
- Blender renders a depth map from the camera.
- SDXL paints with a depth ControlNet holding it to that map. The prompt then
  carries only style and subject.

Measured on the GM's M1 Max: a depth-controlled SDXL render at 1024x576 took
between 45 s and 4 min (two runs, same settings); a FLUX.1-schnell draft at
768x432 about 40 s; a FLUX.1-dev render at 1344x768 about 7 min.

## Files

- `blockout_from_map.py` -- builds the scene from the Foundry battlemap
  (see Where the layout comes from), saves `mimic-ambush-map.blend`, and
  renders `plan.png` (top-down) and `clay.png`.
- `depth.py` -- renders `clay.png` and `depth.png` from a saved `.blend`
  through its `ShotCamera`, without changing the file.
- `render-depth-cn.mjs` -- paints a depth map: Juggernaut XL + ControlNet
  Union ProMax in depth mode, 25 steps, 1024x576.
- `render-flux.mjs` -- prompt-only FLUX render. `DRAFT=1` is FLUX.1-schnell,
  4 steps, 768x432, for composition checks; without it, FLUX.1-dev, 24 steps,
  1344x768.
- `prompts/` -- the prompts used.

## Procedure

Every step runs from the repository root. ComfyUI must answer on
`127.0.0.1:8000` first; the foundry-battlemap skill, Preflight, says how
to start it. Never launch the Comfy Desktop app.

- Build the scene: `blender -b -P lab/scene-art/blockout_from_map.py -- <out>`
- Render the depth map from it:
  `blender -b <out>/mimic-ambush-map.blend -P lab/scene-art/depth.py -- <out>`
- Read `<out>/clay.png` and show it to the owner before painting. Paint only
  a layout the owner accepted.
- Paint two seeds at depth strength 0.8:
  `node lab/scene-art/render-depth-cn.mjs <out>/depth.png lab/scene-art/prompts/mimic-ambush-map.sdxl.txt <out> 0.8 7 8`
- Show the owner every result; the owner picks.

Keep output out of the repository: write `<out>` under a scratch directory.

Each render costs minutes of the GM's machine. Render only what the owner
asked for, at draft size, and stop when the owner says stop (`POST
http://127.0.0.1:8000/interrupt` cancels the running job).

## Where the layout comes from

The owner does not use Blender, and SketchUp for Web on the free plan
imports only `.skp` files and images (PNG, JPG), not STL or OBJ. Give the
owner layouts as images; take layouts from the owner as images.

The layout of the mimic scene comes from a screenshot of the Foundry
battlemap with the tokens where they stood. `blockout_from_map.py` holds
the pixel positions read from it: the tower centre, the false door, one
point per token, and the scale (about 56 px per metre, assuming 5 ft grid
squares; the owner has not confirmed the grid). The same walls and token
positions are in the Foundry scene itself, which could replace the
screenshot.

## Geometry of the mimic scene

- A round tower about 23 m across. The corridor is a ring about 5 m wide
  between the tower wall and the curved wall of the vault; the ceiling is
  3 m, with radial beams.
- The false door, the door mimic, is on the vault wall at north, at the
  landing where the stairs up and the stairs down meet. The stairs are not
  modelled. The lintel above it is the second mimic.
- The camera stands at eye height where Falcon and Hastos stood, east of the
  party, and looks west. Chip (thief), Jaxxon (fighter, tower shield),
  Barton (fighter, sword) and Tredder (priest) face the door, so the door is
  on the left of the frame and the vault's centre off-screen left. The owner
  approved this layout.
- A door in a convex wall turns away from anyone looking along the ring: a
  camera behind the party sees it edge-on.

## Prompt vocabulary for human scale

The scale the owner wants is an eye-level full shot with a wide-normal lens
(28-35 mm), in a cramped, low-ceilinged interior: steadicam, handheld. In a
prompt, concrete cues work better than adjectives: "ceiling just above their
heads", "shoulder to shoulder in a narrow corridor", "torch sconces at head
height". Avoid "hall", "vaulted", "cathedral", "epic", "grand". FLUX
ignores negative prompts; SDXL honours them.

## Known gaps

- At depth strength 0.8 the ControlNet paints the blockout's shapes as
  objects. The mannequins came back as a post, a brazier, a stove and a
  luggage stack; the spheres standing in for the lintel's pseudopods came
  back as a row of beads; and the curved walls came back straight. Depth
  holds a person's position but not that it is a person. The fix still to
  try: a depth map of the room alone (mannequins hidden) at about 0.5,
  ending part way; an OpenPose skeleton per figure, drawn by projecting the
  mannequins' joints through `ShotCamera`, in the Union model's pose mode;
  and the two mimics painted by inpainting the door and the lintel, each
  with its own mask and prompt (`comfyui-inpaint-cropandstitch` and
  `juggernautXLInpainting` are installed).
- The style is flatter than the owner's oil-painting reference. Untried: an
  oil-painting LoRA or a style reference image.
- A FLUX depth ControlNet (Shakker-Labs Union Pro 2.0, 4.3 GB,
  non-commercial licence) should paint better than SDXL; it is not
  installed.
