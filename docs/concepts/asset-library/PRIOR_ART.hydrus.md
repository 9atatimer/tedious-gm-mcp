# Prior art: Hydrus Network

> **Read:** 2026-12-17, at https://hydrusnetwork.github.io/hydrus/getting_started_more_tags.html
> and https://github.com/hydrusnetwork/hydrus
> **License:** WTFPL per the project (GitHub detects none) **We use:**
> concepts only

## What it is

A desktop media manager built for very large, heavily tagged image and
video collections. It imports files into its own store, tags them, and
can import and export tags as sidecar files.

## Useful concepts

- **Siblings** -- an undoable rename or alias of one tag to another; the
  design's aliases.
- **Parents** -- a child tag implies its parents.
- **Tag services** -- several sets of tags on the same files (mine, a
  shared one), with one able to override another. Close to the design's
  tag origins: read, guessed, given.
- **Sidecar import and export** -- tags can leave and enter as plain text.

## What goes wrong with it

- **It takes the files in** -- the library is copied into Hydrus's own
  store, against "cataloging never changes files" and against browsing
  the library where it is.
- **A steep learning curve** (my reading, from its own docs' length).
