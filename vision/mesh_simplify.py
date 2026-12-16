"""Reduce flat areas of a garment mesh without moving texture boundaries."""

import numpy as np


def _dot(a, b):
    return np.einsum('ij,ij->i', a, b)


def _normal(points, triangles):
    a, b, c = points[triangles.T]
    return np.cross(b - a, c - a)


def _proposals(points, normals, faces, locked, penalty):
    # Consider removing either endpoint. The more an edge points out of
    # the local tangent planes, the more visible a change it would make.
    a = faces.ravel()
    b = np.roll(faces, -1, axis=1).ravel()
    delta = points[b] - points[a]
    u, v = normals[a], normals[b]
    distance = np.maximum(abs(_dot(delta, u)), abs(_dot(delta, v)))
    cost = distance**2 + _dot(delta, delta) * (.003 + .7 * (1 - _dot(u, v)))
    cost *= penalty[a]
    cost[locked[a]] = np.inf

    # Only contract local minima so each triangle changes at most one
    # vertex per pass. Points span one unit along their longest axis.
    best = np.full(len(points), .0012**2, np.float32)
    np.minimum.at(best, a, cost)
    nearby = best.copy()
    np.minimum.at(nearby, b, best[a])
    candidates = np.flatnonzero(cost == nearby[a])
    ids = np.arange(len(points), dtype=np.int32)
    parent = ids.copy()
    parent[a[candidates]] = b[candidates]
    moving = parent != ids
    ties = moving[a] & moving[b]
    # Two adjacent vertices can have exactly equal costs on a flat patch.
    keep = np.maximum(a[ties], b[ties])
    parent[keep] = keep
    return parent, parent != ids


def _contract(points, faces, parent, moving):
    local = faces[moving[faces].any(axis=1)]
    after = parent[local]
    # The two triangles that share a contracted edge disappear. The
    # remaining faces must keep their winding, area and shading direction.
    stays = (after != np.roll(after, 1, axis=1)).all(axis=1)
    before = _normal(points, local[stays])
    after = _normal(points, after[stays])
    old = _dot(before, before)
    new = _dot(after, after)
    stable = (_dot(before, after) > .997 * np.sqrt(old * new)) & (new > .045 * old)
    cancel = local[stays][~stable].ravel()
    parent[cancel] = cancel


def simplify(points, normals, uv, triangles, ids):
    """Return the original arrays on topology changes. IDs span UV patches."""
    original = points, normals, uv, triangles
    faces = triangles.reshape(-1, 3).astype(np.int32)
    # A point with multiple UVs belongs to a seam. Also protect high
    # curvature at thin surfaces such as straps, cuffs and the collar.
    locked = np.bincount(ids)[ids] > 1
    normal = _normal(points, faces)
    alignment = _dot(normal, normals[faces].mean(axis=1))
    locked[faces[alignment < .92 * np.sqrt(_dot(normal, normal))]] = True
    penalty = np.ones(len(points), np.float32)
    index = np.arange(len(points), dtype=np.int32)
    for _ in range(10):
        parent, moving = _proposals(points, normals, faces, locked, penalty)
        if moving.sum() < 12:
            break
        _contract(points, faces, parent, moving)
        changed = parent != index
        locked[moving & ~changed] = True
        if changed.sum() < 12:
            break
        # Favor shortening other edges over moving the same point again.
        penalty[parent[changed]] *= 3
        updated = parent[faces]
        updated = updated[(updated != np.roll(updated, 1, axis=1)).all(axis=1)]
        if not len(updated) or len(faces) - len(updated) != 2 * changed.sum():
            return original
        faces = updated

    # Each physical edge must occur once in each direction, including
    # edges of triangles with different UV coordinates on opposite sides.
    canonical = ids[faces]
    a = canonical.ravel().astype(np.int64)
    b = np.roll(canonical, -1, axis=1).ravel()
    forward = np.unique(a * len(points) + b)
    if len(forward) != len(a) or not np.array_equal(forward, np.sort(b * len(points) + a)):
        return original
    used, remap = np.unique(faces, return_inverse=True)
    return points[used], normals[used], uv[used], remap.reshape(-1, 3).astype('<u2')
