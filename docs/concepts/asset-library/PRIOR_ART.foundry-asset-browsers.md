# Prior art: Foundry asset-browser modules

> **Read:** 2026-12-17, at https://foundryvtt.com/packages/gambitsAssetPreviewer,
> https://foundryvtt.com/packages/racooze-map-library and
> https://foundryvtt.com/packages/image-tagger (package pages only)
> **License:** unknown **We use:** concepts only

## What it is

Foundry modules that browse, search and tag the assets in a world's data
folder: Gambit's Asset Previewer (images, video, audio, with boolean
search and per-folder types), Racooze Map Library (battlemaps, imported
as scenes) and Image Tagger (tokens by tag and artist).

## Useful concepts

- **Folders typed as scenes, tokens or audio** -- the design's kind.
- **Boolean search** -- `(crystal OR tower) AND NOT mage`.
- **Pick and place in one step** -- drag an asset onto the scene.

## What goes wrong with it

- **They live inside the VTT**, and store their tags there; AI GM
  tooling is never written into a VTT world (owner, 2026-11-29).
- **They see only the data folder**, not a library outside it.
- **No help for the AI GM** -- a person browses; nothing answers a
  described need.
