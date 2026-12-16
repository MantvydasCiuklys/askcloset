"""Reconstruct a textured, orthographic visual hull from registered garment views."""

import io
import json
import math
import struct
from typing import NamedTuple

import numpy as np
from PIL import Image, ImageFilter

from mesh_simplify import simplify

GRID = 144
MAX_QUADS = 40000
TILE = 512
OPAQUE = 180


class View(NamedTuple):
    image: Image.Image
    angle: float


def _views(cutouts, angles):
    if len(cutouts) != len(angles) or not 8 <= len(cutouts) <= 32:
        raise ValueError('Use at least eight different views around the garment.')
    views = []
    for image, angle in zip(cutouts, angles):
        if (image.mode != 'RGBA' or image.size != cutouts[0].size or
                image.width != image.height or not 64 <= image.width <= 2048):
            raise ValueError('Expected matching square RGBA cutouts.')
        if not math.isfinite(angle):
            raise ValueError('Invalid camera angle.')
        angle = float(angle) % math.tau
        if any(math.cos(v.angle - angle) > .99995 for v in views):
            continue  # The closing view can duplicate the front.
        mask = np.asarray(image.getchannel('A').resize((96, 96))) >= OPAQUE
        # Dropping an almost empty edge-on view could falsely inflate a
        # paper-thin garment to the width of the next oblique view.
        if not .01 < mask.mean() < .9:
            raise ValueError('Keep the garment visible and separate from the background.')
        views.append(View(image, angle))
    orbit = sorted(v.angle for v in views)
    if len(views) < 8 or max(np.diff([*orbit, orbit[0] + math.tau])) > math.pi / 2:
        raise ValueError('Keep the entire garment visible for one full turn.')
    return views


def _distance(image, n):
    """Truncated signed distance, positive inside, in grid cell widths."""
    alpha = image.getchannel('A').resize((n, n), Image.Resampling.BILINEAR)
    field = np.asarray(alpha, dtype=np.float32) / 255 - .5
    # Propagate subpixel alpha crossings just a few cells either side of
    # the contour. A narrow band suffices for interpolating surface points.
    for _ in range(5):
        d = np.pad(field, 1, mode='edge')
        neighbors = [d[2:, 1:-1], d[:-2, 1:-1], d[1:-1, 2:], d[1:-1, :-2]]
        low = np.minimum.reduce(neighbors) + 1
        high = np.maximum.reduce(neighbors) - 1
        field = np.where(field > .48, low, np.where(field < -.48, high, field))
    # Horizontal oversampling gives subpixel precision when yaw varies.
    expanded = Image.fromarray(field).resize((4 * n, n), Image.Resampling.BILINEAR)
    return np.ascontiguousarray(np.asarray(expanded)[::-1].T)


def _narrow_details(views, field):
    """Preserve fine straps and pointed hems that repeat around the orbit.

    Thin strands can be narrower than a voxel. A strict visual hull clips
    them even when most views agree, while expanding the entire mask would
    inflate the rest of the garment. Restrict the extra vote to long runs
    of sparsely occupied rows with very little interior depth.
    """
    n = len(field)
    depth = field.max(axis=(0, 1))
    spans = np.stack([np.asarray(image.getchannel('A').resize(
        (n, n), Image.Resampling.BOX)).sum(axis=1)[::-1] for image, _ in views]) / 255
    typical = np.median(spans, axis=0)
    thin = ((depth < 1.85) & (typical < .174 * typical.max()) &
            (np.mean(spans > .32, axis=0) > .46))
    edges = np.diff(np.r_[False, thin, False].astype(int))
    for start, end in zip(np.flatnonzero(edges == 1), np.flatnonzero(edges == -1)):
        if end - start < 3:
            thin[start:end] = False
    rows = np.flatnonzero(thin)
    if not len(rows):
        return
    axis = (np.arange(n, dtype=np.float32) + .5) / n - .5
    support = np.zeros((n, n, len(rows)), np.float32)
    for image, angle in views:
        matte = image.getchannel('A').resize((2 * n, 2 * n), Image.Resampling.BOX)
        matte = matte.filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.GaussianBlur(1.2))
        mask = np.asarray(matte.resize((4 * n, n), Image.Resampling.BILINEAR))[::-1].T
        col = axis[None, :] * math.cos(angle) - axis[:, None] * math.sin(angle)
        index = np.floor((col + .5) * 4 * n).astype(np.int32)
        evidence = mask[:, rows][np.clip(index, 0, 4 * n - 1)]
        evidence[(index < 0) | (index >= 4 * n)] = 0
        support += evidence
    # Only a two-thirds consensus can restore a missing surface. Keep the
    # original values where the overlap already gives us a confident edge.
    support /= len(views) * 255
    weight = np.clip((1.85 - depth[rows]) / 1.25, 0, 1)
    base = field[:, :, rows]
    field[:, :, rows] = base + np.maximum(0, (support - .67) * 2.75 - base) * weight


