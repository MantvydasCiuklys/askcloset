"""A plain, unevenly lit wall calibrated to one garment turn."""
from functools import lru_cache
from typing import NamedTuple

import numpy as np
from PIL import Image, ImageChops, ImageFilter

from predict import has_cutout, refine_edges


_BIN_WIDTH = 6


class _Reference(NamedTuple):
    threshold: int
    shadow_floor: float
    background: np.ndarray
    palette: np.ndarray


@lru_cache(maxsize=1)
def _grid():
    y, x = np.mgrid[:96, :96].astype('float32') / 47.5 - 1
    edge = np.maximum(abs(x), abs(y)) > .912
    return np.stack([np.ones_like(x), x, y, x*y, x*x, y*y], axis=2), edge


def _difference(frame):
    if has_cutout(frame):
        return None
    rgb = frame.convert('RGB')
    small = np.asarray(rgb.resize((96, 96)), dtype='float32')
    grid, edge = _grid()
    # A quadratic field allows for a lamp, gradients and lens shading.
    # Start with the border, then include only pixels consistent with that wall.
    keep = edge
    for _ in range(3):
        try:
            params = np.linalg.lstsq(grid[keep], small[keep], rcond=None)[0]
        except np.linalg.LinAlgError:
            return None
        wall = grid @ params
        error = abs(small - wall).max(axis=2)
        keep = error < np.clip(np.percentile(error[edge], 82) * 2.5, 6, 17)
        if keep.mean() < .1:
            return None
    if np.percentile(error[edge], 92) > 5 or np.percentile(error[edge], 99) > 12:
        return None
    plate = Image.fromarray(np.clip(np.rint(wall), 0, 255).astype('uint8')).resize(rgb.size)
    r, g, b = ImageChops.difference(rgb, plate).split()
    return ImageChops.lighter(ImageChops.lighter(r, g), b), small, error


def _background(hist, threshold):
    # Count nearly matching pixels relative to the area of the garment.
    # New cast shadows and pale panels can change either band abruptly.
    area = max(1, sum(hist[threshold+1:]))
    return np.array([sum(hist[7:threshold+1]), sum(hist[17:threshold+1])]) / area


def _colors(rgb, mask):
    # Avoid mixed colors where the sleeve meets the background.
    core = np.asarray(Image.fromarray(mask).filter(ImageFilter.MinFilter(3)))
    return tuple((rgb[core].astype('uint8') // _BIN_WIDTH).T)


def _reference(anchors):
    """Select one color distance that agrees with all four neural silhouettes."""
    samples = []
    agreement = []
    for frame, alpha in anchors:
        estimate = _difference(frame)
        if estimate is None:
            return None
        distance, small, _ = estimate
        mask = np.asarray(alpha) > 127
        hist = distance.histogram()
        inside = np.bincount(np.asarray(distance)[mask], minlength=256)
        # Measure intersection over union for every candidate threshold at once.
        area = np.cumsum(hist[::-1])[::-1][17:93]
        hits = np.cumsum(inside[::-1])[::-1][17:93]
        agreement.append(hits / np.maximum(1, area + mask.sum() - hits))
        samples.append((hist, small, np.asarray(alpha.resize((96, 96))) > 127))
    scores = np.stack(agreement)
    best = int(np.argmax(scores.mean(axis=0)))
    if scores[:, best].min() < .975 or scores[:, best].mean() < .987:
        return None
    threshold = 16 + best
    # When fabric and wall colors are too close, changing illumination
    # makes a weak shadow indistinguishable from fabric.
    if threshold < 36:
        return None
    # Mark observed RGB bins and their immediate neighbors, allowing for
    # compression and small lighting changes at intermediate angles.
    bins = 255 // _BIN_WIDTH + 1
    palette = np.zeros((bins + 2,) * 3, dtype=bool)
    for _, rgb, mask in samples:
        palette[tuple(c + 1 for c in _colors(rgb, mask))] = True
    for axis in range(3):
        palette |= np.roll(palette, 1, axis) | np.roll(palette, -1, axis)
    bands = np.array([_background(hist, threshold) for hist, _, _ in samples])
    colors = palette[1:-1, 1:-1, 1:-1]
    return _Reference(threshold, bands[:, 0].min() - .07, bands.max(axis=0), colors)


def _segment(frame, ref):
    """Use the neural model instead if this view does not match the reference."""
    estimate = _difference(frame)
    if estimate is None:
        return None
    distance, small, error = estimate
    threshold = ref.threshold
    hist = distance.histogram()
    area = sum(hist[threshold+1:])
    near = sum(hist[round(threshold*.72):round(threshold*1.28)])
    if area < frame.width * frame.height * .005 or near > .16 * area:
        return None
    low, high = _background(hist, threshold)
    if low < ref.shadow_floor or low > ref.background[0] + .015 or high > ref.background[1] * 1.2:
        return None
    # Rerun recognition if a foreign color enters the foreground.
    active = error > threshold
    known = ref.palette[_colors(small, active)]
    if not len(known) or (~known).sum() > .008 * active.sum():
        return None
    gain = 240 / threshold
    return refine_edges(frame, distance.point(lambda v: 127 + (v - threshold) * gain))


def calibrated_masks(frames, anchors):
    """Return only validated masks, keyed by index in the 17-frame turn."""
    ref = _reference(anchors)
    if ref is None:
        return {}
    result = {}
    # Treat all intermediate frames in a quarter-turn together. A sudden
    # shadow or passing object can affect more than one adjacent view.
    for start, stop in ((1, 4), (5, 8), (9, 12), (13, 17)):
        section = {}
        for i in range(start, stop):
            mask = _segment(frames[i], ref)
            if mask is None:
                break
            section[i] = mask
        else:
            result.update(section)
    return result
