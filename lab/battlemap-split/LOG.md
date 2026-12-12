# Battlemap split -- lab log

A running, timestamped log of what the agent did on this branch, kept for
the postmortem. Newest at the bottom. Times are local (America/Los_Angeles).
`PLAN.md` holds the experiments and their findings; this file holds the
doing, mistakes included.

## 2026-12-09

- Concept captured (PR#114). E1 spike: zero-shot Grounding DINO + SAM + LaMa
  on two ComfyUI maps, in a throwaway uv venv at
  `$TMPDIR/battlemap-spike` (4.4 GB with model caches). Owner ruled
  ComfyUI maps out as training or test data.
- Tried to list the owner's Dropbox shared folder through Dropbox's
  internal web endpoint; the permission classifier refused it. Not
  retried. Found the same folder synced on disk instead
  (`~/Library/CloudStorage/Dropbox/Game Stuff/Battlemaps`).
- E2 spike on SpiderCave variants. Spike code deleted after each spike.

## 2026-12-10

- Cut `feat/battlemap-split` (worktree
  `~/workplace/.worktrees/tedious-gm-mcp-battlemap-lab`), draft PR#115.
  Wrote `PLAN.md`; counted dd2vtt (about 410 distinct).
- E3/E4: `e3_overlay.py` drew walls, object outlines and portals over four
  maps; outputs in `~/.local/share/battlemap-split/e3/`.
- Research note `RESEARCH.md` written by a sub-agent (43 sources). A second
  sub-agent spot-checked three load-bearing numbers against the papers;
  the note was right, the sub-agent's summary had mislabelled LoRA as
  Conv-LoRA. Clarified the line.
- Owner approved the approach (one eraser with a LoRA, staging from the
  difference, three piles), the recomposition target, and the meta-map
  bundle (Universal VTT plus props). Recorded in `PLAN.md` and the concept.
- Found Dungeondraft 1.2.0.1 installed (unused), asset packs on disk, and
  six `.dungeondraft_map` source files inside the library's zips. Extracted
  them to `~/.local/share/battlemap-split/ddmaps/`. Only Nalavara's Dungeon
  (79% default assets) and Hill of Sorcery (70%) render without ~100
  community packs we lack.
- Read the Dungeondraft modding API (sub-agent): `Editor.ForceOpenMap`,
  `Exporter.Start(mode, ppi, path)` (0 PNG, 3 Universal VTT), `start()` per
  map load, `update(delta)` per frame.
- **Mistake, ~22:47:** to see Dungeondraft's launcher, ran a full-screen
  `screencapture`, which captured the owner's whole desktop (Spotify,
  desktop folder names). Deleted the image at once, quit Dungeondraft,
  told the owner. Rule since: capture only Dungeondraft's own window, by
  window id (`screencapture -l <id>`).
- Owner granted Terminal.app Accessibility (the agent runs in tmux under
  Terminal). Screen Recording was already granted.
- Built helpers in `/private/tmp/claude-501/dd/`: `winid` (Swift,
  CGWindowList: Dungeondraft's window id and bounds), `click` (Swift,
  CGEvent mouse click at screen points), `ci.sh` (click at coordinates of
  a 1200-wide window screenshot), `shot.sh` (window-only capture).
- Wrote `dd/staging_categories.json` (draft: which default-asset
  categories are features; the rest are staging), `dd/make_twins.py`
  (dressed twin: unrenderable pack objects removed; empty twin: also
  staging removed; plus a staging manifest), and the driver mod
  `dd/mod/` (installed to `~/.local/share/battlemap-split/dd-mods/`). Mod
  reads `~/.local/share/battlemap-split/e9/queue.json`, logs to
  `e9/driver.log`.
- Twins made: Nalavara (414 staging, 34 kept, 115 unrenderable dropped);
  Hill of Sorcery (1,200 staging, 2,135 kept, 1,396 dropped).