def _window_count(mask, radius):
    """Foreground pixels in every clipped square using the summed-area table."""
    width = 2 * radius + 1
    total = np.pad(mask, (radius + 1, radius)).astype(np.int32)
    for axis in (0, 1):
        np.cumsum(total, axis=axis, out=total)
    return (total[width:, width:] + total[:-width, :-width]
            - total[width:, :-width] - total[:-width, width:])


def _inclined_details(views, field, pitch):
    """Recover thin loops from independent views without widening the panel.

    When the camera looks down on a garment its straps no longer project
    to the same row. Test only points near the surface and limit recovery
    to one grid cell. The broad foreground and the thin detail must both
    have support, so a single stray thread cannot grow into a new panel.
    """
    n = len(field)
    ids = np.nonzero((field > -1.65) & (field < .75))
    if not len(ids[0]):
        return
    points = (np.stack((ids[1], ids[2], ids[0]), axis=1).astype(np.float32) + .5) / n - .5
    support = np.zeros(len(points), np.float32)
    fine = np.zeros_like(support)
    side = 2 * n
    for image, angle in views:
        alpha = image.getchannel('A').resize((side, side), Image.Resampling.BOX)
        mask = np.asarray(alpha) > 84
        # Opening the mask identifies broad surfaces. Keep a small search
        # radius around the remaining straps, handles and tapered hems.
        core = _window_count(mask, 4) == 81
        strands = mask & (_window_count(core, 5) == 0)
        near = _window_count(strands, 2) > 0
        detail = Image.fromarray(near.astype('uint8') * 255)
        u, v, _ = _project(points, angle, pitch)
        x = np.clip(((.5 + u) * side).astype(np.int32), 0, side - 1)
        y = np.clip(((.5 - v) * side).astype(np.int32), 0, side - 1)
        support += np.asarray(alpha.filter(ImageFilter.GaussianBlur(1.25)))[y, x]
        fine += np.asarray(detail.filter(ImageFilter.GaussianBlur(1.15)))[y, x]
    base = field[ids]
    score = np.minimum((support / (255 * len(views)) - .42) * 8, (fine / 255 - 1.1) * 1.75)
    field[ids] = base + np.clip(score - base, 0, 1.05)


def _neighborhood(mask):
    """Dilate two grid cells along each axis without a full-volume temporary."""
    for axis in range(3):
        rows = mask.swapaxes(axis, 0)
        for _ in range(2):
            rows[1:-1] |= rows[:-2] | rows[2:]
    return mask


