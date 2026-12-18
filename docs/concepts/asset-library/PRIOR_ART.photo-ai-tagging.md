# Prior art: local AI tagging in photo libraries (Immich, PhotoPrism)

> **Read:** 2026-12-17, at https://github.com/immich-app/immich and
> https://github.com/photoprism/photoprism (READMEs), and
> https://docs.immich.app/features/xmp-sidecars
> **License:** Immich AGPL-3.0, PhotoPrism AGPL-3.0 **We use:** concepts
> only

## What it is

Self-hosted photo libraries that run image models on the owner's own
machine. They label pictures and support search by meaning ("dog on a
beach") rather than by tag, using image-text embeddings (CLIP).

## Useful concepts

- **Search by description, with no tags at all** -- a second way for the
  AI GM to find "a ruined temple in a jungle" when tags are missing.
- **Models run locally** -- an answer to Q3 that keeps bought art on the
  machine.
- **External libraries** -- Immich can index a folder it does not own.
- **The first indexing is the expensive part**; later runs only do new
  files.

## What goes wrong with it

- **Servers, not a page from disk**: a database and services must run.
- **Photos, not game assets**: no variants, no grid, no audio.
