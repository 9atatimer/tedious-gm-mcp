#!/bin/zsh
# Copy the export driver mod to the folder Dungeondraft's Mods panel points at.
# Re-run after editing dd/mod/; Dungeondraft reads it when a map loads.
set -euo pipefail
here=${0:A:h}
dest="${XDG_DATA_HOME:-$HOME/.local/share}/battlemap-split/dd-mods/bms_driver"
mkdir -p "$dest"
cp "$here/mod/bms_driver.ddmod" "$here/mod/driver.gd" "$dest/"
echo "installed to $dest"
