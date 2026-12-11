#!/bin/zsh
# run_exports.sh NAME [NAME ...] : export each twin pair (dressed, empty) through the
# driver mod, then build each answer key. Dungeondraft must be running with the mod
# enabled (RUNBOOK.dungeondraft.md, one-time setup). Takes the mouse once, ~5 s.
set -euo pipefail
here=${0:A:h}
data="${XDG_DATA_HOME:-$HOME/.local/share}/battlemap-split"
e9="$data/e9"
python3 "$here/make_queue.py" "$e9" "$@"
print -- "--- run_exports $(date +%s) $*" >> "$e9/driver.log"
"$here/tools/open_map.sh" "$e9/maps/$1.dressed.dungeondraft_map"
# Block until the mod logs DONE (or TIMEOUT); not a poll: tail exits on the line.
timeout 1800 tail -n 0 -f "$e9/driver.log" | grep -m1 -E 'DONE|TIMEOUT'
for n in "$@"; do
  "$data/env/bin/python" "$here/../e9_truth.py" "$e9/out" "$e9/maps" "$n" 100
done
