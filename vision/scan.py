"""Find separated garments on a plain surface. Keep all photos in memory for review."""
import base64
import io
import json
import sys
from typing import NamedTuple

import numpy as np
from PIL import Image, ImageChops, ImageFilter

from predict import cutout, describe, encode_cutout, has_cutout, read_photo, session, unit

MAX_ITEMS = 6
MAX_SIDE = 560


def foreground(image, segmenter):
    """Combine saliency with contrast to recover pieces missed by a single-subject model."""
    alpha = np.asarray(image.getchannel('A'))
    if has_cutout(image):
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
        residual = rgb - basis @ plane
        distance = np.max(abs(residual), axis=2)
        samples = rim & (distance <= np.percentile(distance[rim], 85))
    # A strong shadow across the scene can otherwise connect several items
    # into one. Suppress brightness-only variation without losing color edges.
    p75, p95 = np.percentile(distance[rim], [75, 95])
    chroma = np.ptp(residual, axis=2)
    mask = ((distance > max(22, p75 * 2.5, p95 * 1.65)) |
            (chroma > max(16, np.percentile(chroma[rim], 75) * 3)))

    # This first pass only proposes crops. Retain faint responses from light
    # clothes on textured surfaces for the per-item pass to refine.
    proposal = cutout(image.copy(), segmenter)
    if has_cutout(proposal):
        mask |= np.asarray(proposal.getchannel('A')) > 48
    return mask


def components(mask, labels=None, smooth=True, *, min_area=.005, min_side=10):
    """Yield connected islands, ignoring tiny flecks and background noise."""
    image = Image.fromarray(mask.astype('uint8'))
    # Remove isolated specks and bridge narrow breaks on opaque photos.
    # Trust supplied alpha so fine straps remain attached to their bags.
    if smooth:
        image = image.filter(ImageFilter.MinFilter(3)).filter(ImageFilter.MaxFilter(5))
        image = image.filter(ImageFilter.MinFilter(3))
    # A border of zeros keeps horizontal neighbors on their own row.
    stride = image.width + 2
    remaining = set(np.flatnonzero(np.pad(np.asarray(image), 1)).tolist())
    index = 0
    while remaining:
        group = [remaining.pop()]
        for pixel in group:
            for neighbor in (pixel - 1, pixel + 1, pixel - stride, pixel + stride):
                if neighbor in remaining:
                    group.append(neighbor)
                    remaining.remove(neighbor)
        if len(group) < mask.size * min_area:
            continue
        rows, cols = np.divmod(group, stride)
        # Coordinates exclude the one-pixel border and use exclusive right/bottom.
        x0, y0, x1, y1 = int(cols.min()) - 1, int(rows.min()) - 1, int(cols.max()), int(rows.max())
        if min(x1 - x0, y1 - y0) >= min_side:
            index += 1
            if labels is not None:
                labels[rows - 1, cols - 1] = index
            yield len(group), (x0, y0, x1, y1)


def _regions(image, segmenter):
    preview = image.copy()
    preview.thumbnail((416, 416))
    mask = foreground(preview, segmenter)
    labels = np.zeros(mask.shape, dtype='uint8')
    objects = components(mask, labels, smooth=not has_cutout(preview))
    boxes = sorted(((area, box, i) for i, (area, box) in enumerate(objects, 1)),
                   reverse=True)[:MAX_ITEMS]
    # Present in approximate reading order, independent of relative piece size.
    boxes.sort(key=lambda item: (int(item[1][1] * 5 / preview.height), item[1][0]))
    for _, (x0, y0, x1, y1), index in boxes:
        horizontal = max(3, (x1 - x0) * .075)
        vertical = max(3, (y1 - y0) * .075)
        sx = image.width / preview.width
        sy = image.height / preview.height
        x0, x1 = max(0, round(x0 - horizontal)), min(preview.width, round(x1 + horizontal))
        y0, y1 = max(0, round(y0 - vertical)), min(preview.height, round(y1 + vertical))
        bounds = (round(x0 * sx), round(y0 * sy), round(x1 * sx), round(y1 * sy))
        yield bounds, labels[y0:y1, x0:x1], index


