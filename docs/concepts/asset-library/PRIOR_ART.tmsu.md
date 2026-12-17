# Prior art: TMSU

> **Read:** 2026-12-17, at https://github.com/oniony/TMSU (README on
> `master`, latest release v0.7.5, 2019-12-02)
> **License:** unknown (GitHub detects none) **We use:** concepts only

## What it is

A command-line file tagger for Linux and macOS. It keeps a database under
the folder where it was started, leaves files unchanged, and can mount a
virtual file system in which tags appear as folders, so any program can
browse by tag.

## Useful concepts

- **Files never change** -- the same rule as the design's G1.
- **A database per tree, found by walking up** -- any command inside the
  tree uses that tree's database.
- **Tag values** (`year=2015`) -- tags that carry a value, close to the
  design's facts.
- **Queries with and, or, not** -- `files fruit and not still-life` is the
  tri-state chips in words.
- **Tags as folders** -- a view any other program can open.

## What goes wrong with it

- **No release since 2019** (my reading: maintained in name only).
- **The virtual file system needs FUSE**, which macOS no longer ships.
- **A database a human cannot edit by hand**, as with TagStudio.
