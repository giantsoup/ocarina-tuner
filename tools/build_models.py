"""Build the WebGL assets with Python 3.11, numpy, scipy, trimesh,
scikit-image, rtree and fast-simplification. Supply the same Mint GLB as render_grips.py.
Run python tools/build_models.py /path/to/hand-book.glb from the repo root.
"""

import sys
from pathlib import Path

import numpy as np
import trimesh
from hand_pose import holes, load_hand, patterns, pose
from scipy.interpolate import PchipInterpolator
from scipy.spatial import cKDTree
from skimage.measure import marching_cubes

P, f = load_hand(sys.argv[1])


out = Path("models")
out.mkdir(exist_ok=True)


# Coordinates match the player's chart. Smooth cross sections taper to the tail.
def curve(y):
    return PchipInterpolator([4, 14, 45, 81, 120, 154, 185, 218, 257, 290, 326, 356], y)


top = curve([128, 109, 82, 66, 56, 52, 54, 58, 65, 72, 76, 78])
bottom = curve([128, 134, 137, 147, 151, 147, 140, 132, 120, 110, 101, 78])
thick = curve([0, 12, 26, 35, 39, 40, 39, 35, 28, 21, 13, 0])


def body(x, y, z):
    u = np.clip(x, 4, 356)
    r = np.maximum((bottom(u) - top(u)) / 2, 0.01)
    t = np.maximum(thick(u), 0.01)
    a = np.sqrt(((y - top(u) - r) * t / r) ** 2 + (z + 20) ** 2) - t
    a = np.maximum(a, np.maximum(4 - x, x - 356))
    v = np.clip((y - 122) / 56, 0, 1)
    b = np.sqrt(((x - 125 + 9 * v) * 0.62) ** 2 + (z + 20) ** 2) - (21 - 7 * v)
    b = np.maximum(b, np.maximum(y - 178, 119 - y))
    return np.minimum(a, b) - np.maximum(12 - abs(a - b), 0) ** 2 / 48


def write(name, mesh, tags):
    # 10 bytes per vertex (signed fixed point, unit normal, material) + 16 bit indices.
    assert len(mesh.vertices) < 65536 and mesh.is_watertight
    with (out / (name + ".bin")).open("wb") as dst:
        dst.write(np.array([len(mesh.vertices), mesh.faces.size], "<u4").tobytes())
        data = np.empty((len(mesh.vertices), 10), "u1")
        data[:, :6] = (
            np.round((mesh.vertices - [180, -100, -20]) * 64)
            .astype("<i2")
            .view("u1")
            .reshape(-1, 6)
        )
        normals = mesh.vertex_normals
        if name != "alto":
            # Average normals without shrinking the curled fingers.
            adjacent = trimesh.smoothing.laplacian_calculation(mesh)
            for _ in range(2):
                normals = normals + adjacent @ normals
                normals /= np.maximum(
                    np.linalg.norm(normals, axis=1, keepdims=True), 1e-8
                )
        data[:, 6:9] = np.rint(normals * 127).astype("i1")
        data[:, 9] = tags
        dst.write(data.tobytes())
        if name == "alto":
            dst.write(mesh.faces.astype("<u2").tobytes())
        else:
            # Every pose reuses identical topology. Download its indices just once.
            assert np.array_equal(mesh.faces, shared)
            # Per-pose occlusion on the ceramic, disabled when hands are hidden.
            gap = cKDTree(mesh.vertices).query(shell_tree.data)[0]
            dst.write(np.rint(153 * np.exp(-gap / 11)).astype("u1").tobytes())


def instrument():
    x, y, z = np.ogrid[0:362, 46:185, -66:26]
    surface = body(x, y, z)
    # Leave a ceramic wall around the air chamber, with a solid windway.
    cavity = np.maximum(surface + 6, np.maximum(y - 145, 14 - x))
    field = np.maximum(surface, -cavity)
    # Recessed bores, thumb holes, voicing window and mouthpiece air channel.
    for i, ((cx, cy), r) in enumerate(
        zip(
            [*holes, [88, 120], [214, 81], [84, 98], [220, 99]],
            [8, 10, 9, 8, 10, 7, 8, 7, 5, 4, 10, 9],
        )
    ):
        d = np.sqrt((x - cx) ** 2 + (y - cy) ** 2) - r
        bore = np.maximum(d, (-20 - z if i < 10 else z + 20))
        field = np.maximum(field, -bore)
    field = np.maximum(
        field,
        -np.maximum.reduce(
            np.broadcast_arrays(abs(x - 151) - 9, abs(y - 117) - 6, z + 37)
        ),
    )
    field = np.maximum(
        field,
        -np.maximum.reduce(
            np.broadcast_arrays(abs(x - 116) - 11, 150 - y, abs(z + 20) - 2.5)
        ),
    )
    v, g, _, _ = marching_cubes(field, -0.08, allow_degenerate=False)
    mesh = trimesh.Trimesh((v + [0, 46, -66]) * [1, -1, 1], g)
    trimesh.smoothing.filter_taubin(mesh, iterations=5)
    mesh = mesh.simplify_quadric_decimation(face_count=17000)
    mesh.fix_normals()
    x, y, z = mesh.vertices.T
    dep = body(x, -y, z)
    write("alto", mesh, np.where(dep < -3, 0, 1))
    return cKDTree(mesh.vertices)