def regions(image, segmenter):
    for bounds, _, _ in _regions(image, segmenter):
        yield bounds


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
        return {**describe(clean, model), 'photo': encode_cutout(clean)}
    except ValueError:
        # One uncertain item should not cause the other pieces to disappear.
        return None


class Detection(NamedTuple):
    bounds: tuple
    clean: Image.Image
    piece: dict | None


def reconcile(clean, proposal):
    """Resolve conflicting masks on high-contrast subjects, e.g. a bag handle."""
    matte = clean.getchannel('A')
    current, initial = np.asarray(matte) > 96, np.asarray(proposal) > 96
    subject, outside = current & initial, ~(current | initial)
    if not subject.any() or outside.mean() < .08 or subject.sum() > .85 * (~outside).sum():
        return matte
    # Only use color when both passes agree on a clear foreground/background
    # difference. Keep their shared pixels and all low-contrast textures.
    rgb = np.asarray(clean.convert('RGB'), dtype='float32')
    distance = abs(rgb - np.median(rgb[outside], axis=0)).max(axis=2)
    threshold = max(28, np.percentile(distance[outside], 91) * 1.5)
    if np.percentile(distance[subject], 15) < threshold + 40:
        return matte
    contrast = np.clip((distance - threshold) / 22, 0, 1)
    estimate = Image.fromarray((contrast * 255).astype('uint8'))
    blend = ImageChops.difference(matte, proposal)
    return Image.composite(estimate, matte, blend).filter(ImageFilter.MedianFilter(3))


def isolate(crop, labels, index, segmenter):
    region = Image.fromarray((labels == index).astype('uint8') * 255)
    if has_cutout(crop):
        # Preserve the source alpha and suppress even disconnected bits of a
        # neighboring piece in the padding around the target.
        limit = region.filter(ImageFilter.MaxFilter(3)).resize(crop.size)
        clean = crop.copy()
        clean.putalpha(ImageChops.darker(limit, crop.getchannel('A')))
        return clean

    clean = cutout(crop.copy(), segmenter)
    proposal = region.resize(crop.size)
    if not has_cutout(clean):
        # If the refinement fails, the original high-contrast region may
        # still be usable. Never treat a fully opaque rectangle as a cutout.
        matte = proposal
    else:
        matte = reconcile(clean, proposal)
    clean.putalpha(ImageChops.darker(matte, crop.getchannel('A')))
    # Padded rectangles can overlap even when the garments don't. Remove
    # other islands, including their soft edges, while preserving ours.
    neighbors = (labels != 0) & (labels != index)
    if neighbors.any():
        exclude = Image.fromarray(neighbors.astype('uint8') * 255).filter(ImageFilter.MaxFilter(5))
        exclude.paste(0, mask=Image.fromarray(labels == index))
        clean.putalpha(ImageChops.subtract(clean.getchannel('A'), exclude.resize(crop.size)))
    return clean


def tag(clean, model):
    box = clean.getchannel('A').point(lambda p: 255 if p > 60 else 0).getbbox()
    return identify(clean.crop(box), model) if box and has_cutout(clean) else None