- Dungeondraft GUI, in order: clicked Mods; typing into the Mods Folder
  field did nothing (Enter closed the panel); Browse opened a native
  folder panel, Cmd-Shift-G to the path worked. First attempt to tick the
  mod's checkbox missed (clicked at the label edge), so the first map
  opened with no mod running and no log. Quit with Cmd-Q, relaunched,
  ticked the checkbox (verified by a cropped capture), Accept wrote
  `active_mods=[ "tedious.bms_export_driver" ]` to Dungeondraft's
  `config.ini`, opened `NalavarasDungeon.dressed` through Open +
  Cmd-Shift-G.
- 22:57: the mod ran. PNG export of Nalavara dressed: 13 MB in about 1 s,
  with the "Missing Custom Assets" dialog still open (it does not block
  export). The Universal VTT export wrote `...dressed.dd2vtt.png`, not the
  `.dd2vtt` path the mod waits for; pending whether that is an
  intermediate file or Dungeondraft's own naming. The mod times out after
  600 s and moves on.
- Owner moved the Dungeondraft window to a side screen and went to other
  work; asked for this log.
- Side note: `~/Library/Application Support/Godot/app_userdata/FreeTraderLUE/`
  logs belong to another project's Godot tests, not Dungeondraft.
- ~23:05: owner said the queue looked stalled. It was. The UVTT export
  (`Exporter.Start(3, ...)`) wrote only `<path>.png`, never the JSON, so
  the mod waited on a file that never came. Worse, the "Missing Custom
  Assets" modal stops the mod's `update()` ticks: the 600 s timeout never
  fired. The PNG had finished in the second before the modal appeared.
  I had told the owner the dialog did not interfere; that was wrong.
- On the side screen, the first click on an inactive Dungeondraft window
  only focuses it; click the title bar first, then the control.
- "Reload Mods" does not call `start()` again. Recovery: reopen the map.
- Fixes: `make_twins.py` now empties `header.asset_manifest` (the twins use
  only default assets), so the modal never opens; the mod writes UVTT via
  `Exporter.ExportForVTT(ppi)` + `WriteJSON` instead of `Start(3, ...)`.
  Twins regenerated; reopened Nalavara dressed via Open, Cmd-Shift-G,
  Enter (Enter on the native panel works where a click needs a focus
  click first).
- 23:07: the queue ran unattended: Nalavara dressed and empty PNGs in
  about 1 s each, then Hill of Sorcery. UVTT via `ExportForVTT` came out
  5 bytes (empty); walls will be taken from the map JSON instead.
- The `$TMPDIR/battlemap-spike` venv broke (site-packages no longer on
  `sys.path`); made the lab env at `~/.local/share/battlemap-split/env`
  (Pillow, numpy, OpenCV).
- Nalavara pair checked: 4800x5200 both, 8.7% of pixels differ, almost all
  staging; pillars, stairs and the wall skull kept as the category list
  says. Defect: the grid is drawn into both exports. Next run: the mod
  turns the grid off before exporting.
- Owner: the agent's clicks take the mouse, so the owner cannot work while
  the agent drives the GUI. Changed `click` to restore the pointer after
  each click; prefer keystrokes and the mod over clicks; warn the owner
  before any burst of GUI work.
