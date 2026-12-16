"""A short, consented turn around a single garment. Never persist raw views."""

import base64
import io
import math
import struct
from PIL import Image

from appearance import appearance
from predict import ROOT, describe, encode_cutout, fashion_features, session


def _read_frames(stream):
    reverse = stream.read(1)
    if reverse not in (b'\0', b'\1'):
        raise ValueError('Invalid direction')
    frames = []
    size = None
    for _ in range(17):
        prefix = stream.read(4)
        if len(prefix) != 4:
            raise ValueError('Missing view')
        n = struct.unpack('>I', prefix)[0]
        if n < 128 or n > 512 * 1024:
            raise ValueError('Invalid view size')
        data = stream.read(n)
        if len(data) != n:
            raise ValueError('Truncated view')
        with Image.open(io.BytesIO(data), formats=['JPEG']) as frame:
            # Browser sampling has already applied orientation, removed metadata
            # and bounded resolution. Validate again before decoding.
            if (max(frame.size) > 640 or min(frame.size) < 120 or
                    (size is not None and frame.size != size)):
                raise ValueError('Invalid dimensions')
            size = frame.size
            frames.append(frame.convert('RGBA'))
    if stream.read(1):
        raise ValueError('Unexpected trailing frames')
    return frames, reverse == b'\1'


def _garment(view):
    bounds = view.getchannel('A').point(lambda a: 255 if a >= 60 else 0).getbbox()
    return view.crop(bounds) if bounds else None


def reconstruct(stream):
    # Load these modules only for video requests. Photo-only sessions remain small.
    from turntable import prepare
    from garment_mesh import build_glb

    originals, reverse = _read_frames(stream)
    views, angles, pitch, reason = prepare(originals, reverse=reverse)
    del originals
    if reason or not views:
        return {'reason': reason or 'coverage'}
    front = _garment(views[0])
    if front is None:
        return {'reason': 'subject'}
    try:
        orbit = [-angle for angle in angles] if reverse else angles
        # The inclination estimate uses increasing azimuth. Reversing the
        # orbit reflects depth, so the sign of its vertical shift flips too.
        mesh = build_glb(views, orbit, -pitch if reverse else pitch)
        if len(mesh) > 5 * 1024 * 1024 or not mesh.startswith(b'glTF'):
            raise ValueError('Invalid garment model')
    except ValueError:
        mesh = None

    # Use the same rear features to help name the garment and to recognize
    # it later. Never mix the two views' colors or matching signatures.
    back = rear = None
    if mesh and (ROOT / 'fashion.onnx').is_file():
        index = min(range(len(angles)), key=lambda i: abs(angles[i] - math.pi))
        if abs(angles[index] - math.pi) <= math.pi / 8:
            back = _garment(views[index])
            if back is not None:
                rear = fashion_features(back)
    try:
        labels = describe(front, session('vision.onnx'), rear_features=rear)
        labels.pop('suggestions', None)
        labels.pop('upright', None)
    except ValueError:
        # A reliable silhouette can still be hard to label. Ask the owner.
        labels = None
    result = {'piece': labels, 'photo': encode_cutout(front), 'views': len(views)}
    if not mesh:
        return {**result, 'reason': 'shape'}
    if labels and labels.get('appearance'):
        labels['scanAppearance'] = {'front': labels['appearance']}
        if rear is not None:
            code = appearance(back, rear, session).get('appearance')
            if code:
                labels['scanAppearance']['back'] = code
    return {**result, 'angles': orbit, 'model': base64.b64encode(mesh).decode('ascii')}