def shoe_pair(left, right, model):
    """Only join nearby, similarly sized shoes with matching type, hue and features."""
    a, b = left.piece, right.piece
    if not a or not b or a['category'] != 'Shoes' or b['category'] != 'Shoes' or a['name'] != b['name']:
        return None
    boxes = np.array([left.bounds, right.bounds])
    sizes = boxes[:, 2:] - boxes[:, :2]
    span = sizes.max()
    gap = boxes[:, :2].max(axis=0) - boxes[:, 2:].min(axis=0)
    if gap.max() > span * .4 or (sizes.min(axis=0) / sizes.max(axis=0)).min() < .7:
        return None
    features = unit(np.array([a['visual'], b['visual']]))
    if features[0] @ features[1] < .91:
        return None
    x0, y0 = boxes[:, :2].min(axis=0).tolist()
    x1, y1 = boxes[:, 2:].max(axis=0).tolist()
    # Compose the two isolated cutouts at their original relative positions.
    # Running segmentation again could discard one shoe or include neighbors.
    scale = min(1, MAX_SIDE / max(x1 - x0, y1 - y0))
    clean = Image.new('RGBA', (round((x1 - x0) * scale), round((y1 - y0) * scale)))
    for item in (left, right):
        x, y, right_edge, bottom = item.bounds
        size = round((right_edge - x) * scale), round((bottom - y) * scale)
        offset = round((x - x0) * scale), round((y - y0) * scale)
        clean.alpha_composite(item.clean.resize(size, Image.Resampling.LANCZOS), offset)
    piece = tag(clean, model)
    if piece and piece['category'] == 'Shoes':
        return Detection((x0, y0, x1, y1), clean, piece)
    return None


def review(item, image, cutout_only=False):
    left, top, right, bottom = item.bounds
    bounds = dict(left=left / image.width, top=top / image.height,
                  right=right / image.width, bottom=bottom / image.height)
    if cutout_only:
        return dict(piece=item.piece, bounds=bounds)
    crop = image.crop(item.bounds)
    crop.thumbnail((MAX_SIDE, MAX_SIDE), Image.Resampling.LANCZOS)
    if crop.getchannel('A').getextrema()[0] < 255:
        raw = 'data:image/png;base64,' + encode(crop, 'PNG')
    else:
        raw = 'data:image/jpeg;base64,' + encode(crop.convert('RGB'), 'JPEG')
    return dict(piece=item.piece, bounds=bounds, image=raw)


def scan(file):
    image = read_photo(file, 1800)
    if image is None:
        return []
    return scan_pieces(image)


def separated(objects):
    # A print inside a shirt or a motif inside a logo isn't another
    # product. Allow some overlap for padding around the proposed crops.
    for index, ((x0, y0, x1, y1), _, _) in enumerate(objects):
        for (u0, v0, u1, v1), _, _ in objects[:index]:
            width = max(0, min(x1, u1) - max(x0, u0))
            height = max(0, min(y1, v1) - max(y0, v0))
            smaller = min((x1-x0)*(y1-y0), (u1-u0)*(v1-v0))
            if width * height > .35 * smaller:
                return False
    return True


def scan_pieces(image, auto=False):
    if auto:
        # A plain border is evidence for a flat lay. Don't split a rack,
        # room or busy screenshot into unrelated background objects.
        small = np.asarray(image.convert('RGB').resize((96, 96)))
        rim = np.concatenate((small[:2].reshape(-1, 3), small[-2:].reshape(-1, 3),
                              small[:, :2].reshape(-1, 3), small[:, -2:].reshape(-1, 3)))
        if np.ptp(np.percentile(rim, (5, 95), axis=0), axis=0).max() > 36:
            return []
    segmenter = session('u2netp.onnx')
    objects = list(_regions(image, segmenter))
    if not objects or (auto and (len(objects) == 1 or not separated(objects))):
        return []
    model = session('vision.onnx')
    items = []
    for bounds, labels, index in objects:
        crop = image.crop(bounds)
        crop.thumbnail((MAX_SIDE, MAX_SIDE), Image.Resampling.LANCZOS)
        clean = isolate(crop, labels, index, segmenter)
        items.append(Detection(bounds, clean, tag(clean, model)))

    results = []
    while items:
        item = items.pop(0)
        for i, other in enumerate(items):
            pair = shoe_pair(item, other, model)
            if pair:
                item = pair
                items.pop(i)
                break
        if not auto or item.piece:
            results.append(review(item, image, cutout_only=auto))
    return results


if __name__ == '__main__':
    print(json.dumps(scan(sys.stdin.buffer)))