def _remove_hidden(views, field, pitch):
    """Remove unsupported webs where sleeves briefly overlap the body.

    Silhouette intersection can leave a sliver inside a gap that was hidden
    in every input image. Keep thin structures wherever even one source
    image shows the strand outside the projection of the thicker surface.
    """
    solid = _neighborhood(field > 1.9)
    narrow = (field > 0) & ~solid
    if not narrow.any():
        return
    body = (field > 0) & solid
    interior = body.copy()
    for axis in range(3):
        rows = body.swapaxes(axis, 0)
        interior.swapaxes(axis, 0)[1:-1] &= rows[:-2] & rows[2:]
    # Only sample the exterior shell. Project the two point sets together
    # so they share the same elevation and pixel centers.
    detail = np.nonzero(narrow)
    count = len(detail[0])
    surface = np.nonzero(body & ~interior)
    indices = np.concatenate([np.stack(detail, 1), np.stack(surface, 1)])
    n = len(field)
    points = (indices[:, [1, 2, 0]].astype(np.float32) + .5) / n - .5
    side = n * 2
    evidence = np.zeros(count, np.float32)
    for image, angle in views:
        u, v, _ = _project(points, angle, pitch)
        col = np.clip(((.5 + u) * side).astype(np.int32), 0, side - 1)
        row = np.clip(((.5 - v) * side).astype(np.int32), 0, side - 1)
        projected = np.zeros((side, side), bool)
        projected[row[count:], col[count:]] = True
        x, y = col[:count], row[:count]
        clear = _window_count(projected, 1)[y, x] == 0
        mask = image.getchannel('A').resize((side, side), Image.Resampling.BOX)
        evidence += clear * np.asarray(mask)[y, x]
    # Protect the edge and attachment of a visible strap or handle.
    keep = np.zeros_like(narrow)
    keep[detail] = evidence >= 255 * .6
    field[narrow & ~_neighborhood(keep)] = -.65


def _inclined(distance, columns, depth, axis, pitch):
    """Sample vertical camera coordinates as well as horizontal ones.

    The origin and slope vary with depth in the frame. Process a small
    group of slices at a time to keep peak memory close to a level scan.
    """
    n = len(axis)
    side = 4 * n
    image = Image.fromarray(distance).resize((side, side), Image.Resampling.BILINEAR)
    table = np.asarray(image)
    y = .5 + axis * math.cos(pitch)
    shift = depth * math.sin(pitch)
    output = np.empty((n, n, n), dtype=np.float32)
    for start in range(0, n, 16):
        span = slice(start, start + 16)
        v = np.floor((y - shift[span, :, None]) * side).astype(np.int32)
        outside = (v < 0) | (v >= side)
        np.clip(v, 0, side - 1, out=v)
        values = table[columns[span, :, None], v]
        values[outside] = -5
        output[span] = values
    return output


def _hull(views, n, pitch=0.):
    # Store voxels in Z,X,Y order, so a projected vertical line is contiguous.
    axis = (np.arange(n, dtype=np.float32) + .5) / n - .5
    first = np.full((n, n, n), 10, np.float32)
    second = first.copy()
    for image, angle in views:
        c, s = math.cos(angle), math.sin(angle)
        columns = axis[None, :] * c - axis[:, None] * s
        u = np.floor((columns + .5) * 4 * n).astype(np.int32)
        index = np.clip(u, 0, 4 * n - 1)
        distance = _distance(image, n)
        if pitch:
            camera_depth = axis[None, :] * s + axis[:, None] * c
            values = _inclined(distance, index, camera_depth, axis, pitch)
        else:
            values = distance[index]
        values[(u < 0) | (u >= 4 * n)] = -5
        np.minimum(second, np.maximum(first, values), out=second)
        np.minimum(first, values, out=first)
    # A strict intersection cuts holes right through the garment whenever
    # one view is poorly masked. Bound the influence of a lone outlier.
    second += .45 * np.maximum(first - second, -2.0)
    del first, values
    volume = np.count_nonzero(second > 0) / n**3
    if volume < .0015:
        raise ValueError('Too little overlap between the views to recover a solid shape.')
    # Opening the entire volume strips off narrow straps, cuffs and sleeves.
    # Measure cross-section thickness instead. If even the deepest voxel in
    # a horizontal slice is less than two grid cells inside, allow up to a
    # cell of camera registration error. Broad panels keep the measured edge.
    depth = second.max(axis=(0, 1))
    tolerance = .1 + .85 * np.clip((2. - depth) / 1.65, 0, 1)
    # A partial low pass damps silhouette aliasing without breaking the
    # thin connections recovered above. Keep the outside of the grid empty
    # so every surface vertex has a complete neighborhood.
    filtered = second.copy()
    for axis in range(3):
        v = filtered.swapaxes(axis, 0)
        v[1:-1] = (v[:-2] + 2 * v[1:-1] + v[2:]) * .25
    second *= .55
    second += .45 * filtered
    second += tolerance
    # Row-wise strand recovery requires the same world height on every
    # scanline. At an angle the masks have already been sampled in 3D.
    if pitch:
        _inclined_details(views, second, pitch)
    else:
        _narrow_details(views, second)
    _remove_hidden(views, second, pitch)
    for axis in range(3):
        second.swapaxes(axis, 0)[[0, -1]] = -5
    return second


