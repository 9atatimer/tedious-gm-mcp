# Prior art: macOS Finder tags

> **Read:** 2026-12-17, at https://github.com/jdberry/tag (README, latest
> release v0.10) and https://eclecticlight.co/2017/12/27/xattr-com-apple-metadata_kmditemusertags-finder-tags/
> **License:** `tag` is MIT; Finder tags are part of macOS **We use:**
> concepts only

## What it is

macOS stores Finder tags on each file as an extended attribute, and
Spotlight indexes them, so Finder, Smart Folders and `mdfind` can search
by tag. `tag` is a command-line tool to add, remove and find them;
`osxmetadata` does the same from Python.

## Useful concepts

- **The operating system already searches them** -- a Smart Folder for
  `cave night` needs no app at all. The owner's sketch lists mirroring
  tags here as a next step.
- **Tags travel with the file** on the same Mac.

## What goes wrong with it

- **Lost in copies** -- a tool or a file system that does not keep
  extended attributes drops them silently. Whether Dropbox keeps them
  across machines is not checked here.
- **macOS only** -- Windows and the AI GM's other hosts cannot read them.
- **No origin** -- nothing says a tag was guessed, and no variant
  grouping. Fit as a mirror of the catalog, not as the record (my
  reading; the design already rejects it as the record).
