"""Find separated garments on a plain surface. Keep all photos in memory for review."""
import base64
import io
import json
import sys

import numpy as np
from PIL import Image, ImageFilter

from predict import cutout, describe, read_photo, session

MAX_ITEMS = 6


def foreground(image, segmenter):
    """Combine saliency with contrast to recover pieces missed by a single-subject model."""
    alpha = np.asarray(image.getchannel('A'))
    if np.mean(alpha < 30) > .1:
        return alpha > 70

    # Fit the color of the surface at the frame's edges, allowing for uneven
    # lighting. Trim outliers so a sleeve near an edge can't skew the fit.
    rgb = np.asarray(image.convert('RGB'), dtype='float32')
    y, x = np.indices(alpha.shape, dtype='float32')
    x, y = x / image.width - .5, y / image.height - .5
    basis = np.stack([x, y, np.ones_like(x)], axis=2)
    rim = np.maximum(abs(x), abs(y)) > .465
    samples = rim
    for _ in range(2):
        plane = np.linalg.lstsq(basis[samples], rgb[samples], rcond=None)[0]
        distance = np.max(abs(rgb - basis @ plane), axis=2)
        samples = rim & (distance <= np.percentile(distance[rim], 85))
    threshold = max(20, np.percentile(distance[rim], 75) * 2.5)
    mask = distance > threshold

    saliency = cutout(image.copy(), segmenter).getchannel('A')
    if saliency.getextrema()[0] < 30:
        mask |= np.asarray(saliency) > 160
    return mask


def components(mask):
    """Yield connected islands, ignoring tiny flecks and background noise."""
    image = Image.fromarray(mask.astype('uint8'))
    # Remove isolated specks, bridge narrow breaks, then restore the edge.
    image = image.filter(ImageFilter.MinFilter(3)).filter(ImageFilter.MaxFilter(5))
    image = image.filter(ImageFilter.MinFilter(3))
    # A border of zeros keeps horizontal neighbors on their own row.
    stride = image.width + 2
    remaining = set(np.flatnonzero(np.pad(np.asarray(image), 1)).tolist())
    while remaining:
        group = [remaining.pop()]
        for pixel in group:
            for neighbor in (pixel - 1, pixel + 1, pixel - stride, pixel + stride):
                if neighbor in remaining:
                    group.append(neighbor)
                    remaining.remove(neighbor)
        if len(group) < mask.size * .005:
            continue
        rows, cols = np.divmod(group, stride)
        # Coordinates exclude the one-pixel border and use exclusive right/bottom.
        x0, y0, x1, y1 = int(cols.min()) - 1, int(rows.min()) - 1, int(cols.max()), int(rows.max())
        if min(x1 - x0, y1 - y0) >= 10:
            yield len(group), (x0, y0, x1, y1)


def regions(image, segmenter):
    preview = image.copy()
    preview.thumbnail((416, 416))
    boxes = sorted(components(foreground(preview, segmenter)), reverse=True)[:MAX_ITEMS]
    # Present in approximate reading order, independent of relative piece size.
    boxes.sort(key=lambda item: (int(item[1][1] * 5 / preview.height), item[1][0]))
    for _, (x0, y0, x1, y1) in boxes:
        horizontal = max(3, (x1 - x0) * .075)
        vertical = max(3, (y1 - y0) * .075)
        sx = image.width / preview.width
        sy = image.height / preview.height
        yield (
            max(0, round((x0 - horizontal) * sx)),
            max(0, round((y0 - vertical) * sy)),
            min(image.width, round((x1 + horizontal) * sx)),
            min(image.height, round((y1 + vertical) * sy)),
        )


def encode(image, fmt):
    output = io.BytesIO()
    image.save(output, format=fmt, quality=90)
    return base64.b64encode(output.getvalue()).decode()


def identify(clean, model):
    # A single-color swatch can rank highly as a scarf. Leave featureless
    # shapes unselected so they can be labeled manually or discarded.
    sample = np.asarray(clean.resize((96, 96)))
    pixels = sample[sample[:, :, 3] > 200, :3]
    if len(pixels) < 10 or np.ptp(np.percentile(pixels, [5, 95], axis=0), axis=0).max() < 6:
        return None
    try:
        return {**describe(clean, model), 'photo': encode(clean, 'PNG')}
    except ValueError:
        # One uncertain item should not cause the other pieces to disappear.
        return None


def scan(file):
    image = read_photo(file, 1800)
    if image is None:
        return []

    segmenter = session('u2netp.onnx')
    boxes = list(regions(image, segmenter))
    if not boxes:
        return []
    model = session('vision.onnx')
    results = []
    for left, top, right, bottom in boxes:
        crop = image.crop((left, top, right, bottom))
        crop.thumbnail((560, 560), Image.Resampling.LANCZOS)
        clean = cutout(crop.copy(), segmenter)
        box = clean.getchannel('A').point(lambda p: 255 if p > 60 else 0).getbbox()
        if not box:
            continue
        piece = identify(clean.crop(box), model)
        bounds = dict(left=left / image.width, top=top / image.height,
                      right=right / image.width, bottom=bottom / image.height)
        if crop.getchannel('A').getextrema()[0] < 255:
            raw = 'data:image/png;base64,' + encode(crop, 'PNG')
        else:
            raw = 'data:image/jpeg;base64,' + encode(crop.convert('RGB'), 'JPEG')
        results.append(dict(piece=piece, bounds=bounds, image=raw))
    return results


if __name__ == '__main__':
    print(json.dumps(scan(sys.stdin.buffer)))
