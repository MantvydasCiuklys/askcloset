"""Find separated garments on a plain surface or product page. Keep all photos in memory."""
import base64
import io
import json
import sys
from typing import NamedTuple

import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageFilter

from predict import (border_pixels, cutout, describe, encode_cutout, has_cutout,
                     placement, read_photo, refine_edges, session, solid_color,
                     surface_light, unit, visible_box)

MAX_ITEMS = 6
MAX_SIDE = 560


def foreground(image, segmenter, saliency=None):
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
    if saliency is None:
        saliency = cutout(image.copy(), segmenter).getchannel('A')
    if has_cutout(saliency):
        mask |= np.asarray(saliency.resize(image.size)) > 48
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


def product_panels(preview):
    """Propose subjects on a shop page with flat panels and visible dividers."""
    if min(preview.size) < 64 or has_cutout(preview):
        return None
    gray = preview.convert('L')
    y = np.asarray(gray, dtype='int16')
    # Look for a rule spanning the page, or a sharp boundary between two
    # uniform fills. Don't relax the plain-border test for ordinary photos.
    rule = any((abs(np.diff(values, axis=0)) > 8).mean(axis=1).max() >= .8
               for values in (y, y.T))
    change = abs(y[6:] - y[:-6]) > 9
    if not rule and change.mean(axis=1).max() < .4:
        return None
    spread = ImageChops.subtract(gray.filter(ImageFilter.MaxFilter(5)),
                                 gray.filter(ImageFilter.MinFilter(5)))
    flat = np.asarray(spread) <= 6
    if flat.mean() < .35:
        return None
    if not rule and (change & flat[6:] & flat[:-6]).mean(axis=1).max() < .4:
        return None

    # Different cards, bars and footers can have different background
    # colors. Remove each flat area with a long straight side. This leaves
    # low-texture fabric inside a silhouette attached to the rest of it.
    labels = np.zeros(y.shape, dtype='uint8')
    background = [False]
    fills = components(flat, labels, False, min_area=.004, min_side=6)
    for i, (_, (x0, y0, x1, y1)) in enumerate(fills, 1):
        area = labels[y0:y1, x0:x1] == i
        edge = max(area[:3].mean(), area[-3:].mean(), area[:, :3].mean(), area[:, -3:].mean())
        background.append(edge >= .82)
    if not any(background):
        return None
    # Restore the two-pixel margin used by the local range above and
    # remove hairline borders before finding connected product shapes.
    fill = Image.fromarray(np.asarray(background)[labels]).convert('L')
    return np.asarray(fill.filter(ImageFilter.MaxFilter(7))) == 0


def product_sized(preview, box):
    # Ignore tiny badges, text rows, navigation buttons and narrow rails.
    x0, y0, x1, y1 = box
    w, h = x1 - x0, y1 - y0
    return (min(w, h) >= max(min(preview.size) * .12, max(w, h) * .16) and
            (h >= preview.height * .1 or w <= h * 2))


def plain_border(image):
    small = np.asarray(image.convert('RGB').resize((96, 96)))
    rim = border_pixels(small, 2)
    return np.ptp(np.percentile(rim, (5, 95), axis=0), axis=0).max() <= 36


def supported_group(objects, saliency):
    """Require two distinct, substantial foreground shapes on a busy surface."""
    matches = 0
    for (x0, y0, x1, y1), labels, index in objects:
        if min(x1 - x0, y1 - y0) < min(saliency.size) * .16:
            continue
        mask = saliency.crop((x0, y0, x1, y1)).resize((labels.shape[1], labels.shape[0]))
        foreground = np.asarray(mask) > 96
        region = labels == index
        # A stray edge crossing a large area cannot justify a split.
        if region.mean() > .2 and (foreground & region).sum() > .8 * (foreground | region).sum():
            matches += 1
            if matches == 2:
                return True
    return False


def proposals(image, segmenter, saliency=None, *, auto=False):
    """Return bounded regions and whether they came from a product page."""
    preview = image.copy()
    preview.thumbnail((416, 416))
    mask = product_panels(preview)
    page = mask is not None
    textured = auto and not page and not has_cutout(preview) and not plain_border(image)
    if not page:
        if textured and (saliency is None or not has_cutout(saliency)):
            return [], False
        mask = foreground(preview, segmenter, saliency)
    objects = list(_regions(image, preview, mask, page))
    # A shadow or a wood grain can reach the frame edges on a flat lay.
    # Keep the one-product path unless independently supported shapes agree.
    if textured and not supported_group(objects, saliency):
        return [], False
    return objects, page


