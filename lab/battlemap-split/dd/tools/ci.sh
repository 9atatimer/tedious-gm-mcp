#!/bin/zsh
# ci.sh X Y : click at coordinates of the 1200-wide window screenshot
read id layer wx wy ww wh rest <<< "$(/private/tmp/claude-501/dd/winid Dungeondraft | sed -n 1p)"
s=$(( ww / 1200.0 ))
/private/tmp/claude-501/dd/click $(( wx + $1 * s )) $(( wy + $2 * s ))
