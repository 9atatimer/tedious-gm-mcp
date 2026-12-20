"""The lattice finder, the line mask and the verdict, on synthetic maps."""

import numpy as np

from curator.domain.grid import (
    Lines,
    find_lattice,
    judge,
    line_mask,
    profile,
    residual,
    snap,
)

PERIOD = 37.3


def _floor(seed: int = 1, size: int = 600) -> np.ndarray:
    """A textured floor: smoothed noise around mid-grey."""
    rng = np.random.default_rng(seed)
    noise = rng.normal(0.5, 0.08, (size, size)).astype(np.float32)
    kernel = np.ones(5, dtype=np.float32) / 5
    for axis in (0, 1):
        noise = np.apply_along_axis(np.convolve, axis, noise, kernel, mode="same")
    return np.clip(noise, 0, 1).astype(np.float32)


def _gridded(floor: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    img = floor.copy()
    truth = np.zeros(img.shape, dtype=bool)
    for x in np.arange(5.0, img.shape[1], PERIOD):
        truth[:, int(x) : int(x) + 2] = True
    for y in np.arange(5.0, img.shape[0], PERIOD):
        truth[int(y) : int(y) + 2, :] = True
    img[truth] = 0.15
    # A thick wall along one grid line: it must survive.
    img[100:400, 148:162] = 0.05
    return img, truth


def test_a_drawn_grid_is_found_with_its_period() -> None:
    img, _ = _gridded(_floor())
    cols = find_lattice(profile(img, 1))
    rows = find_lattice(profile(img, 0))
    assert cols is not None and rows is not None
    assert abs(cols.period - PERIOD) < 0.3
    assert abs(rows.period - PERIOD) < 0.3


def test_the_file_name_prior_finds_the_same_period() -> None:
    img, _ = _gridded(_floor())
    cols = find_lattice(profile(img, 1), prior=img.shape[1] / (600 / PERIOD))
    assert cols is not None and abs(cols.period - PERIOD) < 0.2


def test_a_map_with_no_grid_has_no_lattice() -> None:
    img = _floor(seed=2)
    img[100:400, 148:162] = 0.05
    assert find_lattice(profile(img, 1)) is None
    assert find_lattice(profile(img, 0)) is None


def _lines(img: np.ndarray) -> tuple[Lines | None, Lines | None]:
    cols = find_lattice(profile(img, 1))
    rows = find_lattice(profile(img, 0))
    return (
        snap(profile(img, 1), cols) if cols else None,
        snap(profile(img, 0), rows) if rows else None,
    )


def test_the_mask_is_a_thin_band_on_every_line() -> None:
    img, truth = _gridded(_floor())
    cols, rows = _lines(img)
    mask = line_mask(img.shape, cols, rows)
    assert mask[truth].mean() > 0.95
    assert mask.mean() < 0.3  # a 37 px period is denser than real maps


def test_snapping_follows_lines_that_drift_off_the_fitted_period() -> None:
    img = _floor()
    xs = [int(round(5 + k * 37.3 + k * 0.25)) for k in range(15)]  # drifts 3.5 px
    for x in xs:
        img[:, x : x + 2] = 0.15
    lattice = find_lattice(profile(img, 1))
    assert lattice is not None
    lines = snap(profile(img, 1), lattice)
    found = set(lines.positions)
    assert all(any(abs(x - f) <= 1 for f in found) for x in xs)


def test_the_verdict_passes_a_clean_fill_and_fails_an_untouched_map() -> None:
    floor = _floor()
    img, _ = _gridded(floor)
    cols, rows = _lines(img)
    assert cols is not None
    mask = line_mask(img.shape, cols, rows)
    filled = np.where(mask, floor, img).astype(np.float32)
    assert residual(filled, cols, 1) < residual(img, cols, 1)
    assert judge(img, filled, mask, cols, rows, max_mask=0.3).passed
    untouched = judge(img, img, mask, cols, rows, max_mask=0.3)
    assert not untouched.passed and untouched.reason == "grid still visible"


def test_a_change_outside_the_mask_fails() -> None:
    img, _ = _gridded(_floor())
    cols, rows = _lines(img)
    mask = line_mask(img.shape, cols, rows)
    after = img.copy()
    after[~mask] += 0.01
    verdict = judge(img, after, mask, cols, rows, max_mask=0.3)
    assert verdict.reason == "changed outside the mask"


def test_a_period_that_rounds_badly_is_still_searched() -> None:
    # A fold bin once went negative through float rounding at such a period.
    period = 33.333333333333336
    img = _floor()
    for x in np.arange(5.0, img.shape[1], period):
        img[:, int(x) : int(x) + 2] = 0.15
    lattice = find_lattice(profile(img, 1), prior=period)
    assert lattice is not None and abs(lattice.period - period) < 0.2