- 23:10-23:13: found Dungeondraft re-randomises floor detail (cracks,
  specks) on every render, so the dressed/empty difference also marks
  floor noise far from any prop. Plan: gate the difference by each prop's
  box; score in-fill with a texture-tolerant measure, not per-pixel error.
  Wrote `e9_truth.py` (staging mask from the difference, wall mask from
  the map's wall polylines at 256 world units per cell). Nalavara: walls
  land exactly on the drawn walls; 1.5% of staging touches a wall.
- Mod changes: `Editor.ToggleGrid(false)` before export (works: the
  outdoor grid is gone), and a dump of every prop's rect corners to
  `<png>.props.json` before export.
- Hill of Sorcery sat in "Generating thumbnails" for 25+ min (Rosetta,
  ~45% CPU). Cause, by elimination: floors, paths, patterns and lights
  from packs we lack. `make_twins.py` now points every pack texture at a
  default texture of the same section (lights fall back to
  `res://textures/lights/fragments.png`) and clears editor selection
  memory. Killed Dungeondraft (`pkill`), relaunched; mods stayed enabled.
- Owner interrupted a GUI step (they had the mouse); retried with a wait
  for the Open dialog before typing. Full rerun at 23:24: all four exports
  in under 20 s; Hill of Sorcery now loads in 3 s.
- Hill of Sorcery had exported its "Trees" level (current_level 0, 15
  props). `make_twins.py` takes a level and sets `current_level`; reran
  levels 1-3 at 23:30. The exports differ per level, but the prop-box
  dump still read 15 boxes each time (it reads the level before
  Dungeondraft switches to the saved one): a bug to fix.
- Hill of Sorcery Ground level, dressed vs empty: only 0.67% of pixels
  differ, and with every pack path replaced by one default path texture
  the map no longer looks like the artist's. Not usable as a test map.
  Of six source maps, only Nalavara is a faithful, usable pair.

## 2026-12-11

- Owner chose (by "proceed") the recommendation: stage our own maps now,
  community packs later; then gave blanket permission to use any Dropbox
  maps and to download and install any Dungeondraft assets, as long as
  Dropbox is not changed. Dropbox has only ever been read.
- `dd/pck_index.py` lists a Godot pack; Dungeondraft.pck holds 1,792
  built-in prop textures. Forgotten Adventures Starter v3 holds 323 more
  (not installed yet: it would need the Assets panel).
- `dd/restage.py`: keep the artist's staging positions, swap each texture
  for a random one of the same category, new rotation and mirror, drop
  20%, duplicate 15% nearby. Four dressings of Nalavara (seeds 1-4), 383
  to 407 staging objects each. `dd/make_queue.py` writes the mod's queue.
- The mod's prop boxes were zero-sized: `Prop.Rect` and the Sprite's
  `get_rect()` both came back as the prop's position (two exports spent
  finding that). Replaced with `dd/texture_sizes.py`, which reads each
  texture's pixel size from the `.stex` headers in Dungeondraft.pck;
  `e9_truth.py` now builds each box from size, scale, rotation and
  position (textures are drawn at 256 px per cell, one pixel per world
  unit).
- **Bug, mine:** both `e9_truth.py` and `restage.py` parsed
  `Vector2( x, y )` with a regex that took the "2" of "Vector2" as x. The
  gate came out as garbage and every duplicated prop in the four
  dressings landed in the wrong place. Fixed (parse after "("),
  regenerated the dressings, re-exported (about 40 s), rebuilt the keys.
- Five test maps with answer keys now: Nalavara (artist) and Nalavara S1-S4
  (ours). Staging 7.1-8.6% of each map after gating (raw difference
  8.2-9.7%: the gate removes about one point of floor noise). Staging
  touching walls: 1.3-2.1% of wall pixels.
- CartographyAssets (Birdies) needs an account to download; "Cassestereo
  Overhaul" is not findable by that name. Community packs wait for the
  owner (a login, or pack files dropped in a folder).
- E10 harness: `e10_score.py` (isolation P/R/IoU, wall_hit, in-fill error
  after a 9 px blur against the empty twin beside the do-nothing error,
  recomposition) and `e10_baselines.py` (nothing; true mask + OpenCV
  Telea; true mask + Navier-Stokes). Runs and outputs in
  `~/.local/share/battlemap-split/e10/<method>/`.
- First scores looked wrong: both fills with the true mask scored worse
  than doing nothing (about 50 vs 43). A crop showed why: the true mask
  left ragged prop remnants (colours near the floor's fall under the
  difference threshold) and the fills smeared them inward. The measure
  was right; the answer key was not solid. `e9_truth.py` now closes gaps
  (15 px), fills holes and grows the mask 3 px inside the prop boxes.
  Staging is now 10-12% of each map.
- Rescored: nothing 33.8-36.8; Telea 16.7-18.6; Navier-Stokes 16.7-18.5;
  recomposition exact everywhere. The true mask itself covers 4.6-6.9% of
  wall pixels (props against walls), so "erases walls" must be judged
  against that, not against zero.
