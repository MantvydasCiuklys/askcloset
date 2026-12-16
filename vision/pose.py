"""Small pose corrections from contour agreement around a moving camera.

A point on a visible outline has unknown depth, but must project inside the
garment in every other view. Fit one similarity transform and a small yaw
correction per camera. The same transform applies to fabric and silhouette.
"""
import math

import numpy as np
from PIL import Image


SIZE = 112
RAYS = 54
DEPTHS = np.linspace(-.5, .5, 47, dtype='float32')[:, None]


def _contours(images):
    masks = np.stack([np.asarray(im.getchannel('A').resize(
        (SIZE, SIZE), Image.Resampling.BILINEAR)) for im in images])
    # Truncated signed distance to the garment in thumbnail pixels. A mild
    # blur suppresses mask stair steps before taking the spatial derivatives.
    field = masks.astype('float32') / 255 - .5
    for _ in range(10):
        buf = np.pad(field, ((0, 0), (1, 1), (1, 1)), mode='edge')
        neighbors = (buf[:, 2:, 1:-1], buf[:, :-2, 1:-1], buf[:, 1:-1, :-2], buf[:, 1:-1, 2:])
        high = np.minimum.reduce(neighbors) + 1
        low = np.maximum.reduce(neighbors) - 1
        field = np.where(field > .47, high, np.where(field < -.47, low, field))
    for axis in (1, 2):
        values = field.swapaxes(axis, 0)
        values[1:-1] = (values[:-2] + 2 * values[1:-1] + values[2:]) * .25
    gy, gx = np.gradient(field, axis=(1, 2))
    rays = []
    for distance, dx, dy in zip(field, gx, gy):
        y, x = np.nonzero((distance >= 0) & (distance < 1.05))
        if not len(y):
            return None
        take = np.linspace(0, len(y), RAYS, endpoint=False, dtype=int)
        y, x = y[take], x[take]
        pixels = distance[y, x]
        rays.append(np.stack((x - pixels * dx[y, x], y - pixels * dy[y, x])))
    points = np.concatenate(rays, axis=1).astype('float32')
    return (field, gx, gy), (points + .5) / SIZE - .5


def _sample(field, x, y):
    # Bilinear interpolation at one candidate 3D point per ray and view.
    u = np.clip((x + .5) * SIZE - .5, 0, SIZE - 1.01)
    v = np.clip((y + .5) * SIZE - .5, 0, SIZE - 1.01)
    col, row = u.astype('int32'), v.astype('int32')
    view = np.arange(len(field))
    a, b = u - col, v - row
    top = (1 - a) * field[view, row, col] + a * field[view, row, col + 1]
    bottom = (1 - a) * field[view, row + 1, col] + a * field[view, row + 1, col + 1]
    return (1 - b) * top + b * bottom


def _depth(field, x, y, dx, dy):
    # Intersect each source ray with the other silhouettes. Streaming views
    # bounds memory, even when a noisy frame has many thousands of edges.
    scores = np.full((len(DEPTHS), len(x)), SIZE, 'float32')
    for i, mask in enumerate(field):
        u = ((x[:, i] + .5 + dx[:, i] * DEPTHS) * SIZE).astype('int32')
        v = ((y[:, i] + .5 + dy[:, i] * DEPTHS) * SIZE).astype('int32')
        values = mask[np.clip(v, 0, SIZE - 1), np.clip(u, 0, SIZE - 1)]
        values[:, i * RAYS:(i + 1) * RAYS] = SIZE
        np.minimum(scores, values, out=scores)
    return DEPTHS[np.argmax(scores - .15 * abs(DEPTHS), axis=0)]


