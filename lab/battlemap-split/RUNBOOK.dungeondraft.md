# Runbook -- test maps with an exact answer key, from Dungeondraft

How to rebuild, from nothing, the E9 test maps (a map dressed and the same
map empty, rendered by Dungeondraft) and their answer keys, and how to check
the result against the numbers recorded on 2026-12-11. What happened along
the way, mistakes included, is in `LOG.md`; why, in `PLAN.md` (E9, E10).

All paths below are on the owner's Mac. `$DATA` means
`${XDG_DATA_HOME:-$HOME/.local/share}/battlemap-split`; `$LAB` means this
directory, `lab/battlemap-split` in a checkout of `feat/battlemap-split`.

## Rules

- Bought maps and everything rendered from them stay in `$DATA` or the
  owner's Dropbox. Nothing derived goes into the repo; the scripts refuse
  to write inside it.
- Dropbox is read-only: copy out of it, never write to it.
- Screen captures are of Dungeondraft's own window only (`tools/shot.sh`,
  by window id), never the full screen: a full-screen capture once caught
  the owner's desktop.
- The GUI steps take the owner's mouse for a few seconds. Say so first.

## What it needs

- macOS with Dungeondraft 1.2.0.1 at `/Applications/Dungeondraft.app`.
- Terminal.app (the agent runs in tmux under it) allowed in System
  Settings, Privacy & Security: Accessibility (for clicks and keys) and
  Screen & System Audio Recording (for window captures).
- Xcode command-line tools (`swiftc`), `uv`, `python3`.
- The owner's Dropbox synced at
  `~/Library/CloudStorage/Dropbox/Game Stuff/Battlemaps`.

## One-time setup

Each step says how to check it worked.

- **Python env.** Check: the last line prints the versions.
  ```
  uv venv -p 3.12 $DATA/env
  VIRTUAL_ENV=$DATA/env uv pip install -r $LAB/requirements.txt
  $DATA/env/bin/python -c 'import PIL, cv2, torch; print(PIL.__version__, cv2.__version__, torch.__version__)'
  ```
- **GUI helpers.** `zsh $LAB/dd/tools/build.sh` compiles `winid` (window id
  and bounds from CGWindowList) and `click` (a mouse click that puts the
  pointer back) into `$DATA/bin`. Check: with Dungeondraft open,
  `$DATA/bin/winid Dungeondraft` prints a line.
- **The driver mod.** `zsh $LAB/dd/install_mod.sh` copies `dd/mod/` to
  `$DATA/dd-mods/bms_driver/`.
- **Enable the mod in Dungeondraft (GUI, once).** Mods can only be switched
  on from Dungeondraft's start screen, before a map is open.
  - `open -a Dungeondraft`, then the Mods button in the toolbar
    (`tools/ci.sh 455 46`).
  - The Mods Folder field ignores typing. Use Browse (`ci.sh 890 296`): a
    macOS folder panel opens; Cmd-Shift-G, type `$DATA/dd-mods` expanded,
    Enter, then the panel's Open button.
  - Tick "BMS Export Driver" (`ci.sh 296 341`) and confirm by capture
    (`tools/shot.sh mods`) that the box is ticked; a click on the label's
    edge misses. Then Accept (`ci.sh 439 669`).
  - Check: `~/Library/Application Support/Dungeondraft/config.ini` has
    `active_mods=[ "tedious.bms_export_driver" ]`. It stays enabled across
    restarts.
- **Texture sizes.** The answer key needs each prop texture's pixel size,
  read from Dungeondraft's own pack. Check: "1792 textures sized".
  ```
  python3 $LAB/dd/texture_sizes.py /Applications/Dungeondraft.app/Contents/Resources/Dungeondraft.pck $DATA/e9/texture-sizes.json
  python3 $LAB/dd/pck_index.py /Applications/Dungeondraft.app/Contents/Resources/Dungeondraft.pck res://textures/objects/ > $DATA/e9/default-objects.txt
  ```

## Build the source maps

- **Extract the source map** from the library (a zip, or a loose file) to
  `$DATA/ddmaps/`. Nalavara's Dungeon is loose at
  `Battlemaps/Zips/Legacy Dungeon Master 1/004 OrcCamp/OrcCampUnderground/NalavarasDungeon.dungeondraft_map`.
- **Make the twins.** `python3 $LAB/dd/make_twins.py $DATA/ddmaps/NalavarasDungeon.dungeondraft_map $DATA/e9/maps`
  writes `NalavarasDungeon.dressed` and `.empty` `.dungeondraft_map`
  files and `NalavarasDungeon.staging.json`. Expected output:
  `{'kept_feature': 34, 'staging': 414, 'dropped_unrenderable': 115}`.
  - Dressed: objects from packs we lack removed. Empty: also every staging
    object removed (`dd/staging_categories.json` says which categories
    are features; everything else is staging).
  - Both: the pack manifest emptied (a missing pack opens a modal dialog
    that stops the mod), and floors, paths, walls and lights from missing
    packs pointed at a built-in texture (missing ones hung Dungeondraft for
    25+ minutes in "Generating thumbnails").
  - A map with several levels: pass the level as a third argument;
    Dungeondraft exports the level the file opens on.