def _reduce(field, n):
    """Trilinearly resample an oversized hull without repeating the carve."""
    coord = (np.arange(n, dtype=np.float32) + .5) * len(field) / n - .5
    index = coord.astype(np.int32)
    frac = (coord - index).astype(np.float32)[:, None, None]
    for axis in range(3):
        v = field.swapaxes(axis, 0)
        smaller = v[index] * (1 - frac) + v[index + 1] * frac
        field = smaller.swapaxes(axis, 0)
    return field


def _resolve_saddles(field):
    # A two-by-two checkerboard would place four faces on the same edge.
    # Break the weaker diagonal contact at sub-voxel precision.
    inside = field > 0
    for _ in range(3):
        changed = False
        for axis in range(3):
            v = inside.swapaxes(axis, 0)
            a, b = v[:, :-1, :-1], v[:, :-1, 1:]
            c, d = v[:, 1:, :-1], v[:, 1:, 1:]
            saddles = (a == d) & (b == c) & (a != b)
            if not saddles.any():
                continue
            i, j, k = np.nonzero(saddles)
            values = field.swapaxes(axis, 0)
            diagonal = a[i, j, k]
            alt = k + diagonal
            k += ~diagonal
            move = values[i, j, k] > values[i, j + 1, alt]
            j += move
            k[move] = alt[move]
            values[i, j, k] = -.05
            v[i, j, k] = False
            changed = True
        if not changed:
            break
    return inside


def _bincount(indices, values, size):
    return np.stack([np.bincount(indices, channel, minlength=size) for channel in values.T],
                    axis=1).astype(np.float32)


def _surface(field):
    """Surface nets. Each cell straddling zero gets one interpolated vertex.
    The four cells around each crossing form a consistently wound quad.
    """
    inside = _resolve_saddles(field)
    n = len(field)
    crossings = [np.stack(np.nonzero(np.diff(inside, axis=k)), axis=1).astype(np.int32)
                 for k in range(3)]
    del inside
    count = sum(map(len, crossings))
    if count > MAX_QUADS:
        return None, count
    if count < 300:
        raise ValueError('Too little surface area for a garment model.')

    axes = np.eye(3, dtype=np.int32)
    faces, hits = [], []
    for k, origin in enumerate(crossings):
        start = field[tuple(origin.T)]
        end = field[tuple((origin + axes[k]).T)]
        t = start / (start - end)
        hits.append(origin.astype(np.float32) + t[:, None] * axes[k])
        a, b = axes[(k + 1) % 3], axes[(k + 2) % 3]
        corners = origin[:, None, :] - np.stack([a + b, b, np.zeros(3, np.int32), a])
        ids = np.ravel_multi_index(tuple(corners.transpose(2, 0, 1)), (n, n, n))
        ids[start <= 0] = ids[start <= 0, ::-1]
        faces.append(ids)

    _, inverse, counts = np.unique(np.concatenate(faces).ravel(), return_inverse=True,
                                   return_counts=True)
    quads = inverse.reshape(-1, 4).astype(np.int32)
    vertices = _bincount(inverse, np.repeat(np.concatenate(hits), 4, axis=0), len(counts))
    vertices /= counts[:, None]
    xyz = (vertices[:, [1, 2, 0]] + .5) / n - .5
    return xyz, quads


