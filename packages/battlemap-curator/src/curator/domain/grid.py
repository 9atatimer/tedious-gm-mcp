"""Find a square grid drawn over a map, mask its lines, and judge the result.

Pure numpy on a grayscale image in [0, 1]. A grid line crosses the whole
map, so the median of each column (or row) shifts at a line and almost
nowhere else: walls and furniture cover only part of a column. The lines
sit on a lattice, `phase + k * period`; folding the column profile on the
right period stacks every line into one bin. The file name's cell count,
when there is one, narrows the period search to a few percent.

The mask is the full band of every lattice line, one pixel wider than the
line on each side. Faint translucent grids defeat any per-pixel test, and
LaMa repaints a thin strip of floor, wall or curb cleanly from its sides.
Map art is drawn to the grid (curbs, tile edges), so even a perfect fill
keeps part of the periodic signal: the verdict asks for a 60% drop.
"""

from dataclasses import dataclass

import numpy as np
from numpy.typing import NDArray

Gray = NDArray[np.float32]
Mask = NDArray[np.bool_]

_SMOOTH = 15
_MIN_PERIOD = 12.0
_MIN_STRENGTH = 4.0
_MIN_STRENGTH_PRIOR = 3.0  # the file name's cell count already pins the period
_MIN_COVERAGE = 0.6
# The line response's median is near zero over texture; a floor keeps the
# strength bar meaningful (a faint grid line responds at about 0.01 to 0.05).
_BASE_FLOOR = 0.0005


@dataclass(frozen=True)
class Lattice:
    period: float
    phase: float
    half_width: int
    strength: float


def profile(gray: Gray, axis: int) -> NDArray[np.float64]:
    """axis=1: one value per column (finds vertical lines); axis=0: per row.

    Each pixel's line response is its value less the mean of the pixels 3 px
    to either side. Over texture its median along a column is near zero; on
    a grid line, even a faint translucent one, it holds one sign."""
    a = gray if axis == 1 else gray.T
    response = a[:, 3:-3] - (a[:, :-6] + a[:, 6:]) / 2
    med = np.abs(np.median(response, axis=0)).astype(np.float64)
    return np.pad(med, 3)


def _smooth(x: NDArray[np.float64], width: int) -> NDArray[np.float64]:
    pad = width // 2
    padded = np.pad(x, pad, mode="edge")
    return np.convolve(padded, np.ones(width) / width, mode="valid")


def _fold(hp: NDArray[np.float64], period: float) -> NDArray[np.float64]:
    idx = np.arange(hp.size, dtype=np.float64)
    size = int(np.ceil(period))
    # np.mod can round to -0 or to `period` itself; keep every bin in range.
    bins = np.clip(np.floor(np.mod(idx, period)).astype(np.int64), 0, size - 1)
    sums = np.bincount(bins, weights=hp, minlength=size)
    counts = np.bincount(bins, minlength=size)
    return np.asarray(sums / np.maximum(counts, 1), dtype=np.float64)


def _strength(means: NDArray[np.float64], base: float) -> tuple[float, int]:
    """The best bin against the profile's own median, so every period is
    judged on one scale (a bin median would favour long periods)."""
    # Sum each bin with its neighbours: a line drifts by a pixel across the
    # map as its fractional period rounds, and must not lose to a multiple.
    means = means + np.roll(means, 1) + np.roll(means, -1)
    k = int(np.argmax(means))
    return float(means[k] / (3 * base + 1e-9)), k