def _regions(image, preview, mask, page):
    labels = np.zeros(mask.shape, dtype='uint8')
    transparent = has_cutout(preview)
    objects = components(mask, labels, smooth=not transparent)
    boxes = sorted(((area, box, i) for i, (area, box) in enumerate(objects, 1)
                    if not page or product_sized(preview, box)), reverse=True)[:MAX_ITEMS]
    # Present in approximate reading order, independent of relative piece size.
    def order(item):
        x0, y0, _, y1 = item[1]
        # Products of different heights are often centered in the same row.
        y = (y0 + y1) / 2 if page or transparent else y0
        return int(y * 5 / preview.height), x0
    boxes.sort(key=order)
    for area, (x0, y0, x1, y1), index in boxes:
        horizontal = max(3, (x1 - x0) * .075)
        vertical = max(3, (y1 - y0) * .075)
        if page:
            # Keep nearby captions and page controls out of the model input.
            horizontal, vertical = min(6, horizontal), min(6, vertical)
        elif not transparent and area < .45 * (x1 - x0) * (y1 - y0):
            # A pale shoe on a textured rug may show up as little more
            # than laces and a sole. Let the second pass see its full height.
            if x1 - x0 > 1.6 * (y1 - y0):
                vertical = (x1 - x0) * .28
            elif y1 - y0 > 1.6 * (x1 - x0):
                horizontal = (y1 - y0) * .28
        sx = image.width / preview.width
        sy = image.height / preview.height
        x0, x1 = max(0, round(x0 - horizontal)), min(preview.width, round(x1 + horizontal))
        y0, y1 = max(0, round(y0 - vertical)), min(preview.height, round(y1 + vertical))
        bounds = (round(x0 * sx), round(y0 * sy), round(x1 * sx), round(y1 * sy))
        yield bounds, labels[y0:y1, x0:x1], index


def regions(image, segmenter):
    objects, _ = proposals(image, segmenter)
    for bounds, _, _ in objects:
        yield bounds


def encode(image, fmt):
    output = io.BytesIO()
    image.save(output, format=fmt, quality=90)
    return base64.b64encode(output.getvalue()).decode()


def identify(clean, model, light=None):
    # A single-color swatch can rank highly as a scarf. Leave featureless
    # shapes unselected so they can be labeled manually or discarded.
    sample = np.asarray(clean.resize((96, 96)))
    pixels = sample[sample[:, :, 3] > 200, :3]
    if len(pixels) < 10 or solid_color(pixels):
        return None
    try:
        return {**describe(clean, model, light, suggest_turn=True), 'photo': encode_cutout(clean)}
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


def contrast_matte(crop, region):
    """Avoid a second model pass when the surface and outline agree closely."""
    # Work out whether the crop has a uniform backdrop at preview scale.
    # A sleeve can reach the rim, so allow a small number of outliers.
    rgb = crop.convert('RGB')
    small = np.asarray(rgb.resize((96, 96)), dtype='float32')
    rim = border_pixels(small, 3)
    surface = np.median(rim, axis=0)
    if np.percentile(abs(rim - surface).max(axis=1), 88) >= 15:
        return None

    shape = region.resize((96, 96))
    expected = np.asarray(shape) > 150
    distance = abs(small - surface).max(axis=2)
    if expected.mean() < .08:
        return None
    faint, typical = np.percentile(distance[expected], (12, 50))
    if faint < 60:
        return None
    threshold = np.clip(typical * .45, 30, 95)
    seen = distance > threshold
    uncertain = (distance > threshold * .6) & (distance < threshold * 1.4)
    if uncertain.mean() > .055 or (seen & expected).sum() < .93 * (seen | expected).sum():
        return None
    # A white logo, a neighboring item or a handle enclosing part of the
    # backdrop can disagree away from the boundary. Use the model there.
    interior = np.asarray(shape.filter(ImageFilter.MinFilter(5))) > 150
    exterior = np.asarray(shape.filter(ImageFilter.MaxFilter(5))) < 100
    if (exterior & seen).any():
        return None
    if (interior & ~seen).any():
        # A narrow, open gap between legs or sleeves can disappear in a
        # low-resolution outline. It should connect to the outer surface.
        blocked = Image.fromarray(np.pad(seen.astype('uint8'), 1)).copy()
        ImageDraw.floodfill(blocked, (0, 0), 2)
        if (interior & (np.asarray(blocked)[1:-1, 1:-1] == 0)).any():
            return None

    # Fit the edge directly at the resolution used for the wardrobe image.
    plate = Image.new('RGB', rgb.size, tuple(map(int, surface)))
    r, g, b = ImageChops.difference(rgb, plate).split()
    contrast = ImageChops.lighter(r, ImageChops.lighter(g, b))
    gain = 255 / (.6 * threshold)
    alpha = contrast.point(lambda v: 127 + (v - threshold) * gain)
    return refine_edges(crop, alpha)


