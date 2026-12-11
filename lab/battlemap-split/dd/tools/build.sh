#!/bin/zsh
# Compile the window and click helpers into the lab's data dir (never the repo).
set -euo pipefail
here=${0:A:h}
bin="${XDG_DATA_HOME:-$HOME/.local/share}/battlemap-split/bin"
mkdir -p "$bin"
swiftc -O -o "$bin/winid" "$here/winid.swift"
swiftc -O -o "$bin/click" "$here/click.swift"
echo "built $bin/winid $bin/click"
