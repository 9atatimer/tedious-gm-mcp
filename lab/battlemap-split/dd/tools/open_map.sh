#!/bin/zsh
# open_map.sh /abs/path.dungeondraft_map : open a map in a running Dungeondraft
# through its Open button and the macOS file panel. Takes the mouse for ~5 s.
set -euo pipefail
here=${0:A:h}
bin="${XDG_DATA_HOME:-$HOME/.local/share}/battlemap-split/bin"
pause() { perl -e "select(undef,undef,undef,$1)"; }
"$here/ci.sh" 600 17; pause 0.5        # focus the window (title bar)
"$here/ci.sh" 130 46                   # toolbar: Open
for i in {1..20}; do "$bin/winid" Dungeondraft | grep -q 'Open Map' && break; pause 0.3; done
"$bin/winid" Dungeondraft | grep -q 'Open Map' || { echo "Open Map panel did not appear" >&2; exit 1; }
osascript -e 'tell application "System Events" to keystroke "g" using {command down, shift down}'; pause 0.8
osascript -e "tell application \"System Events\" to keystroke \"$1\""; pause 0.5
osascript -e 'tell application "System Events" to key code 36'; pause 1.0   # go to the file
osascript -e 'tell application "System Events" to key code 36'              # Open
