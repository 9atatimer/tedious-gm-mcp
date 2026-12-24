"""LaMa's tiling keeps unmasked pixels, and its weights are pinned."""

from pathlib import Path
from typing import Any

import numpy as np
import pytest
import torch

from curator.adapters import inpaint
from curator.adapters.inpaint import Lama, fetch_lama


def _lama_returning_white() -> Lama:
    lama = object.__new__(Lama)
    lama._torch = torch
    lama._device = "cpu"

    def model(img: Any, mask: Any) -> Any:
        return torch.ones_like(img)

    lama._model = model
    return lama


def test_fill_changes_only_masked_pixels() -> None:
    img = np.full((1100, 1100, 3), 50, dtype=np.uint8)
    mask = np.zeros((1100, 1100), dtype=bool)
    mask[:, 1050] = True  # a line in the second tile column
    out = _lama_returning_white().fill(img, mask)
    assert (out[mask] == 255).all()
    assert (out[~mask] == 50).all()


def test_weights_that_do_not_match_the_pin_are_refused(tmp_path: Path) -> None:
    (tmp_path / "big-lama.pt").write_bytes(b"not the model")
    with pytest.raises(ValueError, match="sha256"):
        fetch_lama(tmp_path)


def test_the_pin_is_the_measured_hash() -> None:
    assert inpaint.LAMA_SHA256 == (
        "7ba7aa7ac37a4d41fdbbeba3a2af7ead18058552997e3a3cd1a3b2210c9e6b4c"
    )