def _connected(vertices, faces):
    # Eliminate tiny floating components produced by residual mask noise.
    root = np.arange(len(vertices), dtype=np.int32)
    edges = faces.ravel()
    following = np.roll(faces, -1, axis=1).ravel()
    while True:
        a, b = root[edges], root[following]
        if np.array_equal(a, b):
            break
        np.minimum.at(root, np.maximum(a, b), np.minimum(a, b))
        root = root[root]
    areas = np.bincount(root)
    keep = areas[root] >= max(30, .02 * areas.max())
    if not keep.any() or keep.mean() < .75:
        raise ValueError('The reconstructed garment is too fragmented.')
    remap = np.cumsum(keep, dtype=np.int32) - 1
    return vertices[keep], remap[faces[keep[faces[:, 0]]]]


def _unit(vectors):
    norm = np.linalg.norm(vectors, axis=1, keepdims=True)
    return vectors / np.maximum(norm, 1e-10)


def _smooth(vertices, faces):
    ids = faces.ravel()
    count = np.bincount(ids).astype(np.float32)[:, None]

    def average(values):
        return _bincount(ids, np.repeat(values, 4, axis=0), len(vertices)) / count

    def relax(values):
        return average(values[faces].mean(axis=1))

    # Anchor smoothing to the measured surface to avoid shrinking hems.
    position = vertices
    for _ in range(5):
        position = .14 * vertices + .86 * relax(position)
    points = position[faces]
    normals = np.cross(points[:, 2] - points[:, 0], points[:, 3] - points[:, 1])
    normals = _unit(average(_unit(normals)))
    if np.any(np.linalg.norm(normals, axis=1) < .99):
        raise ValueError('Invalid surface normals.')
    # The more heavily smoothed normals guide texture selection only.
    guide = normals
    for _ in range(5):
        guide = relax(guide)
    return position, normals, guide[faces].mean(axis=1)


def _project(points, angle, pitch):
    """Signed right, up and near coordinates in one camera's basis."""
    x, y, z = points.T
    c, s = math.cos(angle), math.sin(angle)
    u = x * c - z * s
    depth = x * s + z * c
    if not pitch:
        return u, y, depth
    cp, sp = math.cos(pitch), math.sin(pitch)
    return u, y * cp - depth * sp, y * sp + depth * cp


def _cameras(views, vertices, n, pitch=0.):
    # Reject mutually inconsistent silhouettes. A tiny surviving sliver
    # may have thousands of triangles but is a poor match to the recording.
    side = n // 2
    reliable = []
    for view in views:
        x, y, _ = _project(vertices, view.angle, pitch)
        u, v = .5 + x, .5 - y
        row = (v * side).astype(np.int32)
        valid = (u >= 0) & (u < 1) & (v >= 0) & (v < 1)
        projection = np.zeros((side, side), bool)
        projection[row[valid], (u[valid] * side).astype(np.int32)] = True
        target = np.asarray(view.image.getchannel('A').resize((side, side))) > 127
        overlap = (projection & target).sum() / max(1, (projection | target).sum())
        if overlap >= .55:
            reliable.append(view)
    if len(reliable) < .75 * len(views):
        raise ValueError('The shape changes too much during the turn.')

    # Eight principal views give sharp front and back detail without the
    # many seams of using every frame for color. All frames carve the hull.
    cameras = []
    for target in np.arange(8) * (math.tau / 8):
        v = max(reliable, key=lambda view: math.cos(view.angle - target))
        if not any(camera is v for camera in cameras):
            cameras.append(v)
    return cameras


