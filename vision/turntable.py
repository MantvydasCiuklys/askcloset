"""Register an orbit around one unworn garment for orthographic reconstruction."""
import math
from typing import NamedTuple

import numpy as np
from PIL import Image, ImageChops, ImageFilter

import backdrop
from predict import cutout, describe, has_cutout, refine_edges, session
from scan import components
from worn import is_worn, parse


SIZE = 512
INTERVALS = 16


class _Reject(Exception):
    """A capture the user can correct by retaking the video."""


class _View(NamedTuple):
    image: Image.Image
    center: float
    width: float
    position: tuple
    slope: float = 0.


def _contrast_matte(frame):
    """Fast segmentation for a single high-contrast item on a plain surface."""
    if has_cutout(frame):
        return None
    rgb = frame.convert('RGB')
    small = np.asarray(rgb.resize((96, 96)), dtype='float32')
    rim = np.concatenate((small[:4].reshape(-1, 3), small[-4:].reshape(-1, 3),
                          small[:, :4].reshape(-1, 3), small[:, -4:].reshape(-1, 3)))
    base = np.median(rim, axis=0)
    spread = np.percentile(abs(rim - base).max(axis=1), 92)
    if spread > 15:
        return None
    distance = abs(small - base).max(axis=2)
    subject = distance[distance > 50]
    if len(subject) < distance.size * .005:
        return None
    # Very slim profiles have more downsampled edge pixels than broad views.
    contrast = np.percentile(subject, 25 if len(subject) < distance.size * .03 else 15)
    if contrast < 80:
        # A pale fabric can have a bright body and much darker folds. Only
        # use the narrower ramp with a particularly uniform background.
        if spread > 9 or np.percentile(subject, 80) < 92:
            return None
        threshold, slope = 20, 16
    else:
        threshold, slope = np.clip(contrast * .41, 39, 80), 5
    plate = Image.new('RGB', rgb.size, tuple(base.astype(int)))
    r, g, b = ImageChops.difference(rgb, plate).split()
    matte = ImageChops.lighter(r, ImageChops.lighter(g, b))
    return refine_edges(frame, matte.point(lambda value: (value - threshold) * slope + 127))


def _overlap(a, b):
    return (a & b).sum() / max(1, (a | b).sum())


def _neural_cutout(frame, index, views):
    clean = cutout(frame.copy())
    if has_cutout(clean) or not 2 <= index % 8 <= 6:
        return clean
    # Edge-on fabric can occupy less than the photo model's 1.5% minimum.
    # Give a narrow profile a second pass around the observed rotation axis.
    axis = (views[0].position[0] + views[8].position[0]) / 2
    radius = round(frame.width * .18)
    left = max(0, min(round(axis) - radius, frame.width - 2 * radius))
    strip = cutout(frame.crop((left, 0, left + 2 * radius, frame.height)))
    alpha = strip.getchannel('A')
    bounds = alpha.point(lambda a: 255 if a > 120 else 0).getbbox()
    if bounds and bounds[0] >= 2 and bounds[2] <= strip.width - 2:
        matte = Image.new('L', frame.size)
        matte.paste(alpha, (left, 0))
        clean.putalpha(matte)
    return clean


