"""Compact, angle-tolerant matching signatures for isolated garment photos."""
import base64
from functools import lru_cache
from pathlib import Path

import numpy as np
from PIL import Image, ImageOps


@lru_cache(maxsize=1)
def _projection():
    path = Path(__file__).with_name('appearance.npz')
    if not path.is_file():
        return None
    with np.load(path, allow_pickle=False) as data:
        # Dequantize once per worker. Never cache photos or their descriptors.
        projection = data['basis'].astype('float32') * data['scale']
        return (data['mean'], projection,
                data['rotation'].astype('float32'), data['bias'])


def _unit(x):
    return x / max(np.linalg.norm(x), 1e-8)


def _parts(cutout, model):
    # DINOv2-S/14. Combine overall shape with local features weighted toward
    # actual fabric. Blank areas inside a garment shouldn't dominate the result.
    matte = cutout.getchannel('A')
    rgb = Image.new('RGB', cutout.size, 'white')
    rgb.paste(cutout, mask=matte)
    padded = ImageOps.pad(rgb, (224, 224), color='white')
    x = np.asarray(padded) / 255.
    x = (x - [.485, .456, .406]) / [.229, .224, .225]
    tensor = x.transpose(2, 0, 1)[None].astype('float32')
    tokens = model.run(None, {'pixel_values': tensor})[0][0]
    mask = ImageOps.pad(matte, (224, 224), color=0).resize((16, 16))
    weights = np.asarray(mask, dtype='float32').ravel() / 255 + .05
    patch = np.average(tokens[1:], axis=0, weights=weights)
    return np.concatenate((_unit(tokens[0]), _unit(patch)))


def _orientation(parts, general, weights, bias, clockwise=None, half_turn=None):
    def probabilities(shape, scene):
        cues = _unit(np.concatenate((shape, .5 * _unit(np.rint(scene * 512)))))
        logits = weights @ cues + bias
        scores = np.exp(logits - logits.max())
        return scores / scores.sum()

    scores = probabilities(parts, general)
    turn = int(scores.argmax())
    if scores[turn] >= .99:
        return turn or None
    # A sideways top may be obvious even when the neck and hem look
    # similar. Verify a temporary quarter-turn, keeping the original
    # signature and the user's photo untouched. No extra pass on uprights.
    if clockwise is not None and scores[1] + scores[3] >= .97:
        check = probabilities(*clockwise())
        if check[0] >= .99:
            return 1
        if check[2] >= .99:
            return 3
    # A majority vote can request verification but never authorizes a
    # correction. The opposite view must independently be clearly upright.
    if half_turn is not None and scores[2] > .5:
        opposite = half_turn()
        if opposite is not None and probabilities(*opposite)[0] >= .99:
            return 2


def appearance(cutout, fashion, session, *, orient=None, check_view=None, check_half=None):
    projection = _projection()
    if projection is None:
        return {}
    mean, matrix, rotation, bias = projection
    model = session('dino.onnx')
    parts = _parts(cutout, model)
    z = (np.concatenate((parts, fashion)) - mean) @ matrix
    shape = np.clip(np.rint(_unit(z) * 256), -127, 127).astype('int8')

    # Three RGB percentiles preserve print contrast as well as overall color.
    thumb = np.asarray(cutout.resize((72, 72)))
    fg = thumb[thumb[:, :, 3] > 150, :3]
    if len(fg) < 5:
        return {}
    colors = np.rint(np.percentile(fg, (10, 50, 90), axis=0)).astype('uint8')
    code = base64.b64encode(shape.tobytes() + colors.tobytes()).decode('ascii')
    details = {'appearance': 'v1.' + code}
    if orient is not None:
        def clockwise():
            view = cutout.transpose(Image.Transpose.ROTATE_270)
            return _parts(view, model), check_view(view)

        def half_turn():
            view = cutout.transpose(Image.Transpose.ROTATE_180)
            scene = check_half(view)
            if scene is not None:
                return _parts(view, model), scene

        turn = _orientation(parts, orient, rotation, bias, clockwise if check_view else None,
                            half_turn if check_half else None)
        if turn:
            details['upright'] = turn
    return details
