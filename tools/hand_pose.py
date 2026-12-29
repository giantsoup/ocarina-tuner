"""Shared Mint mesh coordinates and hand poses for the static and live views."""

import json
from pathlib import Path

import numpy as np
from numpy import array as a


def load_mesh(path):
    data = Path(path).read_bytes()
    end = int.from_bytes(data[12:16], "little") + 20
    meta = json.loads(data[20:end])
    node = next(n for n in meta["nodes"] if n.get("name") == "right-hand")
    prim = meta["meshes"][node["mesh"]]["primitives"][0]

    def read(index):
        acc = meta["accessors"][index]
        view = meta["bufferViews"][acc["bufferView"]]
        offset = end + 8 + view.get("byteOffset", 0) + acc.get("byteOffset", 0)
        dtype = {5126: "<f4", 5123: "<u2", 5125: "<u4"}[acc["componentType"]]
        count = acc["count"] * (3 if acc["type"] == "VEC3" else 1)
        return np.frombuffer(data, dtype, count, offset).reshape(-1, 3)

    return read(prim["attributes"]["POSITION"]) * 1000, read(prim["indices"])


def load_hand(path):
    v, f = load_mesh(path)
    angle = np.radians(18)
    x, y, z = v.T
    points = np.array(
        [
            -np.cos(angle) * x - np.sin(angle) * y,
            np.cos(angle) * y - np.sin(angle) * x,
            -z,
        ]
    ).T
    return points, f


patterns = [
    "12345678lrLR",
    "12345678lLR",
    "12345678rLR",
    "12345678LR",
    "1234567rLR",
    "1234567LR",
    "123456rLR",
    "123456LR",
    "12345LR",
    "12347LR",
    "1234LR",
    "1247LR",
    "124LR",
    "147LR",
    "14LR",
    "4LR",
    "47R",
    "4R",
    "47",
    "4",
    "",
]
holes = a(
    [
        [45, 109],
        [81, 98],
        [120, 84],
        [154, 68],
        [185, 120],
        [218, 99],
        [257, 89],
        [290, 92],
    ]
)
raised = a(
    [
        [32, 81],
        [66, 70],
        [106, 56],
        [139, 42],
        [204, 145],
        [237, 125],
        [277, 115],
        [311, 110],
    ]
)


def smooth(t):
    t = np.clip(t, 0, 1)
    return (t * t * (3 - 2 * t))[:, None]


