# Prior art: tags in Windows file streams

> **Read:** 2026-12-17, at https://github.com/bubdm/LightTag,
> https://sourceforge.net/projects/horace-ads/ and
> https://betanews.com/2013/06/06/file-metadata-lets-you-view-and-edit-metadata-for-all-file-types
> **License:** varies, not confirmed **We use:** concepts only

## What it is

Windows has no built-in tag for an arbitrary file: Explorer's Tags
property exists only for formats that carry it (JPEG, Office). Small
open-source tools (LightTag, Horace, File Metadata) store tags in an NTFS
alternate data stream beside the file's content, or in Windows property
storage.

## Useful concepts

- **The same idea as Finder tags**, on the other platform: the tag sits
  on the file.

## What goes wrong with it

- **Lost on a move** to FAT, a zip, e-mail or most sync services.
- **Small, little-maintained projects**; none is a standard.
- Confirms (my reading) that no cross-platform file-system tag exists,
  which is why every serious tool keeps its own catalog.
