"""battlemap-manifest: check tag manifests against the battlemap library.

Composition root. It only reads. Runbook: docs/ops/battlemap-manifest.md.
Exit status: 0 nothing red, 1 something red, 2 the check could not run.
"""

import argparse
import os
import sys
from collections.abc import Sequence
from pathlib import Path

from battlemap_manifest.adapters import library, report
from battlemap_manifest.adapters.filetags import read_tags
from battlemap_manifest.adapters.ignore import read_ignore
from battlemap_manifest.domain.check import check


def _parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="battlemap-manifest",
        description="Check tag manifests against the library. Changes nothing.",
    )
    parser.add_argument("library", type=Path, help="the library's root folder")
    parser.add_argument(
        "--manifest",
        type=Path,
        action="append",
        default=[],
        help="a manifest outside the library, read as if it sat at the root",
    )
    parser.add_argument(
        "--list-missed",
        action="store_true",
        help="name every missed file instead of counting them by folder",
    )
    return parser


def run(argv: Sequence[str], *, tags_of: library.TagReader = read_tags) -> int:
    args = _parser().parse_args(argv)
    try:
        files, links = library.list_files(args.library)
        manifests = library.read_manifests(args.library, files, links, args.manifest)
        named = {row.path for manifest in manifests for row in manifest.rows}
        ignore = read_ignore(args.library)
        ignored = ignore.ignored({*files, *links, *named})
        tags = library.read_file_tags(args.library, files, named, ignored, tags_of)
    except OSError as exc:
        print(report.printable(f"battlemap-manifest: {exc}"), file=sys.stderr)
        return 2
    result = check(
        manifests,
        tags,
        links=links,
        ignored=ignored,
        unused=ignore.unused([*files, *links]),
    )
    colour = sys.stdout.isatty() and "NO_COLOR" not in os.environ
    print(report.render(result, list_missed=args.list_missed, colour=colour))
    return 1 if result.failed else 0


def main() -> None:
    sys.exit(run(sys.argv[1:]))
