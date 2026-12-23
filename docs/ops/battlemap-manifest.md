# battlemap-manifest

`packages/battlemap-manifest/bin/battlemap-manifest` checks tag manifests
against the battlemap library. The tagger that proposes tags can only read
the library, so it writes its proposals to `manifest.csv` files. The tags on
the files (macOS file tags) are the record; a manifest is a proposal.

The checker only reads. It does not use Spotlight. It is a Python (uv)
package beside the npm workspaces; `gate.yml`'s `battlemap-manifest` job runs
its tests, lint and types. File tags exist only on macOS, so CI skips the two
tests that read real ones: run the tests on a Mac before a release.

## Run

- `battlemap-manifest <library>` -- check every `manifest.csv` in the
  library.
- `--manifest <file>` -- also read a manifest from outside the library, as if
  it sat at the library's root. Use it to check a new manifest before you
  copy it in.
- `--list-missed` -- name every missed file instead of counting them by
  folder.

Exit status: 0 nothing is red, 1 something is red, 2 the check could not run.

Checks, from `packages/battlemap-manifest`: `uv run pytest`,
`uv run ruff check src tests`, `uv run mypy`.

## What it says

A file whose tags match its manifest is only counted, never listed.

| Section                  | Finding     | Meaning                                                   |
| ------------------------ | ----------- | --------------------------------------------------------- |
| Red: fix it              | `INVALID`   | a row, or a whole manifest, that breaks the rules below   |
|                          | `AMBIGUOUS` | one manifest lists the file twice                         |
|                          | `MOVED`     | one `file_id` at two paths                                |
|                          | `HELD`      | a nearer manifest has a bad row that may be this file's   |
|                          | `LINK`      | a symbolic link; links are not followed                   |
|                          | `IGNORED`   | a manifest lists a file that `manifest.ignore` leaves out |
|                          | `CONFLICT`  | two manifests describe the file differently               |
|                          | `DELTA`     | the file's tags differ from its manifest                  |
|                          | `MISSING`   | a row whose file is not there, probably moved or renamed  |
|                          | `MISSED`    | a map file that no manifest covers                        |
| Blue: **READY TO APPLY** | `READY`     | a manifest covers the file, and the file has no tags yet  |
| Amber: take a look       | `DUPLICATE` | two manifests describe the file, and they agree           |
|                          | `UNUSED`    | a `manifest.ignore` pattern that matches nothing          |

A file with an `INVALID`, `AMBIGUOUS`, `MOVED`, `HELD`, `LINK`, `IGNORED` or
`CONFLICT` finding is never ready to apply. A farther manifest does not step in for a
bad nearer row. When a bad row does not say which file it means (the wrong
number of cells, a bad path), or the whole manifest cannot be read, every
file below that manifest that only a farther one covers is `HELD`.

Map files are `jpg`, `jpeg`, `png`, `webp`, `mp4`, `webm`, `mov`, `m4v` and
`dd2vtt`. Hidden files and folders are skipped.

## The ignore list

`manifest.ignore`, at the library's root, names the files the check leaves
out: previews, props, tokens. It follows the `.gitignore` rules (`**`, a
trailing `/` for a folder, `!` to bring a file back, the last match wins) and
is case-sensitive. A `manifest.ignore` in any other folder is not read.

- The totals show how many map files it leaves out. A number that jumps means
  a pattern is too broad.
- A manifest is always read, even inside an ignored folder, so a file that is
  both ignored and listed shows up as `IGNORED`.
- A pattern that is not valid stops the check (exit status 2).

## The manifest

UTF-8 CSV with the header `creator,filename,filepath,tags,file_id`. A
manifest describes files in its own folder and below. When several list one
file, the nearest is used, as a whole row: blanks are not filled in from a
manifest higher up.

- `filepath` is relative to the manifest's folder, `.` for the folder
  itself; no absolute path and no `..`.
- `tags` are separated by `;`, lowercase, with `-` for a space. `map:` is
  required. The keys and their values are in
  `src/battlemap_manifest/domain/manifest.py` (`KEYS`); a key is used once.
- `creator` becomes a `creator:<slug>` tag on the file (`Brooks Pingston` ->
  `creator:brooks-pingston`), so it is compared with the rest.
- `file_id` is Dropbox's. This tool cannot look it up, so it only compares
  the values it finds.

Two manifests agree when their `creator` and tags match, in any tag order; a
blank `file_id` agrees with a filled one.
