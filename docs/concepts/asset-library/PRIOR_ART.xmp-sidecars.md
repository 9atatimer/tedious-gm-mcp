# Prior art: XMP sidecars

> **Read:** 2026-12-17, at https://exiftool.org/metafiles.html and
> https://docs.darktable.org/usermanual/stable/en/overview/sidecar-files/sidecar/
> **License:** ExifTool is Perl's licence; XMP is an ISO standard
> **We use:** concepts only

## What it is

XMP is the photo world's standard metadata format. Tools such as
darktable, digiKam and ExifTool write keywords and edits to a `.xmp`
file beside each image, so the image itself is never touched.

## Useful concepts

- **A standard many tools read** -- keywords written by one app appear
  in another.
- **The source stays untouched** -- the same rule as G1.

## What goes wrong with it

- **Apps disagree on the sidecar's name** (`file.xmp` or
  `file.CR2.xmp`) and on namespaces, so keywords duplicate or vanish
  between them.
- **Built for photos**; nothing for audio, variant grouping or guessed
  tags.
