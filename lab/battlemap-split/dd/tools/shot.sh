#!/bin/zsh
# shot.sh NAME : capture ONLY Dungeondraft's front window (never the desktop),
# scaled to 1200 px wide, to <data>/shots/NAME.png; prints the window's id and bounds.
set -euo pipefail
data="${XDG_DATA_HOME:-$HOME/.local/share}/battlemap-split"
mkdir -p "$data/shots"
w=$("$data/bin/winid" Dungeondraft | awk 'NR==1{print $1}')
screencapture -x -o -l"$w" "$data/shots/$1.png"
sips -Z 1200 "$data/shots/$1.png" >/dev/null
"$data/bin/winid" Dungeondraft | sed -n 1p
