#!/bin/zsh
# ci.sh X Y : click at (X, Y) in a 1200-px-wide capture of Dungeondraft's front window.
# On a screen where the window is not frontmost, the first click only focuses it:
# click the title bar (600 17) first.
set -euo pipefail
bin="${XDG_DATA_HOME:-$HOME/.local/share}/battlemap-split/bin"
read id layer wx wy ww wh rest <<< "$("$bin/winid" Dungeondraft | sed -n 1p)"
s=$(( ww / 1200.0 ))
"$bin/click" $(( wx + $1 * s )) $(( wy + $2 * s ))