def inclination(views, angles):
    """Estimate the common elevation of a steady orbit and its vertical axis.

    Seen from two cameras, the garment has the same extent along the line
    perpendicular to both viewing directions. In each image this line has
    components (±sin(pitch) sin(half_yaw), cos(half_yaw)). Find the pitch
    for which upper and lower tangents coincide across camera pairs. Work
    directly from the mask edges, without matching fabric patterns.
    """
    n = len(views)
    left, right = np.triu_indices(n, k=1)
    arc = .5 * (angles[right] - angles[left])
    # Nearly opposing views have an ill-conditioned common direction when
    # the camera is level. They are checked separately for turn coverage.
    keep = abs(np.cos(arc)) >= .09
    left, right, arc = left[keep], right[keep], arc[keep]
    if not len(arc):
        return None
    trials = np.radians(np.r_[np.arange(-24, 25, 2), -.25, .25])
    u = np.sin(trials[:, None]) * np.sin(arc)
    v = np.cos(arc)
    scale = np.hypot(u, v)
    dx, dy = u / scale, v / scale
    near = np.zeros_like(dx)
    far = np.zeros_like(dx)
    for i, view in enumerate(views):
        w, h = view.image.size
        # Only the first and last occupied pixel on each row can touch a
        # supporting line. Subsample the silhouette to bound memory.
        image = view.image.getchannel('A').resize((max(2, round(w / 3)), max(2, round(h / 3))))
        mask = np.asarray(image) > 128
        rows = np.flatnonzero(mask.any(axis=1))
        if not len(rows):
            return None
        first = mask[rows].argmax(axis=1) + .5
        last = image.width - mask[rows, ::-1].argmax(axis=1) - .5
        x = np.r_[first, last] * w / image.width + view.position[0] - view.center
        y = np.tile(rows + .5, 2) * h / image.height + view.position[1] - h / 2
        ids = (left == i) | (right == i)
        sign = np.where(left[ids] == i, 1., -1.)
        projection = (dx[:, ids] * sign)[:, :, None] * x + dy[:, ids, None] * y
        near[:, ids] += sign * projection.min(axis=-1)
        far[:, ids] += sign * projection.max(axis=-1)

    center = (near + far) * .5
    # Solve the horizontal origin analytically for each trial before
    # comparing the residuals. Camera translations and stray pixels in
    # one view should not dominate the fit.
    axis = (center * dx).sum(axis=1) / np.maximum(2 * (dx * dx).sum(axis=1), 1e-9)
    height = np.median([v.image.height for v in views])

    def loss(residual):
        return np.log1p((residual / (.009 * height)) ** 2).mean(axis=1)

    score = loss(center - 2 * dx * axis[:, None]) + loss((far - near) * .5)
    best = score.argmin()
    improvement = score[-2:].min() - score[best]
    pitch = trials[best]
    # Fall back to the level solution if inclination is ambiguous. This
    # especially matters for narrow clothing and very thin straps.
    width = max(view.image.width for view in views)
    if (abs(pitch) < math.radians(5) or abs(math.sin(pitch)) * width < .09 * height
            or improvement < max(.65, .25 * score[best])):
        return None
    # A moving camera also needs per-frame distance and roll registration.
    origin = float(axis[best]) if score[best] <= 2.2 else None
    return float(pitch), origin


