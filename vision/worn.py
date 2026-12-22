"""Separate visible garments on a person. Face, hair and body labels are excluded."""
import numpy as np
from PIL import Image, ImageFilter

from scan import components, contrast_matte, scan_pieces
from person import scene as _scene, shows_person
from predict import (analyze, cutout, describe, encode_cutout, has_cutout,
                     kind, pixels, read_photo, session)

# SCHP classes from the ATR dataset. Treat shoes as one wardrobe item. Do not extract
# sunglasses or hats near a face. Each visible garment type gives one mask.
GROUPS = (
    ((4,), ('Tops', 'Outerwear'), 'top'),
    ((7,), ('Dresses',), 'dress'),
    ((5,), ('Bottoms',), 'skirt'),
    ((6,), ('Bottoms',), 'trousers'),
    ((9, 10), ('Shoes',), 'shoes'),
    ((16,), ('Bags',), 'bag'),
    ((17,), ('Accessories',), 'scarf'),
)
BODY = (2, 11, 12, 13, 14, 15)
GRID, CELL = 128, 4


def garment_model():
    return session('clothes.onnx')


def parse(image, *, chosen=False, known=False):
    """Return class scores on a coarse grid with the proportions of the photo.

    Use chosen for a photo of an outfit according to the user, and known if
    an earlier check already found the person."""
    rgb = Image.new('RGB', image.size, 'white')
    rgb.paste(image, mask=image.getchannel('A'))
    # Keep the proportions and align the photo with the cells of the grid.
    cells = [max(1, round(side * GRID / max(rgb.size))) for side in rgb.size]
    left, top = [(GRID - side) // 2 for side in cells]
    frame = Image.new('RGB', (GRID * CELL, GRID * CELL), 'white')
    frame.paste(rgb.resize([side * CELL for side in cells], Image.Resampling.BILINEAR),
                (left * CELL, top * CELL))
    # The model was trained on photos in blue, green, red order.
    tensor = pixels(frame, [.485, .456, .406], [.229, .224, .225])[:, ::-1].copy()
    logits = garment_model().run(['logits'], {'pixel_values': tensor})[0][0]
    # It enlarges its own prediction to the size of the input. Undo that.
    logits = logits.reshape(len(logits), GRID, CELL, GRID, CELL).mean(axis=(2, 4))
    logits = logits[:, top:top + cells[1], left:left + cells[0]]
    # The model only knows photos of people, so it sees limbs in product
    # photos too. Without a person, use the next best class there.
    body = np.isin(logits.argmax(axis=0), BODY).any()
    if body and not known and not shows_person(rgb, chosen):
        logits[list(BODY)] = logits.min() - 1
    return logits


def _certain(logits):
    top = np.partition(logits, -2, axis=0)
    return top[-1] - top[-2] > 2


def is_worn(labels, logits=None):
    # Even a side view or a photo from behind can include a person without
    # much visible skin. Check small but confident groups of body pixels.
    body = np.isin(labels, BODY)
    if body.mean() >= .008 and ((labels == 11).mean() > .0015 or
                               np.isin(labels, (12, 13, 14, 15)).mean() > .018):
        return True
    if logits is None or body.mean() < .002:
        return False
    certain = body & _certain(logits)
    return certain.mean() >= .008 or (certain & (labels == 11)).mean() >= .002


def _possible_person(image, labels):
    # Distant people and rear views can have only a few visible body pixels.
    # Check the surrounding scene before treating them as an isolated product.
    if np.isin(labels, BODY).mean() < .001:
        return False
    cues = _scene(image)
    if cues is None:
        return False
    scores, person, product = cues
    return product < person + .012 and (scores.max() < .28 or scores.max() < person + .005)


def _weak_body(labels, logits):
    body = np.isin(labels, BODY)
    if body.mean() > .08 or (labels == 11).mean() > .01:
        return False
    certain = body & _certain(logits)
    return certain.mean() < .008 and not (certain & (labels == 11)).any()


def _accessory_scene(image):
    cues = _scene(image)
    if cues is None:
        return False
    scores, person, product = cues
    best = list(kind)[scores.argmax()]
    if best != 'sunglasses' and kind[best] != 'Shoes':
        return False
    return scores.max() >= .29 and min(product, scores.max()) > person + .014


def segments(image, logits):
    labels = logits.argmax(axis=0)
    if not is_worn(labels, logits):
        return
    body = Image.fromarray(np.isin(labels, BODY)).resize(image.size, Image.Resampling.NEAREST)
    for indices, categories, default in GROUPS:
        binary = np.isin(labels, indices)
        if binary.mean() < .003:
            continue
        # Interpolate just the boundary margin between these class logits and
        # the strongest competing class. This avoids jagged low-resolution edges.
        other = [i for i in range(len(logits)) if i not in indices]
        margin = logits[list(indices)].max(axis=0) - logits[other].max(axis=0)
        # Compare with the strongest other class before suppressing small
        # islands. The shoe group combines two different labels, so the same
        # margin threshold doesn't have the same meaning for that pair.
        confidence = float(margin[binary].mean()) if len(indices) == 1 else None
        if default == 'shoes':
            # Small handheld objects can resemble footwear. Discard positives
            # high above the hem or ankles when lower-body landmarks exist.
            legs = np.nonzero(np.isin(labels, (5, 6, 7, 12, 13)))[0]
            if len(legs) >= labels.size * .01:
                cutoff = int(np.quantile(legs, .93) - .1 * labels.shape[0])
                margin[:max(0, cutoff)] = -10
                if (margin > 0).mean() < .002:
                    continue
        # Keep separated sleeves, straps and the second shoe. Suppress
        # tiny detached patches before they can inflate the crop bounds.
        islands = np.zeros_like(labels, dtype='uint16')
        sizes = [area for area, _ in components(margin > 0, islands, False,
                                                min_area=0, min_side=1)]
        if not sizes:
            continue
        fraction = .18 if default == 'shoes' else .04
        keep = [i for i, area in enumerate(sizes, 1) if area >= max(4, max(sizes) * fraction)]
        margin[(margin > 0) & ~np.isin(islands, keep)] = -10
        # Retain exact full-frame interpolation, then run the expensive
        # median filter only around this piece. A one-pixel border keeps
        # the 3×3 filter identical at the edges of the original mask.
        alpha = np.asarray(Image.fromarray(margin.astype('float32')).resize(
            image.size, Image.Resampling.BILINEAR))
        mask = Image.fromarray((np.clip(alpha * 1.5, 0, 1) * 255).astype('uint8'))
        box = mask.getbbox()
        if not box:
            continue
        x, y = max(0, box[0] - 1), max(0, box[1] - 1)
        region = (x, y, min(image.width, box[2] + 1), min(image.height, box[3] + 1))
        mask = mask.crop(region).filter(ImageFilter.MedianFilter(3))
        # Never copy pixels for model-predicted face, hair or exposed skin.
        mask.paste(0, mask=body.crop(region))
        box = mask.getbbox()
        if not box:
            continue
        left, top, right, bottom = x + box[0], y + box[1], x + box[2], y + box[3]
        if min(right-left, bottom-top) < 14:
            continue
        crop = image.crop((left, top, right, bottom))
        crop.putalpha(Image.fromarray(np.minimum(np.asarray(crop.getchannel('A')),
                                               np.asarray(mask.crop(box)))))
        crop.thumbnail((560, 560), Image.Resampling.LANCZOS)
        bounds = dict(left=left / image.width, top=top / image.height,
                      right=right / image.width, bottom=bottom / image.height)
        yield crop, bounds, categories, default, confidence


def _subject_box(labels, width, height):
    y, x = np.nonzero(labels)
    if not len(y):
        return None
    h, w = labels.shape
    if np.ptp(x) < .4 * w and np.ptp(y) > .3 * h:
        dx = (np.ptp(x) + 1) * .25
        dy = (np.ptp(y) + 1) * .125
        return (max(0, int((x.min() - dx) * width / w)),
                max(0, int((y.min() - dy) * height / h)),
                min(width, int((x.max() + 1 + dx) * width / w)),
                min(height, int((y.max() + 1 + dy) * height / h)))

    # Wide photos and off-centre subjects also benefit from a second pass
    # when the crop would free up at least a fifth of the model's pixels.
    x0, x1 = x.min() * width / w, (x.max() + 1) * width / w
    y0, y1 = y.min() * height / h, (y.max() + 1) * height / h
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    crop_w = min(max(width, height), max((x1 - x0) * 1.13, (y1 - y0) * 1.12 * .68))
    crop_h = max((y1 - y0) * 1.12, min(height, crop_w))
    left, right = max(0, int(cx - crop_w / 2)), min(width, int(cx + crop_w / 2 + .5))
    top, bottom = max(0, int(cy - crop_h / 2)), min(height, int(cy + crop_h / 2 + .5))
    if (right - left) * (bottom - top) < width * height * .78:
        return left, top, right, bottom
    return None


def extract(image, automatic=False, *, logits=None):
    if logits is None:
        logits = parse(image, chosen=not automatic)
    labels = logits.argmax(axis=0)
    confident = is_worn(labels, logits)
    weak_body = automatic and confident and _weak_body(labels, logits)
    if confident:
        # Only override a weak body mask with independent evidence of an
        # isolated accessory from the whole scene. Otherwise stay cutout-only.
        if weak_body and _accessory_scene(image):
            return None
    elif not _possible_person(image, labels):
        return None

    # Keep any uncertain person photo on this path. If parsing fails, an
    # empty set prompts a manual crop instead of saving the whole photo.
    frame = image
    x0 = y0 = 0
    failed_zoom = False
    box = _subject_box(labels, *image.size)
    if box and min(box[2] - box[0], box[3] - box[1]) >= 24:
        zoom = image.crop(box)
        # Only photos with a person get here.
        refined = parse(zoom, known=True)
        zoom_labels = refined.argmax(axis=0)
        if is_worn(zoom_labels, refined):
            weak_body = weak_body and _weak_body(zoom_labels, refined)
            logits, frame, x0, y0 = refined, zoom, box[0], box[1]
        else:
            failed_zoom = True

    pieces = []
    supported = False
    for crop, bounds, categories, default, confidence in segments(frame, logits):
        if frame is not image:
            for k in ('left', 'right'):
                bounds[k] = (x0 + bounds[k] * frame.width) / image.width
            for k in ('top', 'bottom'):
                bounds[k] = (y0 + bounds[k] * frame.height) / image.height
        try:
            piece = describe(crop, session('vision.onnx'))
        except ValueError:
            continue
        # CLIP sees only a partial silhouette. Use the supported body region
        # if a cropped shoe, for example, was mistaken for a small bag.
        agrees = piece['category'] in categories
        if agrees:
            supported = True
        else:
            piece.update(name=piece['color'] + ' ' + default, category=categories[0], material='')
            piece.pop('buttonFront', None)
            piece.pop('suggestions', None)
            piece.pop('materialEstimated', None)
        piece.pop('tagSuggestion', None)
        piece.pop('upright', None)
        piece['photo'] = encode_cutout(crop)
        region = dict(bounds=bounds, piece=piece)
        # An ambiguous, partial layer can still be a real garment. Keep it
        # available to the user, but don't preselect it for bulk import.
        if confidence is not None and confidence < (2 if agrees else 3):
            region['reviewCrop'] = True
        pieces.append(region)
        if len(pieces) == 6:
            break
    # Rotated products can resemble limbs. Reject a weak parse if every
    # garment role was forced, or if the zoom found no person and all crops
    # need review. Returning [] keeps the full photo off the product path.
    if weak_body and pieces:
        if len(pieces) > 1 and not supported:
            return []
        if failed_zoom and all(region.get('reviewCrop') for region in pieces):
            return []
    return pieces


def outfit(file):
    image = read_photo(file, 1200)
    if image is None:
        return []
    return extract(image) or []


def product_cutout(image, logits):
    if has_cutout(image):
        return image
    clean = image.copy()
    labels = logits.argmax(axis=0)
    if image.getchannel('A').getextrema()[0] == 255 and not np.isin(labels, BODY).any():
        # On an opaque, plain product photo, use the clothing outline we
        # already computed when its edges agree with the surface colors.
        region = Image.fromarray((labels != 0).astype('uint8') * 255)
        matte = contrast_matte(image, region)
        if matte is not None:
            clean.putalpha(matte)
            return clean
    return cutout(clean)


def auto_detect(file):
    image = read_photo(file, 1200)
    if image is None:
        raise ValueError('No subject')
    # A transparent background is not evidence that a person is absent.
    logits = parse(image)
    pieces = extract(image, automatic=True, logits=logits)
    if pieces is not None:
        return dict(outfit=pieces)
    # A transparent outfit board can still contain several products. Use
    # the supplied alpha as the group mask, preserving the original pixels.
    # Other photos share one full-image prediction with the single-item path.
    clean = product_cutout(image, logits)
    laid_out = scan_pieces(image, auto=True, saliency=clean.getchannel('A'))
    if len(laid_out) >= 2:
        return dict(outfit=laid_out)
    if laid_out:  # A single storefront product isolated from page controls.
        return laid_out[0]['piece']
    return analyze(image, prepared=clean)