def _single_view(clean):
    """Keep the main connected silhouette and remove thin overhead supports."""
    if not has_cutout(clean):
        raise _Reject('subject')
    matte = clean.getchannel('A')
    # Work at low resolution for component labeling, retaining the original
    # alpha at the silhouette edges when restoring the selected region.
    small = matte.copy()
    small.thumbnail((192, 192))
    # A strap just one pixel wide may cover only a fraction of a downsampled
    # pixel. Use a softer threshold for connectivity than for the crop.
    # Grow only the mask used to find connected components, never the
    # texture or its outline. This bridges a weak pixel on a narrow strap.
    field = np.asarray(small.filter(ImageFilter.MaxFilter(3))) > 24
    labels = np.zeros_like(field, dtype='uint16')
    groups = sorted(((area, index) for index, (area, _) in enumerate(
        components(field, labels, False, min_area=.002, min_side=2), 1)), reverse=True)
    if not groups:
        raise _Reject('framing')
    if len(groups) > 1 and groups[1][0] > .25 * groups[0][0]:
        raise _Reject('multiple')
    selected = Image.fromarray((labels == groups[0][1]).astype('uint8') * 255)
    keep = selected.filter(ImageFilter.MaxFilter(5)).resize(clean.size)
    matte = ImageChops.darker(matte, keep)
    solid = np.asarray(matte) > 120
    counts = solid.sum(axis=1)
    start = np.argmax(solid, axis=1)
    end = clean.width - np.argmax(solid[:, ::-1], axis=1)
    # A wire above a hanger should not set the clothing height. Two thin
    # straps can have equally few pixels but extend across a wider span.
    broad = counts >= max(4, min(.12 * counts.max(), .028 * clean.height))
    straps = (counts >= 4) & (end - start > max(14, .22 * counts.max()))
    rows = np.flatnonzero(broad | straps)
    if not len(rows):
        raise _Reject('framing')
    top, bottom = int(rows[0]), int(rows[-1] + 1)
    # Keep short tapered tips and uneven hems, but leave a straight wire
    # above the shoulders out even when just a few pixels are visible.
    edge = np.flatnonzero(counts >= 2)
    tip = counts[edge[0]:top]
    if len(tip) <= .015 * clean.height and (len(tip) < 3 or np.ptp(tip) >= 2):
        top = int(edge[0])
    # Two straps can overlap almost perfectly in profile. Keep a longer
    # narrow section if it splits or sits off the central hanger axis.
    tip_rows = np.flatnonzero(counts[:top])
    if len(tip_rows) and top - tip_rows[0] <= .14 * clean.height:
        gaps = end[tip_rows] - start[tip_rows] - counts[tip_rows]
        midpoint = (start[tip_rows] + end[tip_rows]) / 2
        torso = rows[(rows >= top) & (counts[rows] > .4 * counts.max())]
        center = np.median((start[torso] + end[torso]) / 2)
        if (gaps >= 2).mean() >= .25 or abs(np.median(midpoint) - center) > .085 * counts.max():
            top = int(tip_rows[0])
    # A diagonal hem tapers gradually to a point. Trimming all low-area
    # rows would change its apparent height as the garment turns.
    last = np.flatnonzero(counts)[-1] + 1
    tail = counts[bottom:last]
    section = max(3, len(tail) // 4)
    if (len(tail) <= .025 * clean.height or
            (len(tail) <= .17 * clean.height and np.mean(tail > 0) > .75 and
             np.mean(tail[:section]) > np.mean(tail[-section:]) + 1)):
        bottom = int(last)
    height = bottom - top
    band = solid[top:bottom]
    cols = np.flatnonzero(band.any(axis=0))
    left, right = int(cols[0]), int(cols[-1] + 1)
    if min(left, top, clean.width - right, clean.height - bottom) < 2:
        raise _Reject('clipped')
    if height < max(64, min(clean.size) * .32):
        raise _Reject('distant')
    if right - left < 6:
        raise _Reject('framing')
    # Fit the middle of the garment, away from moving straps and hems.
    start, end = start[top:bottom], end[top:bottom]
    y = np.arange(height) + .5 - height / 2
    body = (abs(y) <= .35 * height) & (counts[top:bottom] > .12 * counts.max())
    center, slope = (left + right) / 2, 0.
    if body.sum() > .4 * height:
        line = np.column_stack((np.ones(height), y))
        center, slope = np.linalg.lstsq(line[body], (start[body] + end[body]) / 2, rcond=None)[0]
    width = np.percentile((end - start)[counts[top:bottom] >= 3], 95)
    clean.putalpha(matte)
    return _View(clean.crop((left, top, right, bottom)), center - left, width / height,
                 (center, (top + bottom) / 2), slope)


def _check_backdrop(frame, clean, profile):
    """Compare the backdrop estimate with the neural mask at a key view."""
    trial = _contrast_matte(frame)
    if trial is None:
        return False, None
    matte = clean.getchannel('A')
    score = _overlap(np.asarray(trial) > 127, np.asarray(matte) > 127)
    if score > .975:
        return True, None
    if not profile or score <= .95:
        return False, None
    # The neural mask can fill an open sleeve with fabric. Only consider
    # gaps well inside the outline, pending a match in the opposite view.
    inside = matte.resize((96, 96)).filter(ImageFilter.MinFilter(3))
    hole = (np.asarray(inside) > 200) & (np.asarray(trial.resize((96, 96))) < 64)
    if hole.sum() < 5:
        return False, None
    candidate = frame.copy()
    candidate.putalpha(trial)
    return True, (hole, candidate)


def _segment(frames):
    views = [None] * len(frames)
    use_contrast, garment = True, False
    openings = []
    anchors = []
    # Trust background subtraction only after checking it against the neural
    # masks on the front, back and both sides of this particular video.
    for i in (0, 8, 4, 12):
        frame = frames[i]
        if i in (0, 8):
            labels = parse(frame).argmax(axis=0)
            if is_worn(labels):
                raise _Reject('subject')
            garment |= np.isin(labels, (4, 5, 6, 7, 9, 10, 16, 17)).mean() > .025
        clean = _neural_cutout(frame, i, views)
        anchors.append((frame, clean.getchannel('A')))
        if use_contrast:
            use_contrast, opening = _check_backdrop(frame, clean, i in (4, 12))
            if opening is not None:
                openings.append(opening)
        views[i] = _single_view(clean)
    if use_contrast and openings:
        use_contrast = len(openings) == 2 and _overlap(openings[0][0], openings[1][0][:, ::-1]) > .5
        if use_contrast:
            try:
                views[4], views[12] = [_single_view(candidate) for _, candidate in openings]
            except _Reject:
                use_contrast = False
    if not garment:
        # A confidently classified bag or unusual garment may be missing from
        # the body parser. Avoid accepting an arbitrary object on a turntable.
        try:
            describe(views[0].image, session('vision.onnx'), match=False)
        except ValueError:
            raise _Reject('subject') from None
    # A smooth lighting gradient can defeat the single-color estimate.
    # Calibrate against this turn only. Missing views fall back to inference.
    wall = {} if use_contrast else backdrop.calibrated_masks(frames, anchors)
    for i, frame in enumerate(frames):
        if views[i] is not None:
            continue
        matte = _contrast_matte(frame) if use_contrast else wall.get(i)
        if matte is not None:
            clean = frame.copy()
            clean.putalpha(matte)
            try:
                views[i] = _single_view(clean)
                continue
            except _Reject:
                # The background may change abruptly during a handheld orbit.
                pass
        views[i] = _single_view(_neural_cutout(frame, i, views))
    return views


def _fixed_camera(views):
    """Use one origin and scale for a steady camera watching a rotating item."""
    x, y = np.asarray([v.position for v in views]).T
    widths, heights = np.asarray([v.image.size for v in views]).T
    height = np.median(heights)
    # Asymmetric shoulders move the box center during rotation. Across
    # opposing views those shifts cancel when the camera is stationary.
    midpoints = (x[:8] + x[8:16]) / 2
    if (np.ptp(heights) > .02 * height or np.ptp(y) > .01 * height or
            np.ptp(x) > .18 * height or np.ptp(midpoints) > .01 * height or
            np.max(abs(widths[:8] - widths[8:16])) > .02 * height):
        return None
    return _common_scale(views, float(np.median(midpoints)))


def _common_scale(views, axis):
    y = np.array([v.position[1] for v in views])
    heights = np.array([v.image.height for v in views])
    top = int(np.min(y - heights / 2))
    bottom = int(np.max(y + heights / 2))
    fixed = []
    for v in views:
        image = Image.new('RGBA', (v.image.width, bottom - top))
        image.paste(v.image, (0, round(v.position[1] - v.image.height / 2) - top))
        fixed.append(v._replace(image=image, center=v.center + axis - v.position[0]))
    return fixed


def _registered(views, angles=None):
    roll = np.zeros(len(views))
    if angles is not None:
        # A garment's natural lean projects as a sine and cosine of yaw.
        # Preserve that shape and remove only small handheld deviations.
        slopes = np.array([v.slope for v in views])
        basis = np.column_stack((np.cos(angles), np.sin(angles), np.ones(len(angles))))
        lean = np.linalg.lstsq(basis[:-1], slopes[:-1], rcond=None)[0]
        roll = .8 * (slopes - basis @ lean)
        # Wide sleeves can skew the fitted line. Limit the entire correction
        # to about three degrees while keeping the motion smooth.
        roll /= max(1., np.max(abs(roll)) / .05)
    # Normalize camera distance by object height only. Normalizing widths in
    # each frame would turn a thin side view into a second front view.
    reach = max(max(v.center, v.image.width - v.center) / v.image.height for v in views)
    height = round(SIZE * min(.85, .46 / reach))
    # A rotation axis far outside the garment leaves too few pixels to
    # reconstruct. Return the same actionable framing advice as at capture.
    if height < SIZE * .10:
        raise _Reject('framing')
    result = []
    for view, tilt in zip(views, roll):
        if abs(tilt) > .003:
            # Apply distance, roll and translation in one interpolation.
            scale = view.image.height / height
            c, s = scale * math.cos(tilt), scale * math.sin(tilt)
            x = view.center - SIZE / 2 * (c + s)
            y = view.image.height / 2 - SIZE / 2 * (c - s)
            result.append(view.image.transform((SIZE, SIZE), Image.Transform.AFFINE,
                                               (c, s, x, -s, c, y), Image.Resampling.BICUBIC))
            continue
        width = round(view.image.width * height / view.image.height)
        scaled = view.image.resize((width, height), Image.Resampling.LANCZOS)
        x = round(SIZE / 2 - view.center * height / view.image.height)
        canvas = Image.new('RGBA', (SIZE, SIZE))
        canvas.alpha_composite(scaled, (x, (SIZE - height) // 2))
        result.append(canvas)
    return result


def _profile(widths, start):
    """Find a side view between frames by fitting the local squared widths."""
    index = start + int(np.argmin(widths[start:start + 5]))
    a, b, c = np.square(widths[index - 1:index + 2])
    curvature = a + c - 2 * b
    offset = np.clip((a - c) / (2 * curvature), -.5, .5) if curvature > .01 else 0
    return index + float(offset) if abs(offset) > .12 else float(index)


def _fit_rotation(widths, initial):
    """Estimate uneven camera speed from a half-turn periodic width profile."""
    # Squared projection width is sinusoidal for an ellipse. A second
    # harmonic allows boxier sleeves. Penalize rapid changes of speed so
    # that a fold or a bad edge cannot masquerade as camera movement.
    unit = np.eye(len(widths))
    speed = np.diff(unit, axis=0)
    acceleration = np.diff(speed, axis=0)
    penalty = .03 * (speed.T @ speed) + .24 * (acceleration.T @ acceleration)
    phase = initial.copy()
    for _ in range(4):
        basis = np.stack((np.ones_like(phase), np.cos(2 * phase), np.cos(4 * phase)), axis=1)
        params = np.linalg.lstsq(basis, widths**2, rcond=None)[0]
        residual = widths**2 - basis @ params
        slope = -2 * params[1] * np.sin(2 * phase) - 4 * params[2] * np.sin(4 * phase)
        # Gauss-Newton step with both front views fixed.
        lhs = np.diag(slope**2 + .03) + penalty
        rhs = slope * residual - .03 * (phase - initial) - penalty @ phase
        step = np.linalg.solve(lhs[1:-1, 1:-1], rhs[1:-1])
        phase[1:-1] += np.clip(step, -.12, .12)
    increments = np.degrees(np.diff(phase))
    if increments.min() < 5 or increments.max() > 46 or np.max(abs(residual)) > .3:
        raise _Reject('motion')
    even = np.linspace(0, math.tau, len(widths))
    return even if np.max(abs(phase - even)) < math.radians(2) else phase


def _angles(views):
    widths = np.array([view.width for view in views])
    widths /= (widths[0] + widths[-1]) / 2
    if np.ptp(widths) < .18:
        raise _Reject('motion')
    # Front and back are broad and each half-orbit crosses a narrower side.
    # A pan or a half turn has no second dip in normalized width.
    first, second = _profile(widths, 2), _profile(widths, 10)
    back = widths[6:11].max()
    sides = widths[[round(first), round(second)]]
    # A hold followed by a large jump can skip a profile. For an ellipse
    # half the maximum 46° step off-axis adds at most sin²(23°) ≈ .15 to
    # squared width. Flared hems can still be quite wide in profile.
    # Require a distinct dip and agreement on both sides of the orbit.
    if (abs(widths[0] - widths[-1]) > .23 or abs(back - 1) > .28 or
            sides.max() > .865 * min(1., back) or np.ptp(sides) > .32 or np.ptp(sides**2) > .20):
        raise _Reject('coverage')
    if (first < 2.2 or second > 13.8 or not 5.5 < second - first < 10.5 or
            np.abs(np.diff(widths)).max() > .64 or
            np.abs(np.diff(widths)).sum() > 5.5 * np.ptp(widths)):
        raise _Reject('motion')
    phase = np.interp(np.arange(INTERVALS + 1), [0, first, second, INTERVALS],
                      [0, .5, 1.5, 2]) * math.pi
    return _fit_rotation(widths, phase)


def _reversed_fabric(thumbnails, angles):
    """Detect a second pass over the front in the opposite direction."""
    # Compare fabric motion either side of the front and back. Use fitted
    # angles so different speeds on the two passes still line up.
    offsets = np.array([math.pi / 8, math.pi / 4])
    targets = np.array([offsets, math.tau - offsets, math.pi + offsets, math.pi - offsets])
    samples = thumbnails[np.argmin(abs(targets[..., None] - angles), axis=-1)]
    interior = (samples[..., 3] > 245).all(axis=0)
    light = samples[..., :3].mean(axis=-1)
    changes = light[::2] - light[1::2]

    # A symmetric silhouette or rolling camera can produce a reversal at
    # the edges. Require horizontal detail inside the fabric itself.
    valid = interior[..., 2:] & interior[..., :-2]
    if valid.mean() < .1:
        return False
    texture = (changes[..., 2:] - changes[..., :-2])[:, valid]
    if np.mean(texture**2) < 6**2:
        return False

    # Remove exposure changes from each pair before checking whether the
    # two sweeps cancel. Identical details moving forward remain valid.
    count = interior.sum(axis=(-2, -1), keepdims=True)
    means = (changes * interior).sum(axis=(-2, -1), keepdims=True) / np.maximum(count, 1)
    front, back = (changes - means) * interior
    return 2 * np.sum(front * back) < -.45 * np.sum(front**2 + back**2)


def _check_motion(views, frame_size, angles):
    heights = np.array([v.image.height for v in views])
    positions = np.asarray([v.position for v in views]) / frame_size
    if (heights.max() > 1.65 * heights.min() or
            np.abs(np.diff(np.log(heights))).max() > .28 or
            np.abs(np.diff(positions, axis=0)).max() > .27):
        raise _Reject('motion')
    # A half turn played backward has the right width changes. Compare the
    # actual fabric and silhouette in normalized crops to catch retracing.
    thumbnails = np.stack([np.asarray(v.image.resize((48, 48)), dtype='float32') for v in views])
    thumbnails[:, :, :, :3] *= thumbnails[:, :, :, 3:] / 255

    def difference(a, b):
        return np.mean(abs(a - b), axis=(-3, -2, -1))

    adjacent = difference(thumbnails[:-1], thumbnails[1:])
    if adjacent.mean() < 1 or (adjacent < .8).sum() > 1:
        raise _Reject('motion')
    # A retraced or repeated half turn can play at different speeds. Check
    # whether each half already contains close matches for the other half.
    def half_distance(frames):
        distances = difference(frames[1:8, None], frames[None, 9:16])
        return (distances.min(axis=0).mean() + distances.min(axis=1).mean()) / 2

    if half_distance(thumbnails) < .65 * adjacent.mean():
        raise _Reject('coverage')
    # Moving from the front to each side and back also produces two dips,
    # but never reveals the back of the piece.
    def front_only(frames):
        first = difference(frames[1:4], frames[7:4:-1]).mean()
        second = difference(frames[9:12], frames[15:12:-1]).mean()
        return max(first, second)

    if front_only(thumbnails) < .25 * adjacent.mean() or _reversed_fabric(thumbnails, angles):
        raise _Reject('coverage')
    if difference(thumbnails[:1], thumbnails[-1:])[0] > max(38, adjacent.mean() * 2.5):
        raise _Reject('coverage')

    # Automatic exposure and white balance can disguise a retraced path.
    # Remove only modest per-channel drift and require a much closer match
    # here, since the two sides of a plain garment can be very similar.
    totals = thumbnails.sum(axis=(1, 2))
    levels = totals[:, :3] / np.maximum(totals[:, 3:], 1)
    gain = np.median(levels, axis=0) / np.maximum(levels, 1e-5)
    thumbnails[..., :3] *= np.clip(gain, .65, 1.45)[:, None, None, :]
    step = difference(thumbnails[:-1], thumbnails[1:]).mean()
    if half_distance(thumbnails) < .5 * step or front_only(thumbnails) < .1 * step:
        raise _Reject('coverage')


def _agreement(images, angles):
    masks = [np.asarray(image.getchannel('A').resize((96, 96))) > 120 for image in images]

    if _overlap(masks[0], masks[-1]) < .68:
        raise _Reject('coverage')
    # Opposite viewpoints should project similar silhouettes after reflection.
    agreement = []
    for index, angle in enumerate(angles):
        if angle >= math.pi:
            break
        opposite = np.argmin(abs(angles - angle - math.pi))
        agreement.append(_overlap(masks[index], masks[opposite][:, ::-1]))
    return float(np.mean(agreement)), float(np.median(agreement))


def _sleeves(view, angle, distance):
    """Reduce the difference in size between the near and far cuffs."""
    c, s = math.cos(angle), math.sin(angle)
    # Approximate the cross section as a wide ellipse. Its depth changes
    # almost linearly across an oblique view. Unlike tan(angle), this
    # estimate smoothly returns to zero at both narrow side profiles.
    aspect = .21
    slope = c * s * (1 - aspect**2) / (c*c + (aspect*s)**2)
    if abs(slope) < .001:
        return view
    image = view.image
    size = round(1.43 * max(image.size))
    half = size / 2
    g = -distance * slope / image.height
    if abs(g * half) > .95:
        raise _Reject('motion')
    # Map a point (u,v) relative to the corrected center to the recorded
    # point (x,y) + (u,v)/(1+g*u). Correct texture and outline together.
    x, y = view.center, image.height / 2
    matrix = (1+g*x, 0, x-half-g*x*half, g*y, 1, y-half-g*y*half, g, 0)
    transform = tuple(value / (1-g*half) for value in matrix)
    corrected = image.transform((size, size), Image.Transform.PERSPECTIVE,
                                transform, Image.Resampling.BILINEAR)
    return _single_view(corrected)


def _wide_turn(views, angles, aligned, score, reverse):
    # For outstretched sleeves a close camera can magnify the near cuff
    # considerably. Try two distances and retain the original geometry
    # unless corrected silhouettes agree better from opposite directions.
    best, median = score
    winner = aligned, angles, median
    width = views[0].width
    if (not 1.35 <= width <= 2.5 or views[8].width < 1.2
            or not .50 <= median < .89):
        return winner
    for fraction in (.28, .5):
        distance = (-fraction if reverse else fraction) / width
        try:
            trial = [_sleeves(v, a, distance) for v, a in zip(views, angles)]
            yaw = _angles(trial)
            images = _registered(trial, yaw)
            mean, typical = _agreement(images, yaw)
        except _Reject:
            continue
        if (mean > best and mean > score[0] + .06
                and typical >= max(.68, median + .025)):
            best = mean
            winner = images, yaw, typical
    return winner


def register(views, angles, reverse=False):
    """Separate a static turntable from camera motion before carving."""
    from pose import inclination, refine

    fixed = _fixed_camera(views)
    pitch = 0.
    if fixed:
        even = np.linspace(0, math.tau, len(views))
        if np.max(abs(angles - even)) < math.radians(5):
            angles = even
    else:
        tilted = inclination(views[:-1], angles[:-1])
        if tilted:
            pitch, origin = tilted
            if origin is not None:
                # From above, the side view can be taller than the front.
                # Equalizing heights would cut the bottom into a wedge.
                fixed = _common_scale(views, origin)
    aligned = _registered(fixed) if fixed else _registered(views, angles)
    score = _agreement(aligned, angles)
    typical = score[1]
    if not fixed and not pitch:
        aligned, angles, typical = _wide_turn(views, angles, aligned, score, reverse)
    if typical < .62:
        raise _Reject('motion')
    # The last frame verifies closure. Don't count the front twice.
    images, poses = aligned[:-1], angles[:-1].tolist()
    if not fixed or pitch:
        return refine(images, poses, pitch)
    return images, poses, pitch


def prepare(frames, reverse=False):
    """Return registered views, camera azimuths and elevation in radians, and a retake reason."""
    if len(frames) != INTERVALS + 1:
        return [], [], 0., 'coverage'
    if any(f.size != frames[0].size or min(f.size) < 120 for f in frames):
        return [], [], 0., 'framing'
    # One short hold is recoverable if the rest of the turn has enough
    # coverage. Reject repeated stalls before initializing inference.
    samples = np.stack([np.asarray(f.resize((48, 48)), dtype='float32') for f in frames])
    changes = np.abs(np.diff(samples, axis=0)).mean(axis=(1, 2, 3))
    if (np.abs(samples - samples[0]).mean(axis=(1, 2, 3)).max() < 1 or
            (changes < .15).sum() > 1):
        return [], [], 0., 'motion'
    try:
        views = _segment(frames)
        angles = _angles(views)
        _check_motion(views, frames[0].size, angles)
        images, poses, pitch = register(views, angles, reverse)
        return images, poses, pitch, None
    except _Reject as rejected:
        return [], [], 0., str(rejected)
