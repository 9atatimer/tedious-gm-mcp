# Prior art: TagStudio

> **Read:** 2026-12-17, at https://github.com/TagStudioDev/TagStudio
> (README on `main`, latest release v9.6.4)
> **License:** GPL-3.0 **We use:** concepts only

## What it is

A desktop app (Windows, macOS, Linux) that turns any folder into a tagged
library without moving or changing the files. It keeps its own database
in a hidden folder at the library's root, rescans the tree for new,
moved and deleted files, and searches with AND, OR and NOT.

## Useful concepts

- **The catalog lives at the library's root** -- the closest match to the
  owner's sketch, and to Q1's "a list inside each library".
- **Aliases** -- other names a tag answers to; the design's alias rule.
- **Parent tags** -- a tag stands in for its parents in a search (`ghoul`
  finds `undead`). The design has flat tags; this is the nearest thing to
  a hierarchy that keeps tags flat.
- **Fields beside tags** -- typed values (title, author, series) kept
  apart from tags, like the design's facts.
- **Sync on open** -- the library is re-checked against the disk every
  time; the design's "check the library".
- **`special:untagged`** -- a search for what nobody has described yet,
  which a review queue needs.

## What goes wrong with it

- **Its record is a database file** (my reading): a human cannot edit it
  with ordinary tools, and a synced folder that two machines open can
  conflict on it.
- **Alpha** -- the README calls it alpha, and the format has changed
  between versions.
- **No guessed tags** -- every tag is a human's; nothing marks a tag a
  model proposed.