def hand(n, right):
    w = pose(P, n, right) * [1, -1, 1]
    x, y, z = w.T
    # Bring the thumb below the belly before curling it back to its contact.
    thumb = np.clip((-P[:, 2] - 24) / 18, 0, 1)
    # Soften the opposition at the base and center each pad over its seat.
    lift = np.clip((P[:, 1] - 50) / 40, 0, 1) * thumb
    x += lift * (-1 if right else 5)
    y += lift * (-4 if right else 3)
    z -= thumb * (14 if "R" in patterns[n - 69] or not right else 9)
    if right or n < 85:
        cx, cy = (220 if "R" in patterns[n - 69] else 250, 99) if right else (84, 98)
        near = (np.hypot(x - cx, y - cy) < 13) & (thumb > 0.8)
        z += lift * (body(x[near], y[near], z[near]).min() + 7)
    if n >= 85 and not right:
        z -= thumb * 8
    # Center the short left pinky before laying it on the slope.
    if not right and n < 89:
        pad = np.exp(-((x - 154) ** 2 + (y - 68) ** 2) / 360)
        x -= 3 * pad
        y -= 2 * pad
    # Seat each pad on the curved shell. Keep the raised fingers clear.
    m = patterns[n - 69]
    for k in range(right * 4, right * 4 + 4):
        if str(k + 1) in m:
            cx, cy = holes[k]
        elif k == 7 and n >= 79:
            cx, cy = 326, 87
        elif k == 0 and n >= 85:
            cx, cy = 15, 119
        else:
            continue
        d = np.hypot(x - cx, y - cy)
        nearby = (d < 12) & (thumb < 0.1)
        shift = body(x[nearby], y[nearby], z[nearby]).min()
        z -= np.clip(shift + 6, -19, 16) * np.exp(-((d / 23) ** 4)) * (1 - thumb)
    # Blend the knuckle transitions on the welded surface.
    _, unique, lookup = np.unique(
        P.round(4), axis=0, return_index=True, return_inverse=True
    )
    welded = trimesh.Trimesh(w[unique], lookup[f], process=False)
    trimesh.smoothing.filter_laplacian(
        welded, lamb=0.46, iterations=6, volume_constraint=False
    )
    w = welded.vertices[lookup].copy()
    # Project penetrations out of the continuous ceramic envelope.
    for _ in range(4):
        d = body(*w.T)
        mask = d < -0.65
        q = w[mask]
        grad = np.stack(
            [body(*(q + axis).T) - body(*(q - axis).T) for axis in np.eye(3) * 0.5],
            axis=1,
        )
        w[mask] += (
            grad * ((-0.55 - d[mask]) / np.maximum((grad**2).sum(axis=1), 0.6))[:, None]
        )
    # Shorten the forearms while preserving the closed ends of the source.
    axis = np.array([-0.53, -0.848, 0] if right else [0.391, 0.921, 0])
    w -= np.minimum(P[:, 1:2] - 7, 0) * 0.5 * 1.42 * axis
    vertices = (w[triangles] * weights[:, :, None]).sum(axis=1)
    mesh = trimesh.Trimesh(
        vertices * [1, -1, 1], low.faces if right else low.faces[:, ::-1], process=False
    )
    trimesh.smoothing.filter_taubin(mesh, iterations=4)
    # Check pad seating against the outside envelope before cutting the holes.
    points = mesh.vertices * [1, -1, 1]
    px, py, pz = points.T
    dist = body(*points.T)
    targets = [
        (*holes[k], False) for k in range(right * 4, right * 4 + 4) if str(k + 1) in m
    ]
    if right:
        targets.append((220 if "R" in patterns[n - 69] else 250, 99, True))
        if n >= 79:
            targets.append((326, 87, False))
    elif n >= 85:
        targets.append((15, 119, False))
    else:
        targets.append((84, 98, True))
    if ("r" if right else "l") in m:
        targets.append((214, 81, False) if right else (88, 120, False))
    for cx, cy, back in targets:
        near = (np.hypot(px - cx, py - cy) < 10) & ((pz < -20) == back)
        assert near.any() and dist[near].min() < 2, (
            n,
            cx,
            cy,
            dist[near].min(initial=100),
        )
    # Identify nail beds on the original mesh before quantizing.
    X, Y, Z = P.T
    nail = np.zeros(len(P), bool)
    for u, v, k, b, l, s in [
        (-67, 171, -12.9, 6, 7, -0.31),
        (-19, 191, -13, 6, 7.8, -0.05),
        (22, 182, -13, 5.8, 7.6, 0.2),
        (49, 145, -15.3, 4.7, 6, 0.35),
    ]:
        nail |= (((X - u - (Y - v) * s) / b) ** 4 + ((Y - v) / l) ** 4 < 1) & (
            Z > k - (Y - v) * 0.35 - 1.3
        )
    tags = nail[cKDTree(w * [1, -1, 1]).query(mesh.vertices)[1]]
    # Quantize soft contact shading into the upper six bits.
    distance = shell_tree.query(mesh.vertices)[0]
    shade = np.rint(33 * np.exp(-distance / 8)).astype("u1")
    return mesh, 2 + tags.astype("u1") + 4 * shade


# Decimate once in the reference pose to keep topology stable across notes.
reference = trimesh.Trimesh(P, f, process=False)
low = trimesh.Trimesh(P, f).simplify_quadric_decimation(face_count=11500)
low.fix_normals()
assert low.is_watertight
closest, _, ids = trimesh.proximity.closest_point(reference, low.vertices)
triangles = f[ids]
weights = trimesh.triangles.points_to_barycentric(P[triangles], closest)
shared = np.vstack([low.faces[:, ::-1], low.faces + len(low.vertices)])
shared.astype("<u2").tofile(out / "hands.idx")
shell_tree = instrument()
for n in list(map(int, sys.argv[2:])) or range(69, 90):
    a, b = hand(n, 0)
    c, d = hand(n, 1)
    write(str(n), a + c, np.r_[b, d])