def _labels(vertices, faces, guide, cameras, n, pitch=0.):
    center = vertices[faces].mean(axis=1)
    scores = np.empty((len(faces), len(cameras)), np.float32)
    for i, (image, angle) in enumerate(cameras):
        u, v, depth = _project(center, angle, pitch)
        row = np.clip(((.5 - v) * n).astype(np.int32), 0, n - 1)
        col = np.clip(((.5 + u) * n).astype(np.int32), 0, n - 1)
        # Occlusion test: avoid projecting a foreground sleeve onto the
        # body behind it when another camera sees that surface directly.
        nearest = np.full((n, n), -1, np.float32)
        np.maximum.at(nearest, (row, col), depth)
        behind = (nearest[row, col] - depth) * n
        mask = image.getchannel('A').resize((n, n)).filter(ImageFilter.GaussianBlur(1.3))
        coverage = np.asarray(mask, np.float32)[row, col] / 255
        _, _, facing = _project(guide, angle, pitch)
        scores[:, i] = (facing + .12 * math.cos(angle)**8 + .35 * coverage
                        - .7 * np.clip((behind - 1.8) / 2, 0, 1))
    # Encourage adjacent faces to use the same camera at a projection seam.
    labels = scores.argmax(axis=1)
    for _ in range(3):
        groups = faces * len(cameras) + labels[:, None]
        votes = np.bincount(groups.ravel(), minlength=len(vertices) * len(cameras))
        votes = votes.reshape(-1, len(cameras)).astype(np.float32)[faces].sum(axis=1)
        votes[np.arange(len(faces)), labels] -= 4
        labels = (scores + .24 * votes / np.maximum(votes.sum(axis=1, keepdims=True), 1)).argmax(axis=1)
    return labels


