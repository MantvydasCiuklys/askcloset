"""Separate visible garments on a person. Face, hair and body labels are excluded."""
from functools import lru_cache

import numpy as np
import onnxruntime as rt
from PIL import Image, ImageFilter

from scan import components, scan_pieces
from predict import ROOT, analyze, describe, encode_cutout, has_cutout, pixels, read_photo, session

# SegFormer ATR classes. Treat shoes as one wardrobe item. Do not extract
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


@lru_cache(maxsize=1)
def garment_model():
    # Keep weights across requests but release the large attention buffers.
    options = rt.SessionOptions()
    options.intra_op_num_threads = 2
    options.enable_cpu_mem_arena = False
    return rt.InferenceSession(str(ROOT / 'garment.onnx'), options,
                               providers=['CPUExecutionProvider'])


def parse(image):
    rgb = Image.new('RGB', image.size, 'white')
    rgb.paste(image, mask=image.getchannel('A'))
    frame = rgb.resize((384, 384), Image.Resampling.BILINEAR)
    tensor = pixels(frame, [.485, .456, .406], [.229, .224, .225])
    return garment_model().run(None, {'pixel_values': tensor})[0][0]


def is_worn(labels):
    # Product cutouts and flat lays also elicit clothing labels. Require
    # positive evidence that someone is wearing the clothes.
    return (np.isin(labels, BODY).mean() >= .008 and
            ((labels == 11).mean() > .0015 or
             np.isin(labels, (12, 13, 14, 15)).mean() > .018))


def segments(image, logits):
    labels = logits.argmax(axis=0)
    if not is_worn(labels):
        return
    body = np.isin(labels, BODY)
    for indices, categories, default in GROUPS:
        binary = np.isin(labels, indices)
        if binary.mean() < .003:
            continue
        # Interpolate just the boundary margin between these class logits and
        # the strongest competing class. This avoids jagged low-resolution edges.
        other = [i for i in range(len(logits)) if i not in indices]
        margin = logits[list(indices)].max(axis=0) - logits[other].max(axis=0)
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
        alpha = np.asarray(Image.fromarray(margin.astype('float32')).resize(
            image.size, Image.Resampling.BILINEAR))
        mask = Image.fromarray((np.clip(alpha * 3, 0, 1) * 255).astype('uint8'))
        mask = mask.filter(ImageFilter.MedianFilter(3))
        # Never copy pixels for model-predicted face, hair or exposed skin.
        mask.paste(0, mask=Image.fromarray(body).resize(image.size, Image.Resampling.NEAREST))
        box = mask.getbbox()
        if not box:
            continue
        left, top, right, bottom = box
        if min(right-left, bottom-top) < 14:
            continue
        crop = image.crop(box)
        crop.putalpha(Image.fromarray(np.minimum(np.asarray(crop.getchannel('A')),
                                               np.asarray(mask.crop(box)))))
        crop.thumbnail((560, 560), Image.Resampling.LANCZOS)
        bounds = dict(left=left / image.width, top=top / image.height,
                      right=right / image.width, bottom=bottom / image.height)
        yield crop, bounds, categories, default


def extract(image):
    logits = parse(image)
    labels = logits.argmax(axis=0)
    if not is_worn(labels):
        return None

    # A distant subject may occupy very few columns of the 96x96 mask.
    # Refine it at the model's native resolution and map back to the photo.
    frame = image
    x0 = y0 = 0
    y, x = np.nonzero(labels)
    h, w = labels.shape
    if np.ptp(x) < .4 * w and np.ptp(y) > .3 * h:
        dx = (np.ptp(x) + 1) * .25
        dy = (np.ptp(y) + 1) * .125
        left = max(0, int((x.min() - dx) * image.width / w))
        top = max(0, int((y.min() - dy) * image.height / h))
        right = min(image.width, int((x.max() + 1 + dx) * image.width / w))
        bottom = min(image.height, int((y.max() + 1 + dy) * image.height / h))
        zoom = image.crop((left, top, right, bottom))
        refined = parse(zoom)
        if is_worn(refined.argmax(axis=0)):
            logits, frame, x0, y0 = refined, zoom, left, top

    pieces = []
    for crop, bounds, categories, default in segments(frame, logits):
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
        if piece['category'] not in categories:
            piece.update(name=piece['color'] + ' ' + default, category=categories[0], material='')
            piece.pop('buttonFront', None)
        piece.pop('tagSuggestion', None)
        piece['photo'] = encode_cutout(crop)
        pieces.append(dict(bounds=bounds, piece=piece))
        if len(pieces) == 6:
            break
    return pieces


def outfit(file):
    image = read_photo(file, 1200)
    if image is None:
        return []
    return extract(image) or []


def auto_detect(file):
    image = read_photo(file, 1200)
    if image is None:
        raise ValueError('No subject')
    # Transparent product images normally have their background removed already.
    if not has_cutout(image):
        pieces = extract(image)
        if pieces is not None:
            return dict(outfit=pieces)
        # Handle a group photo without asking users to choose a scan mode.
        laid_out = scan_pieces(image, auto=True)
        if len(laid_out) >= 2:
            return dict(outfit=laid_out)
    file.seek(0)
    return analyze(file)
