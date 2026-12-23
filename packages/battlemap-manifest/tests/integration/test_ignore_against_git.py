"""The ignore rules agree with git itself, on random pattern lists."""

import random
import shutil
import subprocess
from pathlib import Path

import pytest

from battlemap_manifest.adapters.ignore import parse_ignore

FOLDERS = ["", "Pack/", "Pack/sub/", "Else/", "Else/Pack/", "Else/Pack/sub/"]
PATHS = [folder + name for folder in FOLDERS for name in ("a.webp", "b.png", "Pack2")]
PATTERNS = [
    *("*", "/*", "*.webp", "a.*", "/a.webp", "a.webp", "[ab].png", "Pack2"),
    *("Pack", "Pack/", "/Pack", "/Pack/", "Pack/*", "Pack/**", "/Pack/**"),
    *("**/Pack", "**/Pack/", "Else/Pack/", "Else/*/", "Else/**/a.webp", "sub/"),
    *("Pack/sub", "Pack/a.webp", "**/sub/a.webp", "**", "*/", "P*/"),
]


def lists(count: int, *, seed: int) -> list[str]:
    pick = random.Random(seed)
    return [
        "\n".join(
            pick.choice(["", "", "!"]) + pick.choice(PATTERNS)
            for _ in range(pick.randint(1, 4))
        )
        for _ in range(count)
    ]


@pytest.mark.skipif(shutil.which("git") is None, reason="needs git")
def test_agrees_with_git(tmp_path: Path) -> None:
    git = ["git", "-C", str(tmp_path), "-c", "core.excludesFile=/dev/null"]
    subprocess.run([*git, "init", "-q"], check=True)
    for path in PATHS:
        (tmp_path / path).parent.mkdir(parents=True, exist_ok=True)
        (tmp_path / path).touch()
    wrong = []
    for text in lists(150, seed=1):
        (tmp_path / ".gitignore").write_text(text + "\n")
        said = subprocess.run(
            [*git, "check-ignore", "--no-index", "--stdin"],
            input="\n".join(PATHS),
            capture_output=True,
            text=True,
        )
        assert said.returncode in (0, 1), said.stderr
        if set(said.stdout.splitlines()) != parse_ignore(text).ignored(PATHS):
            wrong.append(text)
    assert wrong == []
