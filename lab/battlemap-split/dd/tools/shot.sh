#!/bin/zsh
# shot.sh <name>: capture only the Dungeondraft window, scaled to 1200 wide
W=$(/private/tmp/claude-501/dd/winid Dungeondraft | awk 'NR==1{print $1}')
screencapture -x -o -l$W /private/tmp/claude-501/dd/$1.png && sips -Z 1200 /private/tmp/claude-501/dd/$1.png >/dev/null
/private/tmp/claude-501/dd/winid Dungeondraft | sed -n 1p
