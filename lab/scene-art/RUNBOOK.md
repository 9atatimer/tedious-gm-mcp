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

Measured on the GM's M1 Max: a depth-controlled SDXL render at 1024x576 takes
about 45 s; a FLUX.1-schnell draft at 768x432 about 40 s; a FLUX.1-dev render
at 1344x768 about 7 min.

## Files

- `blockout.py` -- builds the scene from code, saves `mimic-ambush.blend`,
  and renders `plan.png` (top-down), `clay.png` and `depth.png`.
- `mimic-ambush.blend` -- the scene. The owner arranges it by hand in the
  Blender GUI; once that is done, this file, not `blockout.py`, is the
  source of the layout. Do not regenerate it over the owner's edits.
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

- Render the depth map from the owner's saved scene:
  `blender -b lab/scene-art/mimic-ambush.blend -P lab/scene-art/depth.py -- <out>`
- Read `<out>/clay.png` and show it to the owner before painting. Paint only
  a layout the owner accepted.
- Paint two seeds at depth strength 0.8:
  `node lab/scene-art/render-depth-cn.mjs <out>/depth.png lab/scene-art/prompts/mimic-ambush.sdxl.txt <out> 0.8 7 8`
- Show the owner every result; the owner picks.

Keep output out of the repository: write `<out>` under a scratch directory.

Each render costs minutes of the GM's machine. Render only what the owner
asked for, at draft size, and stop when the owner says stop (`POST
http://127.0.0.1:8000/interrupt` cancels the running job).

## Editing the scene in Blender

- Open: `open -a Blender lab/scene-art/mimic-ambush.blend`.
- Each mannequin is several objects named after it (`warrior_torso`,
  `thief_head`, ...); shift-click to select them all. `G` moves, `R`
  rotates.
- `ShotCamera` is the painted view; `Numpad 0` looks through it.
  `PlanCamera` is the top-down view.
- Save with `Cmd+S`.

## Geometry of the mimic scene

- The corridor is a ring 3 m wide around the inside of a round tower; the
  centreline radius is 4.5 m and the ceiling 3 m, with beams.
- The inner wall is the curved wall of the vault. The false door, the door
  mimic, is in the vault wall, at the landing where the stairs up and the
  stairs down meet. The stairs are not modelled yet.
- The lintel above the door is the second mimic; spheres stand in for its
  pseudopods.
- A door in a convex wall turns away from anyone looking along the ring: a
  camera behind the party sees it edge-on. The current `ShotCamera` stands
  past the landing on the outer wall and looks back, so the party is seen
  three-quarter front.

## Prompt vocabulary for human scale

The scale the owner wants is an eye-level full shot with a wide-normal lens
(28-35 mm), in a cramped, low-ceilinged interior: steadicam, handheld. In a
prompt, concrete cues work better than adjectives: "ceiling just above their
heads", "shoulder to shoulder in a narrow corridor", "torch sconces at head
height". Avoid "hall", "vaulted", "cathedral", "epic", "grand". FLUX
ignores negative prompts; SDXL honours them.

## Known gaps

- The painted figures are malformed (a crouched thief became luggage or an
  anvil), and the mimics come out tame. The fix still to try: inpaint each
  mimic, then each character, with its own mask and short prompt
  (`comfyui-inpaint-cropandstitch` and `juggernautXLInpainting` are
  installed).
- The style is flatter than the owner's oil-painting reference. Untried: an
  oil-painting LoRA or a style reference image.
- A FLUX depth ControlNet (Shakker-Labs Union Pro 2.0, 4.3 GB,
  non-commercial licence) should paint better than SDXL; it is not
  installed.