def isolate(crop, labels, index, segmenter):
    region = Image.fromarray((labels == index).astype('uint8') * 255)
    if has_cutout(crop):
        # Preserve the source alpha and suppress even disconnected bits of a
        # neighboring piece in the padding around the target.
        limit = region.filter(ImageFilter.MaxFilter(3)).resize(crop.size)
        clean = crop.copy()
        clean.putalpha(ImageChops.darker(limit, crop.getchannel('A')))
        return clean

    clean = crop.copy()
    matte = contrast_matte(crop, region)
    if matte is None:
        clean = cutout(clean, segmenter)
        proposal = region.resize(crop.size)
        # If refinement fails, only use the original region, never the
        # fully opaque rectangle.
        matte = reconcile(clean, proposal) if has_cutout(clean) else proposal
    clean.putalpha(ImageChops.darker(matte, crop.getchannel('A')))
    # Padded rectangles can overlap even when the garments don't. Remove
    # other islands, including their soft edges, while preserving ours.
    neighbors = (labels != 0) & (labels != index)
    if neighbors.any():
        exclude = Image.fromarray(neighbors.astype('uint8') * 255).filter(ImageFilter.MaxFilter(5))
        exclude.paste(0, mask=Image.fromarray(labels == index))
        clean.putalpha(ImageChops.subtract(clean.getchannel('A'), exclude.resize(crop.size)))
    return clean


def tag(clean, model, light=None):
    box = visible_box(clean)
    return identify(clean.crop(box), model, light) if box and has_cutout(clean) else None


def shoe_pair(left, right, model, light=None, *, limit=MAX_SIDE):
    """Only join nearby, similarly sized shoes or earrings with matching visual features."""
    a, b = left.piece, right.piece
    if not a or not b or a['category'] != b['category'] or a['name'] != b['name']:
        return None
    # A single hoop is often labeled as a necklace. Only keep a jewelry
    # pair if the combined silhouette is independently identified as earrings.
    jewelry = a['category'] == 'Accessories' and a['name'].endswith((' earrings', ' necklace'))
    if a['category'] != 'Shoes' and not jewelry:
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
    scale = min(1, limit / max(x1 - x0, y1 - y0))
    clean = Image.new('RGBA', (round((x1 - x0) * scale), round((y1 - y0) * scale)))
    for item in (left, right):
        x, y, right_edge, bottom = item.bounds
        size = round((right_edge - x) * scale), round((bottom - y) * scale)
        offset = round((x - x0) * scale), round((y - y0) * scale)
        clean.alpha_composite(item.clean.resize(size, Image.Resampling.LANCZOS), offset)
    piece = tag(clean, model, light)
    if (piece and piece['category'] == a['category'] and
            (not jewelry or piece['name'].endswith(' earrings'))):
        return Detection((x0, y0, x1, y1), clean, piece)
    return None


def original_placement(item, image):
    """Map the final cutout through its padded proposal back to the full photo."""
    box = visible_box(item.clean)
    if not box:
        return None
    left, top, right, bottom = item.bounds
    width, height = right - left, bottom - top
    local = placement(box, item.clean)
    return placement((left + width * local['left'], top + height * local['top'],
                      left + width * local['right'], top + height * local['bottom']), image)