def _corrections(fields, points, angles, pitch):
    field, gx, gy = fields
    count = len(angles)
    source = np.repeat(np.arange(count), RAYS)
    u, v = points
    # The parameters are horizontal and vertical shift (image widths),
    # fractional scale, roll and yaw (radians). Anchor front and back yaw
    # and penalize abrupt changes between neighboring cameras.
    spread = np.array([.022, .018, .042, .06, .069], dtype='float32')
    eye = np.eye(count)
    laplace = 2 * eye - np.roll(eye, 1, 0) - np.roll(eye, -1, 0)
    prior = np.kron(eye + .4 * laplace, np.diag(.18 * RAYS * (.023 / spread)**2))
    prior[4, 4] += 300
    back = (count // 2) * 5 + 4
    prior[back, back] += 30
    prior[4::5, 4::5] += .1 * RAYS * (laplace.T @ laplace)
    # One shared pitch term keeps the rotation axis vertical. For a
    # level scan lock it to zero instead of explaining mask noise as tilt.
    prior = np.pad(prior, (0, 1))
    prior[-1, -1] = .01 * count * RAYS if pitch else 1.
    dp = 0.
    offset = np.zeros((count, 5), 'float32')
    for _ in range(8 if pitch else 6):
        cp, sp = math.cos(pitch + dp), math.sin(pitch + dp)
        tx, ty, scale, roll, yaw = offset.T
        angle = angles + yaw
        delta = angle - angle[source, None]
        co, si = np.cos(delta), np.sin(delta)
        c, s = np.cos(roll), np.sin(roll)
        x = (1 + scale[source]) * (c[source] * u - s[source] * v) + tx[source]
        y = (1 + scale[source]) * (s[source] * u + c[source] * v) + ty[source]
        # Inverse projection into each target frame as origin + depth * slope.
        c, s = c / (1 + scale), s / (1 + scale)
        projected = cp * cp + sp * sp * co
        dx = co * x[:, None] - (si * sp) * y[:, None] - tx
        dy = (si * sp) * x[:, None] + projected * y[:, None] - ty
        ox, oy = c * dx + s * dy, c * dy - s * dx
        sx, sy = -si * cp, (co - 1) * sp * cp
        ux, uy = c * sx + s * sy, c * sy - s * sx
        z = _depth(field, ox, oy, ux, uy)
        qx, qy = ox + ux * z, oy + uy * z
        distance = _sample(field, qx, qy) / SIZE
        distance[np.arange(len(source)), source] = 1
        # Only penalize points outside the other masks. A robust weight
        # limits the influence of confidently wrong segmentation or motion.
        ray, j = np.where(distance < -.002)
        if not len(ray):
            break
        i = source[ray]
        residual = distance[ray, j]
        weight = np.exp((distance.min(axis=1)[ray] - residual) / .012)
        weight /= 1 + (residual / .045)**2
        # Each residual couples two cameras and the shared inclination.
        a = _sample(gx, qx, qy)[ray, j]
        b = _sample(gy, qx, qy)[ray, j]
        ax, ay = a * c[j] - b * s[j], a * s[j] + b * c[j]
        c0, s0 = co[ray, j], si[ray, j]
        proj = ax * c0 + ay * sp * s0
        row = ay * projected[ray, j] - ax * sp * s0
        h = y[ray] * sp + z[ray, 0] * cp
        turn = ax * (x[ray] * s0 + h * c0) - ay * sp * (x[ray] * c0 - h * s0)
        px, py = qx[ray, j], qy[ray, j]
        jac = np.zeros((len(i), count * 5 + 1))
        if pitch:
            dh = cp * y[ray] - sp * z[ray, 0]
            jac[:, -1] = (-ax * s0 * dh + ay * (cp * (s0 * x[ray] + (c0 - 1) * h)
                            + sp * (c0 - 1) * dh))
        rows, cols = np.arange(len(i))[:, None], np.arange(5)
        jac[rows, 5 * i[:, None] + cols] = np.stack((
            proj, row, proj * u[ray] + row * v[ray], row * u[ray] - proj * v[ray], turn), axis=1)
        jac[rows, 5 * j[:, None] + cols] = np.stack((
            -ax, -ay, -(a * px + b * py) / (1 + scale[j]), a * py - b * px, -turn), axis=1)
        w = jac.T * weight
        rhs = w @ residual + prior @ np.r_[offset.ravel(), dp]
        delta = np.linalg.solve(w @ jac + prior, -rhs)
        step = delta[:-1].reshape(count, 5)
        dp = np.clip(dp + np.clip(delta[-1], -.04, .04), -.14, .14)
        offset += np.clip(.9 * step, -.5 * spread, .5 * spread)
        np.clip(offset, -2.2 * spread, 2.2 * spread, out=offset)
    return offset, pitch + float(dp)


def refine(images, angles, pitch=0.):
    evidence = _contours(images)
    if evidence is None:
        return images, angles, pitch
    try:
        offset, slope = _corrections(*evidence, np.asarray(angles, dtype='float32'), pitch)
    except np.linalg.LinAlgError:
        return images, angles, pitch
    angles2 = np.asarray(angles) + offset[:, 4]
    step = np.degrees(np.diff(np.r_[angles2, angles2[0] + math.tau]))
    if not math.isfinite(slope) or not np.isfinite(offset).all() or step.min() < 5 or step.max() > 46:
        return images, angles, pitch
    aligned = []
    for image, (dx, dy, scale, roll, _) in zip(images, offset):
        c, s = math.cos(roll) / (1 + scale), math.sin(roll) / (1 + scale)
        x = (.5 - c * (.5 + dx) - s * (.5 + dy)) * image.width
        y = (.5 + s * (.5 + dx) - c * (.5 + dy)) * image.height
        aligned.append(image.transform(image.size, Image.Transform.AFFINE, (c, s, x, -s, c, y),
                                       Image.Resampling.BICUBIC))
    return aligned, angles2.tolist(), slope