def _candidates(hp: NDArray[np.float64], prior: float | None) -> NDArray[np.float64]:
    if prior:
        return np.arange(prior * 0.93, prior * 1.07, 0.02)
    centered = hp - hp.mean()
    spectrum = np.fft.rfft(centered, n=2 * hp.size)
    auto = np.fft.irfft(spectrum * np.conj(spectrum))[: hp.size // 4]
    lo = int(_MIN_PERIOD)
    if auto.size <= lo + 2:
        return np.array([], dtype=np.float64)
    top = np.argsort(auto[lo:])[-5:] + lo
    seeds = {float(t) / d for t in top for d in (1, 2, 3) if t / d >= _MIN_PERIOD}
    if not seeds:
        return np.array([], dtype=np.float64)
    return np.unique(np.concatenate([np.arange(s - 1.0, s + 1.0, 0.02) for s in seeds]))


Scored = tuple[float, float, int]  # (strength, period, best bin)


def find_lattice(hp: NDArray[np.float64], prior: float | None = None) -> Lattice | None:
    """The grid lattice in a profile, or None when there is no grid. The
    profile is clipped first, so one dark wall cannot outweigh a grid's many
    faint lines."""
    raw, hp = hp, np.minimum(hp, np.percentile(hp, 90))
    base = max(float(np.median(hp)), _BASE_FLOOR)
    scored: list[Scored] = []
    for period in _candidates(hp, prior):
        strength, k = _strength(_fold(hp, float(period)), base)
        scored.append((strength, float(period), k))
    if not scored:
        return None
    best = max(s for s, _, _ in scored)
    if best < (_MIN_STRENGTH_PRIOR if prior else _MIN_STRENGTH):
        return None
    strength, period = _fundamental(scored, best)
    # The line's width comes from the unclipped fold, where it has a shape.
    means = _fold(raw, period)
    k = int(np.argmax(means))
    lattice = Lattice(period, k + 0.5, _half_width(means, k), strength)
    return lattice if _covered(lattice, hp, raw) else None


def _fundamental(scored: list[Scored], best: float) -> tuple[float, float]:
    """The best period, reduced while a fraction of it (P/3, P/2) folds about
    as well: twice the period folds the same lines into one bin too."""
    strength, period, _ = max(scored)
    reduced = True
    while reduced:
        reduced = False
        for n in (3, 2):
            target = period / n
            near = [
                x
                for x in scored
                if abs(x[1] - target) < 0.02 * target and x[0] >= 0.85 * best
            ]
            if near:
                strength, period, _ = max(near)
                reduced = True
                break
    return strength, period


def _half_width(means: NDArray[np.float64], k: int) -> int:
    """1, or 2 when both neighbours of the peak bin hold most of its signal."""
    left, right = means[(k - 1) % means.size], means[(k + 1) % means.size]
    return 2 if min(left, right) >= 0.35 * means[k] else 1


def _covered(
    lattice: Lattice, hp: NDArray[np.float64], raw: NDArray[np.float64]
) -> bool:
    """At least four lines, and most of them stand out from the profile."""
    lines = positions(lattice, hp.size)
    floor = 3 * max(float(np.median(raw)), _BASE_FLOOR)
    hits = sum(
        float(np.max(hp[max(0, int(x) - 1) : int(x) + 2])) > floor for x in lines
    )
    return len(lines) >= 4 and hits / len(lines) >= _MIN_COVERAGE


def positions(lattice: Lattice, size: int) -> list[float]:
    first = lattice.phase % lattice.period
    return list(np.arange(first, size, lattice.period))


@dataclass(frozen=True)
class Lines:
    """Where the lines of one axis really are, and how far a band reaches."""

    positions: tuple[int, ...]
    half_width: int


def snap(hp: NDArray[np.float64], lattice: Lattice) -> Lines:
    """Each lattice line moved onto its own response peak.

    A period a fraction of a pixel off drifts by several pixels across a
    large map, so each line is found near its predicted place, a straight
    line is fitted through those peaks (outliers over 3 px dropped), and
    each line is snapped again within 3 px of the fit."""
    predicted = positions(lattice, hp.size)
    win = max(4, int(lattice.period * 0.05))
    ks, peaks = [], []
    for k, x in enumerate(predicted):
        lo, hi = max(0, int(x) - win), min(hp.size, int(x) + win + 1)
        if hi - lo >= 3:
            ks.append(k)
            peaks.append(lo + int(np.argmax(hp[lo:hi])))
    k_arr, p_arr = np.array(ks, dtype=np.float64), np.array(peaks, dtype=np.float64)
    slope, icept = lattice.period, float(predicted[0]) if predicted else 0.0
    if k_arr.size >= 2:
        slope, icept = np.polyfit(k_arr, p_arr, 1)
        keep = np.abs(p_arr - (slope * k_arr + icept)) <= 3
        if keep.sum() >= 2:
            slope, icept = np.polyfit(k_arr[keep], p_arr[keep], 1)
    snapped = []
    for k in range(len(predicted)):
        x = int(round(slope * k + icept))
        lo, hi = max(0, x - 3), min(hp.size, x + 4)
        if hi > lo:
            snapped.append(lo + int(np.argmax(hp[lo:hi])))
    return Lines(tuple(snapped), _width(hp, snapped))


def _width(hp: NDArray[np.float64], xs: list[int]) -> int:
    """Half-width of the average line, from the response around each line."""
    rows = [hp[x - 4 : x + 5] for x in xs if 4 <= x < hp.size - 5]
    if not rows:
        return 1
    avg = np.mean(rows, axis=0)
    peak, half = avg[4], 0
    while half < 3 and min(avg[3 - half], avg[5 + half]) >= 0.35 * peak:
        half += 1
    return half + 1


def line_mask(shape: tuple[int, int], cols: Lines | None, rows: Lines | None) -> Mask:
    mask = np.zeros(shape, dtype=np.bool_)
    for lines, view in ((cols, mask), (rows, mask.T)):
        if lines:
            for x in lines.positions:
                view[:, max(0, x - lines.half_width) : x + lines.half_width + 1] = True
    return mask


def residual(gray: Gray, lines: Lines, axis: int) -> float:
    """The mean line response still standing on the lines' own positions."""
    hp = profile(gray, axis)
    return float(np.mean([np.max(hp[max(0, x - 1) : x + 2]) for x in lines.positions]))


@dataclass(frozen=True)
class Verdict:
    passed: bool
    reduction: float
    mask_fraction: float
    reason: str


def judge(
    before: Gray,
    after: Gray,
    mask: Mask,
    cols: Lines | None,
    rows: Lines | None,
    min_reduction: float = 0.6,
    max_mask: float = 0.2,
) -> Verdict:
    """Pass when the line response on every gridded axis fell by
    min_reduction, no pixel outside the mask changed, and the mask is small."""
    fraction = float(mask.mean())
    outside = bool(np.any(before[~mask] != after[~mask]))
    reductions = []
    for lines, axis in ((cols, 1), (rows, 0)):
        if lines and lines.positions:
            was = residual(before, lines, axis)
            now = residual(after, lines, axis)
            reductions.append(1 - now / was if was > 0 else 0.0)
    reduction = min(reductions) if reductions else 0.0
    if outside:
        return Verdict(False, reduction, fraction, "changed outside the mask")
    if fraction > max_mask:
        return Verdict(False, reduction, fraction, "mask too large")
    if reduction < min_reduction:
        return Verdict(False, reduction, fraction, "grid still visible")
    return Verdict(True, reduction, fraction, "ok")