def review(item, image, cutout_only=False):
    left, top, right, bottom = item.bounds
    bounds = dict(left=left / image.width, top=top / image.height,
                  right=right / image.width, bottom=bottom / image.height)
    result = dict(piece=item.piece, bounds=bounds)
    if item.piece and not has_cutout(image):
        # A long run of foreground touching an *internal* crop edge is a
        # sign that a low-contrast piece may have been clipped. Let the
        # owner inspect it before bulk saving. Tight source crops are OK.
        alpha = np.asarray(item.clean.getchannel('A'))
        if any(inside and (edge > 127).mean() > .15 for inside, edge in (
                (left > 0, alpha[:, 0]), (right < image.width, alpha[:, -1]),
                (top > 0, alpha[0]), (bottom < image.height, alpha[-1]))):
            result['reviewCrop'] = True
    if cutout_only:
        return result
    crop = image.crop(item.bounds)
    crop.thumbnail((MAX_SIDE, MAX_SIDE), Image.Resampling.LANCZOS)
    if crop.getchannel('A').getextrema()[0] < 255:
        # A transparent source may have unmasked RGB behind alpha zero.
        # Remove it for the optional review crop as well as the cutout.
        raw = 'data:image/png;base64,' + encode_cutout(crop)
    else:
        raw = 'data:image/jpeg;base64,' + encode(crop.convert('RGB'), 'JPEG')
    box = visible_box(item.clean)
    return dict(**result, image=raw,
                isolation=placement(box, item.clean) if box and item.piece else None)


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


def supported_regions(objects, saliency):
    """Avoid splitting off a price badge or logo in automatic shopping mode."""
    largest = max(np.count_nonzero(labels == index) for _, labels, index in objects)
    for bounds, labels, index in objects:
        region = labels == index
        # A low-contrast garment may be missing from the first model pass.
        # Ask for supporting evidence only for small satellite regions.
        if region.sum() < largest * .15:
            mask = saliency.crop(bounds).resize((labels.shape[1], labels.shape[0]))
            if (np.asarray(mask)[region] > 80).mean() < .15:
                continue
        yield bounds, labels, index


def includes_page_controls(bounds, saliency):
    """Reframe only when the main subject agrees, but the mask also covers UI."""
    if saliency is None or not has_cutout(saliency):
        return False
    x0, y0, x1, y1 = bounds
    # Match the crop threshold in predict.analyze. Even a small icon can
    # double the final canvas height. Allow for a soft edge near the item.
    margin = round(min(saliency.size) * .03)
    subject = np.asarray(saliency) > 60
    total = subject.sum()
    near = subject[max(0, y0-margin):y1+margin, max(0, x0-margin):x1+margin]
    return .5 * total < near.sum() < total


def scan_pieces(image, auto=False, saliency=None):
    # For a supplied full-frame mask, only load the foreground model if
    # a particular crop actually needs refinement.
    segmenter = None if saliency is not None or has_cutout(image) else session('u2netp.onnx')
    objects, page = proposals(image, segmenter, saliency, auto=auto)
    if not objects:
        return []
    # One clear product plus a separate action bar can confuse both CLIP
    # and the color estimate. Use the tighter crop only on a verified page.
    reframe = auto and page and len(objects) == 1 and includes_page_controls(objects[0][0], saliency)
    if auto and len(objects) > 1 and saliency is not None and has_cutout(saliency):
        objects = list(supported_regions(objects, saliency))
    if auto and not reframe and (len(objects) < 2 or not separated(objects)):
        return []
    model = session('vision.onnx')
    light = surface_light(image)
    items = []
    for bounds, labels, index in objects:
        crop = image.crop(bounds)
        crop.thumbnail((MAX_SIDE, MAX_SIDE), Image.Resampling.LANCZOS)
        clean = isolate(crop, labels, index, segmenter)
        items.append(Detection(bounds, clean, tag(clean, model, light)))

    results = []
    while items:
        item = items.pop(0)
        for i, other in enumerate(items):
            lone_pair = auto and len(objects) == 2
            pair = shoe_pair(item, other, model, light, limit=850 if lone_pair else MAX_SIDE)
            if pair:
                item = pair
                items.pop(i)
                # The combined pair is already classified. Running the
                # whole photo again may drop one shoe or include store UI.
                reframe = lone_pair
                break
        if not auto or item.piece:
            if reframe:
                # A single check still needs the original alignment for
                # lifting or restoring edges in the editor.
                item.piece['isolation'] = original_placement(item, image)
            results.append(review(item, image, cutout_only=auto))
    # A single confident tag in an uncertain group still needs a check
    # against the whole photo.
    if auto and len(results) == 1 and not reframe:
        return []
    return results


if __name__ == '__main__':
    print(json.dumps(scan(sys.stdin.buffer)))