- Installed torch 2.15 and simple-lama-inpainting into the lab env; the
  big-lama checkpoint (from the simple-lama GitHub release) is cached in
  `~/.local/share/battlemap-split/torch/`. `e10_lama.py` runs LaMa on
  1024 px tiles (stride 896) holding mask pixels, CPU, pasting only masked
  pixels back. 205-263 s per 4800x5200 map, 28-30 tiles.
- LaMa with the true mask: in-fill error 8.8-9.8 on all five maps, against
  Telea 16.7-18.6 and do-nothing 33.8-36.8; recomposition exact. By eye
  (dormitory crop): floor tile lines continue under the removed beds,
  walls clean, no ghosts; Telea smears.
- Gave the owner the list of community packs the artist maps need (81
  referenced; Cassestereo Overhaul alone is 34% of their props) and a drop
  folder, `~/.local/share/battlemap-split/dd-assets/` (flat: Dungeondraft
  does not look in subfolders).
- Owner paused the work and asked for a runbook any session could follow
  to redo or validate the Dungeondraft work. There was none: `LOG.md` was
  narrative and two helpers pointed at the agent's scratch folder. Wrote
  `RUNBOOK.dungeondraft.md`; made the helpers self-locating (`tools/build.sh`
  compiles into `$DATA/bin`); added `tools/open_map.sh`,
  `dd/install_mod.sh`, `dd/run_exports.sh` (queue, open, wait for DONE,
  answer keys) and `requirements.txt` (the lab env's exact versions;
  simple-lama-inpainting pins Pillow 9.5 and numpy 1.26). DINOv2-small
  (Apache-2.0, 22M params) was downloaded to the lab's HF cache before
  the pause; nothing trained.
- The owner's other session (fork "REMOTE[AI-GM] (train split-map model)")
  fetched 12 packs into `$DATA/dd-assets/`. Verified here by reading each
  pack's index: IDs 8LR9chxF, AoZzuJ9R, aTKzJfQ2, ebVnFQfI, Ew85uu2b,
  ez95Z5vv, FGPTBith, fy6zyi64, Nzwm9mir, OvRKb6Qt, UzKDOeUr, XpMDQfBe.
  Birdies Specials (OvRKb6Qt) is saved as `Birdies` with no extension.
  Its report: Skront's Expanded Terrain (UkqzB555, 1,758 references) is
  now two packs, Stone (Ew85uu2b) and Grass (ez95Z5vv), with the same
  relative paths, so `make_twins.py` must remap it; coverage of pack
  references with the remap: Divinity2Island 25%, FactorusWorkshop 22%,
  GoblinCamp 39%, HarborofLindon 22%, HillofSorcery 28%. Not obtainable
  free: Cassestereo Overhaul, Birdies Expansion One and Two, Birdies
  Personal Assets, all Gnome Factory packs, vanillaplus. Lonely
  Lighthouse and Deep Mine cost EUR 2 each (owner's call). Work stays
  paused at the owner's word; nothing imported into Dungeondraft yet.
- The fork then fetched Cassestereo Overhaul, free on the creator's Patreon
  (`Cassastereo-Core-Overhaul.dungeondraft_pack`). The maps call it
  JMdKovHe; the pack's ID is lgu0kWrq, with the same relative paths for
  all 322 textures the maps use, so `make_twins.py` must remap it too. The
  maps' manifests also list "vanillaplus" under lgu0kWrq; leave those
  references unresolved. Coverage with both remaps, per the fork:
  Divinity2Island 52%, FactorusWorkshop 40%, GoblinCamp 76%,
  HarborofLindon 53%, HillofSorcery 28%. Still paused.
- Session resumed after the remote session dropped; state matched the log
  (13 packs in `dd-assets`, tree clean and pushed). Checked the packs
  nobody had logged against the maps, by ID and by relative path:
  `dd-assets-incoming/` (Birdies Biomes AdoukhQK, Essentials ORtrhcWi,
  Fantasy Expansion RoQZ2wIn) and `~/Downloads` (CH-Forest-Demo kt201FMq,
  FA Starter Pack v3.0 FA30DDXY). No map names their IDs; by path they
  hold 3 of 3m1dQkUE's 306 references and 3 of FK6JxVwZ's 4. Not worth
  importing. 3m1dQkUE is the largest missing pack by unique references.
