# Prior art: git-annex metadata views

> **Read:** 2026-12-17, at https://man.archlinux.org/man/git-annex-view.1.en
> **License:** AGPL-3.0 **We use:** concepts only

## What it is

git-annex tracks large files in git without storing them in git. It can
put metadata (tags, fields) on each file and build a "view": a branch in
which files are laid out in folders by their tags.

## Useful concepts

- **Views as folders** -- `tag=*` makes one folder per tag; `?tag` adds a
  folder of untagged files.
- **Editing by moving** -- moving a file between view folders and
  committing changes its tags.
- **Metadata syncs with the files** across every copy of the repository.

## What goes wrong with it

- **Everything must be in a git-annex repository first**, which a
  247 GB synced folder is not.
- **For people who live in git** (my reading); not a GM's tool.
