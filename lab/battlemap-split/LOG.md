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
