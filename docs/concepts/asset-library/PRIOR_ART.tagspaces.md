# Prior art: TagSpaces

> **Read:** 2026-12-17, at https://github.com/tagspaces/tagspaces (README
> on `develop`, latest release v6.15.1)
> **License:** AGPL-3.0 **We use:** concepts only

## What it is

An offline, serverless desktop app (Windows, macOS, Linux) for tagging
local files. It offers two ways to keep tags: written into the file's
name, or in sidecar files beside it.

## Useful concepts

- **Offline and serverless** -- the same promise as the owner's page.
- **Two places a tag can live** -- the name or a sidecar -- shows the
  choice the design makes: neither, one catalog instead.
- **Sidecar files travel with the art** when a folder is copied, which a
  central database does not.

## What goes wrong with it

- **Tags in file names change the files**, against G1, and break every
  path that named the old file.
- **A sidecar per file** (my reading) doubles the file count of a library
  of tens of thousands of files, and leaves nothing to search across
  libraries without reading every sidecar.
