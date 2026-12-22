"""Decide whether a photo shows a person before trusting body pixels in it."""
import numpy as np
from PIL import Image

from predict import ROOT, kind, pixels, session, visual_features, vocabulary

SIDE = 512
PATCH = 16
PERSON = 1  # COCO class


def scene(image):
    terms = vocabulary(ROOT/'labels.npz')
    if 'context' not in terms:
        return None
    features = visual_features(image, session('vision.onnx'))
    context = terms['context'] @ features
    return terms['kind'] @ features, context[:6].max(), context[6:].max()


def _detect(image):
    """Return the likelihood and pixel box of the clearest person."""
    scale = SIDE / max(image.size)
    size = [max(2 * PATCH, round(side * scale / PATCH) * PATCH) for side in image.size]
    frame = image.resize(size, Image.Resampling.BILINEAR)
    tensor = pixels(frame, [.485, .456, .406], [.229, .224, .225])
    logits, boxes = session('person.onnx').run(['logits', 'pred_boxes'], {'pixel_values': tensor})
    odds = np.exp(logits[0] - logits[0].max(axis=-1, keepdims=True))
    # Ignore a hand or a passer-by at the edge. Neither one may hide the
    # person who wears the clothes.
    large = boxes[0, :, 2] * boxes[0, :, 3] >= .01
    scores = np.where(large, odds[:, PERSON] / odds.sum(axis=-1), 0)
    best = scores.argmax()
    x, y, w, h = boxes[0, best] * np.array([image.width, image.height] * 2)
    return float(scores[best]), (x, y, w, h)


def _leans_person(image, threshold):
    """Compare how much the photo looks like a worn outfit or a product."""
    cues = scene(image.convert('RGBA'))
    # Trust the detector alone if the vocabulary has no scene terms.
    return cues is None or cues[1] - cues[2] > threshold


def shows_person(image, chosen=False):
    """Check an RGB photo. Folded clothes and shoes can resemble a face or limbs.

    Use chosen when the user said that this is a photo of an outfit."""
    score, (x, y, w, h) = _detect(image)
    if score > .97:
        return True
    if score > .5:
        # A garment laid out like a body can also score well. Look closer at
        # just that area. A distant person hardly affects the whole scene.
        box = (max(0, int(x - .58 * w)), max(0, int(y - .58 * h)),
               min(image.width, int(x + .58 * w) + 1), min(image.height, int(y + .58 * h) + 1))
        if min(box[2] - box[0], box[3] - box[1]) >= 24 and _leans_person(image.crop(box), -.014):
            return True
    # Legs without a torso are hard to detect. The scene can reveal them, but
    # it also resembles a flat lay, so use it only on the word of the user.
    return chosen and _leans_person(image, 0)