def pose(P, n, R, *, chart=False):
    """Map the book mesh onto the chart, mirroring for the left hand.
    Blend each finger from its metacarpal into a curved axis through the
    requested pad contact. Offset raised pads for hole visibility.
    """
    m = patterns[n - 69]
    slide = ("r" if R else "l") in m
    b = n >= (79 if R else 85)
    x, y, z = P.T
    ang = np.radians(-32 if R else -23)
    U = a([np.cos(ang), np.sin(ang), 0])
    V = a([-U[1], U[0], 0]) * (-1 if R else 1)
    Z = a([0, 0, 1])
    origin = a([292, 171, 53] if R else [64, 14, 51]) + (
        a([-7, -9, 0] if R else [5, 9, 0])
        if slide
        else a([6, 1, 0] if R else [-7, 5, 0])
        if b
        else 0
    )

    def palm(x, y, z):
        return origin + 1.42 * (
            (x + 6)[..., None] * U + (y - 99)[..., None] * V + (z + 8)[..., None] * Z
        )

    W = palm(x * (1 - 0.17 * np.exp(-(((y - 16) / 37) ** 2))), y, z)
    thumb = smooth((-z - 25) / 20)
    target = a(
        [220 if "R" in m else 250, 99, -44]
        if R
        else [84, 98, -44]
        if "L" in m
        else [48, 64, -53]
    )
    W += (
        thumb
        * (target - palm(a(4), a(93), a(-56)))
        * np.clip((y[:, None] - 24) / 69, 0, 1.08) ** 0.68
    )
    # opposition at the base of the thumb
    pivot = (
        smooth((-z - 8) / 30)
        * smooth((y - 2) / 36)
        * (1 - smooth((y - 49) / 44))
        * smooth((12 - x) / 24)
    )
    W += pivot * (-23 * U + 26 * V - 7 * Z)
    J = a([[-42, 101, -10], [-15, 104, -8], [6, 102, -8], [31, 96, -11]])
    T = a([[-66, 171, -15], [-19, 188, -15], [22, 179, -16], [48, 145, -17]])
    cuts = [
        smooth(
            (x - q - (y - 100) * s + np.clip((125 - y) * 0.42, 0.5, 16))
            / (2 * np.clip((125 - y) * 0.42, 0.5, 16))
        )
        for q, s in [(-29, -0.19), (-4, 0.08), (19, 0.32)]
    ]
    B = W.copy()
    for i, (j, t, w) in enumerate(
        zip(J, T, [1 - cuts[0], cuts[0] - cuts[1], cuts[1] - cuts[2], cuts[2]])
    ):
        k = i + 4 * R
        down = str(k + 1) in m
        goal = holes[k] if down else raised[k]
        if b and k in (0, 7):
            goal = [15, 119] if not R else [326, 87]
            down = True
        if slide and i == 1:
            goal = [215, 86] if R else [87, 116]
        K = palm(*j)
        D = a([*goal, 17 if down else 42]) - K
        d = np.linalg.norm(D[:2])
        norm = np.linalg.norm(t[:2] - j[:2])
        u = (t[:2] - j[:2]) / norm
        l = ((x - j[0]) * u[0] + (y - j[1]) * u[1]) / norm
        h = ((x - j[0]) * u[1] - (y - j[1]) * u[0]) * 1.35
        depth = (z - j[2] - l * (t[2] - j[2])) * 1.36
        H = a([D[1], -D[0], 0]) / d * (-1 if R else 1)
        A = np.clip(np.sqrt(max(0, (norm * 1.46) ** 2 - D @ D)) * 0.45, 9, 29)
        bow = ([-4, -2, 2, 4] if R else [-5, -1, 2, 3])[i]
        L = l[:, None]
        arc = np.sin(np.pi * L) * (1.29 - 0.68 * L)
        C = K + D * L + arc * (A * Z + H * bow)
        slope = (
            D[2]
            + A
            * (np.pi * np.cos(np.pi * L) * (1.29 - 0.68 * L) - 0.68 * np.sin(np.pi * L))
        ) / d
        N = (Z - slope * a([D[0] / d, D[1] / d, 0])) / np.sqrt(1 + slope * slope)
        W += (
            w
            * smooth((y - 88) / 34)
            * (1 - thumb)
            * (C + h[:, None] * H + depth[:, None] * N - B)
        )
    _settle_wrist(W, P, n, R, U, V, chart)
    return W * a([1, -1, 1])


def _settle_wrist(w, P, n, right, across, along, chart):
    """Bring the thumb base closer to its pad without shifting the seal.
    The orthographic chart retains its depth cut so the wrist is not clipped.
    """
    # Pitch the palm down around the knuckle line. The wrist follows the
    # forearm, while the thumb pad and fingertips keep their chart contacts.

    _, v, h = P.T
    amount = np.clip((125 - v) / 66, 0, 1)
    opposition = np.clip((-h - 24) / 17, 0, 1)
    release = np.clip((v - 38) / 48, 0, 1)
    amount *= 1 - opposition * release * release * (3 - 2 * release)
    tilt = np.radians(25)
    reach = 1.42 * (v - 99)
    level = 1.42 * (np.maximum(h, -23) + 8)
    advance = (np.cos(tilt) - 1) * reach - np.sin(tilt) * level
    drop = np.sin(tilt) * np.maximum(reach, -149) + (np.cos(tilt) - 1) * level
    w += (amount * (advance + 12))[:, None] * along
    if chart:
        w[:, 2] += amount * drop * opposition
    else:
        w[:, 2] += amount * drop

    web = amount * np.clip((-h - 7) / 23, 0, 1) * np.clip((v - 5) / 28, 0, 1)
    w += web[:, None] * across * 9
    # Bring the heel of the hand around toward the index side.
    heel = np.clip((102 - v) / 95, 0, 1) * amount
    w -= heel[:, None] * across * (18 if right else 9)
    if not right and n >= 85:
        w += (opposition * release)[:, None] * np.array([8, 11, 0])
    # Ease the bend between the thumb base and distal pad.
    joint = opposition * np.exp(-(((v - 60) / 21) ** 2))
    w += joint[:, None] * np.array([6, 8, 2] if right else [3, -7, 2])