def _tile(image, u, v):
    # Keep only the projected patch plus a narrow filtering margin. Discard
    # all background RGB values before resampling or JPEG encoding, including
    # the hidden color channels of fully transparent pixels.
    patch = np.zeros((64, 64), np.uint8)
    patch[(v * 64).astype(int), (u * 64).astype(int)] = 255
    area = Image.fromarray(patch).filter(ImageFilter.MaxFilter(5))
    raw = np.array(image)
    keep = np.asarray(image.getchannel('A').filter(ImageFilter.MinFilter(3))) >= OPAQUE
    keep &= np.asarray(area.resize(image.size, Image.Resampling.NEAREST)) > 0
    if not keep.any():
        raise ValueError('Insufficient garment detail for the projected surface.')
    raw[~keep] = 0
    raw[keep, 3] = 255
    # A pull-push pyramid fills projection margins with nearby fabric colors.
    tile = Image.fromarray(raw).resize((TILE, TILE), Image.Resampling.LANCZOS)
    levels = [tile]
    while tile.width > 1:
        tile = tile.resize((tile.width // 2, tile.width // 2), Image.Resampling.BOX)
        levels.append(tile)
    fill = levels.pop().convert('RGB')
    for layer in reversed(levels):
        fill = fill.resize(layer.size, Image.Resampling.BILINEAR)
        fill.paste(layer, mask=layer.getchannel('A'))
    return fill


def _texture(vertices, normals, faces, labels, cameras, pitch=0.):
    # Duplicate only vertices shared by different UV charts.
    pairs = labels[:, None] * len(vertices) + faces
    keys, remap = np.unique(pairs.ravel(), return_inverse=True)
    chart, ids = np.divmod(keys, len(vertices))
    if len(ids) >= 65535:
        raise ValueError('Too many texture seams to make a compact model.')
    atlas = Image.new('RGB', (4 * TILE, 2 * TILE))
    uv = np.empty((len(ids), 2), np.float32)
    for i, (image, angle) in enumerate(cameras):
        pick = chart == i
        if not pick.any():
            continue
        tx, ty = i % 4, i // 4
        x, y, _ = _project(vertices[ids[pick]], angle, pitch)
        u = np.clip(.5 + x, .005, .995)
        v = np.clip(.5 - y, .005, .995)
        atlas.paste(_tile(image, u, v), (tx * TILE, ty * TILE))
        uv[pick, 0] = (tx + u) / 4
        uv[pick, 1] = (ty + v) / 2

    # Favor the shorter diagonal for less distortion in nonplanar quads.
    points = vertices[faces]
    swap = (((points[:, 0] - points[:, 2])**2).sum(axis=1) >
            ((points[:, 1] - points[:, 3])**2).sum(axis=1))
    quads = remap.reshape(-1, 4)
    quads[swap] = np.roll(quads[swap], 1, axis=1)
    triangles = quads[:, [0, 1, 2, 0, 2, 3]].astype('<u2')
    low, high = vertices.min(axis=0), vertices.max(axis=0)
    extent = high - low
    if extent.min() < .018 or extent[1] < .15:
        raise ValueError('Insufficient depth or height to reconstruct the garment.')
    centered = (vertices[ids] - (low + high) / 2) / extent.max()
    return (*simplify(centered, normals[ids], uv, triangles, ids), atlas)


def _encode(vertices, normals, uv, indices, atlas):
    data = bytearray()
    views = []

    def store(chunk, target=None):
        data.extend(bytes(-len(data) % 4))
        view = dict(buffer=0, byteLength=len(chunk), byteOffset=len(data))
        if target:
            view['target'] = target
        views.append(view)
        data.extend(chunk)
        return len(views) - 1

    accessors = []
    for values, kind in [(vertices, 'VEC3'), (normals, 'VEC3'), (uv, 'VEC2')]:
        view = store(values.astype('<f4', copy=False).tobytes(), 34962)
        accessors.append(dict(bufferView=view, componentType=5126, count=len(values), type=kind))
    accessors[0].update(min=vertices.min(axis=0).tolist(), max=vertices.max(axis=0).tolist())
    accessors.append(dict(bufferView=store(indices.tobytes(), 34963), componentType=5123,
                          count=indices.size, type='SCALAR'))
    for quality in (92, 82, 70):
        jpeg = io.BytesIO()
        atlas.save(jpeg, 'JPEG', quality=quality)
        if len(data) + jpeg.tell() < 2990000:
            break
    image = store(jpeg.getvalue())
    material = dict(pbrMetallicRoughness=dict(baseColorTexture=dict(index=0),
                                               metallicFactor=0, roughnessFactor=.95))
    primitive = dict(attributes=dict(POSITION=0, NORMAL=1, TEXCOORD_0=2), indices=3, material=0, mode=4)
    scene = dict(
        asset=dict(version='2.0', generator='Ask Closet'), scene=0,
        scenes=[dict(nodes=[0])], nodes=[dict(mesh=0)], meshes=[dict(primitives=[primitive])],
        materials=[material], textures=[dict(sampler=0, source=0)],
        samplers=[dict(wrapS=33071, wrapT=33071, minFilter=9729, magFilter=9729)],
        images=[dict(bufferView=image, mimeType='image/jpeg')],
        accessors=accessors, bufferViews=views, buffers=[dict(byteLength=len(data))])
    manifest = json.dumps(scene, separators=(',', ':'), allow_nan=False).encode()
    manifest += b' ' * (-len(manifest) % 4)
    data.extend(bytes(-len(data) % 4))
    total = 28 + len(manifest) + len(data)
    if total >= 5000000:
        raise ValueError('The 3D preview is too large.')
    return b''.join([struct.pack('<4sIII4s', b'glTF', 2, total, len(manifest), b'JSON'),
                     manifest, struct.pack('<I4s', len(data), b'BIN\0'), data])


def build_glb(cutouts, angles, pitch=0.):
    """Build a self-contained glTF 2.0 binary, +Y up, +Z front, centered at origin.

    Inputs are registered square RGBA images and corresponding camera angles
    in radians. A positive angle moves the camera from +Z toward +X.
    A positive pitch looks down at the subject from above.
    """
    if not math.isfinite(pitch) or abs(pitch) > math.pi / 4:
        raise ValueError('Keep the camera near the middle of the item.')
    views = _views(cutouts, angles)
    n = GRID
    field = _hull(views, n, pitch)
    while n >= 48:
        vertices, faces = _surface(field)
        if vertices is not None:
            break
        n = int(n * math.sqrt(MAX_QUADS / faces) * .96)
        field = _reduce(field, n)
    else:
        raise ValueError('The silhouettes are too noisy to reconstruct.')
    vertices, faces = _connected(vertices, faces)
    vertices, normals, guide = _smooth(vertices, faces)
    cameras = _cameras(views, vertices, n, pitch)
    labels = _labels(vertices, faces, guide, cameras, n, pitch)
    return _encode(*_texture(vertices, normals, faces, labels, cameras, pitch))
