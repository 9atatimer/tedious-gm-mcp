"""Read the macOS file tags off one file. Never writes, never uses Spotlight."""

import ctypes
import os
import plistlib
from functools import cache
from pathlib import Path
from xml.parsers.expat import ExpatError

ATTRIBUTE = b"com.apple.metadata:_kMDItemUserTags"
ENOATTR = 93  # macOS: the file has no such attribute

# What plistlib lets through for bytes that are not a sound property list.
UNREADABLE = (
    plistlib.InvalidFileException,
    ValueError,
    TypeError,
    AttributeError,
    LookupError,
    ExpatError,
)


@cache
def _libc() -> ctypes.CDLL:
    libc = ctypes.CDLL("libc.dylib", use_errno=True)
    libc.getxattr.argtypes = [
        ctypes.c_char_p,
        ctypes.c_char_p,
        ctypes.c_void_p,
        ctypes.c_size_t,
        ctypes.c_uint32,
        ctypes.c_int,
    ]
    libc.getxattr.restype = ctypes.c_ssize_t
    return libc


def read_tags(path: Path) -> frozenset[str]:
    """The file's tags, without the colour Finder adds after a newline.

    Raises:
        OSError: The tags could not be read. Never taken for "no tags".
    """
    libc, name = _libc(), os.fsencode(path)
    size = libc.getxattr(name, ATTRIBUTE, None, 0, 0, 0)
    if size > 0:
        buffer = ctypes.create_string_buffer(size)
        size = libc.getxattr(name, ATTRIBUTE, buffer, size, 0, 0)
    if size < 0:
        code = ctypes.get_errno()
        if code == ENOATTR:
            return frozenset()
        raise OSError(code, os.strerror(code), str(path))
    if size == 0:
        return frozenset()
    try:
        tags = plistlib.loads(buffer.raw[:size])
    except UNREADABLE as exc:
        raise OSError(f"unreadable file tags on {path}: {exc}") from exc
    if not isinstance(tags, list) or not all(isinstance(t, str) for t in tags):
        raise OSError(f"unreadable file tags on {path}: not a list of names")
    return frozenset(tag.split("\n")[0] for tag in tags)