- **Make our own dressings** of the same floor plan:
  `python3 $LAB/dd/restage.py $DATA/e9/maps NalavarasDungeon $DATA/e9/default-objects.txt 1 2 3 4`.
  Expected: S1 398, S2 407, S3 383, S4 392 staging objects. The seed
  fixes the result.

## Export and build the answer keys

With Dungeondraft running and the mod enabled:

```
zsh $LAB/dd/run_exports.sh NalavarasDungeon NalavarasDungeon-S1 NalavarasDungeon-S2 NalavarasDungeon-S3 NalavarasDungeon-S4
```

It writes the mod's queue, opens the first map (the only GUI step, about
5 s of mouse), waits until the mod logs `DONE`, then builds each answer
key. The mod opens each queued map in turn, turns the grid off, exports a
PNG at 100 px per cell to `$DATA/e9/out/`, and logs to
`$DATA/e9/driver.log`. Ten exports take about a minute.

Answer key per map, in `$DATA/e9/out/` (`e9_truth.py`):

- `<name>.staging-mask.png`: where dressed and empty differ, kept only
  inside each staging prop's box (from `staging.json` and the texture
  sizes) plus a margin for its shadow, then made solid. Dungeondraft
  re-randomises floor detail on every render, so the raw difference is not
  the answer.
- `<name>.wall-mask.png`: the map's wall polylines, 25 px wide.
- `<name>.truth.json`: the figures to validate against.

## Validate

Expected on 2026-12-11 (all five maps 4800x5200):

| Map                 | `staging_frac` | `raw_diff_frac` | `wall_frac` |
| ------------------- | -------------- | --------------- | ----------- |
| NalavarasDungeon    | 0.1011         | about 0.082     | 0.0532      |
| NalavarasDungeon-S1 | 0.1164         | about 0.094     | 0.0532      |
| NalavarasDungeon-S2 | 0.1196         | about 0.097     | 0.0532      |
| NalavarasDungeon-S3 | 0.1053         | about 0.086     | 0.0532      |
| NalavarasDungeon-S4 | 0.1037         | about 0.083     | 0.0532      |

`raw_diff_frac` moves a little between runs (floor randomness);
`staging_frac` should land within a point of the table. Then score the
reference methods; LaMa takes about 4 minutes a map on the CPU:

```
N=(NalavarasDungeon NalavarasDungeon-S1 NalavarasDungeon-S2 NalavarasDungeon-S3 NalavarasDungeon-S4)
$DATA/env/bin/python $LAB/e10_baselines.py $DATA/e9/out $DATA/e10 $N
TORCH_HOME=$DATA/torch $DATA/env/bin/python $LAB/e10_lama.py $DATA/e9/out $DATA/e10 $N
for m in nothing oracle-telea oracle-lama; do $DATA/env/bin/python $LAB/e10_score.py $DATA/e9/out $DATA/e10 $m $N; done
```

Expected `infill_err`: nothing 33.8-36.8, oracle-telea 16.7-18.6,
oracle-lama 8.8-9.8; `recompose_changed` 0.0 for every method.

By eye: `tools/pair.py <dressed.png> <empty.png> <out.jpg>` puts a pair
side by side. The empty map must keep walls, pillars, stairs and the wall
skull and lose every bed, table, crate, rug and ritual circle.

## Known traps

- Dungeondraft runs under Rosetta. A map that needs packs we lack hangs in
  "Generating thumbnails"; `make_twins.py` avoids that. If it happens
  anyway, `pkill -x Dungeondraft`, relaunch (the mod stays enabled),
  reopen.
- A modal dialog stops the mod: no per-frame ticks, so its timeout never
  fires either. The mod's `DONE` never arriving means look at the window.
- "Reload Mods" does not run the mod's `start()` again. To restart a
  queue, reset `$DATA/e9/queue.state.json` to `{"i": 0}` and reopen the
  first map.
- On a side screen, the first click on an inactive window only focuses
  it; `open_map.sh` clicks the title bar first. On the native file panel,
  Enter works where a click would need a focus click.
- The mod's Universal VTT export does not work (`Exporter.Start(3, ...)`
  wrote only an image; `ExportForVTT` returned an empty object). Walls
  come from the map JSON. The mod's prop-box dump is zero-sized; boxes
  come from `texture_sizes.py`.
- Coordinates in `Vector2( x, y )` strings: parse after the "(", or the
  "2" of "Vector2" is read as a number.
