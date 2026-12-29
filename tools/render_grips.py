"""Render the guide with Blender Cycles and the Mint Book hand mesh.

Download https://mint.gg/paper-files/dec647/hand-book.glb from
https://mint.gg/3d-hand-poser and keep the GLB outside the site.
With Python 3.11, bpy==4.3.0, numpy==1.26.4 and cwebp installed, run
python tools/render_grips.py /path/to/hand-book.glb [MIDI notes ...]
from the project root. The published site only needs the WebP output.
"""

import json
import os
import subprocess
import sys
from pathlib import Path
from tempfile import TemporaryDirectory

import bpy as b
import numpy as np
from mathutils import Vector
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


v, f = load_mesh(sys.argv[1])
notes = list(map(int, sys.argv[2:])) or list(range(69, 90))
if any(n < 69 or n > 89 for n in notes):
    raise ValueError("Expected notes 69 to 89")
temp = TemporaryDirectory()
out = Path("grips")
out.mkdir(exist_ok=True)


def save(name):
    s.render.filepath = str(Path(temp.name) / (name + ".png"))
    b.ops.render.render(write_still=True)
    subprocess.run(
        [
            "cwebp",
            "-quiet",
            "-q",
            "93" if name.startswith("side") else "91",
            s.render.filepath,
            "-o",
            str(out / (name + ".webp")),
        ],
        check=True,
    )


A = np.radians(18)
x, y, z = v.T
P = np.array([-np.cos(A) * x - np.sin(A) * y, np.cos(A) * y - np.sin(A) * x, -z]).T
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


def pose(n, R):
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
    return W * a([1, -1, 1])


b.ops.wm.read_factory_settings(use_empty=True)
s = b.context.scene
s.render.engine = "CYCLES"
s.cycles.samples = 5
s.cycles.use_denoising = True
s.render.film_transparent = True
s.render.resolution_percentage = 100
s.render.resolution_x = 480 * int(os.getenv("SCALE", "2"))
s.render.resolution_y = 364 * int(os.getenv("SCALE", "2"))
s.world = b.data.worlds.new("studio")
s.world.color = (0.23, 0.25, 0.30)
b.ops.object.camera_add(location=(180, -90, 800))
cam = b.context.object
s.camera = cam
cam.data.type = "ORTHO"
cam.data.ortho_scale = 480
cam.data.clip_end = 811
for pos, energy, size in [
    ((-210, 80, 240), 3200000, 190),
    ((480, -100, 230), 550000, 250),
    ((150, -390, 70), 600000, 200),
]:
    b.ops.object.light_add(type="AREA", location=pos)
    o = b.context.object
    o.data.energy = energy
    o.data.shape = "DISK"
    o.data.size = size
    o.rotation_euler = (
        (Vector((180, -90, 0)) - o.location).to_track_quat("-Z", "Y").to_euler()
    )
mat = b.data.materials.new("warm clay")
mat.use_nodes = True
bs = mat.node_tree.nodes.get("Principled BSDF")
bs.inputs["Base Color"].default_value = (0.60, 0.29, 0.155, 1)
bs.inputs["Roughness"].default_value = 0.54
s.view_settings.view_transform = "AgX"
s.view_settings.look = "AgX - Medium High Contrast"
nail = mat.copy()
nb = nail.node_tree.nodes.get("Principled BSDF")
nb.inputs["Base Color"].default_value = (0.88, 0.465, 0.33, 1)
nb.inputs["Roughness"].default_value = 0.32
x, y, z = P[f].mean(1).T
nails = np.zeros(len(f), bool)
for u, v, k, w, L, sl in [
    (-67, 171, -12.9, 6, 7, -0.31),
    (-19, 191, -13, 6, 7.8, -0.05),
    (22, 182, -13, 5.8, 7.6, 0.2),
    (49, 145, -15.3, 4.7, 6, 0.35),
]:
    nails |= (((x - u - (y - v) * sl) / w) ** 4 + ((y - v) / L) ** 4 < 1) & (
        z > k - (y - v) * 0.35 - 1.3
    )
ghost = mat.copy()
nd = ghost.node_tree.nodes.new("ShaderNodeVertexColor")
nd.layer_name = "tones"
ghost.node_tree.links.new(
    nd.outputs[0], ghost.node_tree.nodes.get("Principled BSDF").inputs["Base Color"]
)
X, Y, Z = P.T
mix = np.clip((-Z - 26) / 9, 0, 1) * np.clip((Y - 12) / 32, 0, 1)
colors = (
    np.array([0.075, 0.135, 0.14, 1])
    + (np.array([0.73, 0.35, 0.20, 1]) - np.array([0.075, 0.135, 0.14, 1]))
    * mix[:, None]
)
for n in notes:
    for R in (0, 1):
        mesh = b.data.meshes.new("hand")
        mesh.from_pydata(pose(n, R).tolist(), [], (f if R else f[:, ::-1]).tolist())
        mesh.update()
        o = b.data.objects.new("pose", mesh)
        s.collection.objects.link(o)
        o.data.materials.append(mat)
        o.data.materials.append(nail)
        mesh.polygons.foreach_set("material_index", nails.astype(np.int32))
        mesh.polygons.foreach_set("use_smooth", np.ones(len(f), dtype=bool))
        mod = o.modifiers.new("weld", "WELD")
        mod.merge_threshold = 0.02
        mod = o.modifiers.new("soft", "CORRECTIVE_SMOOTH")
        mod.use_only_smooth = True
        mod.iterations = 2
    save(f"f{n}")
    # View the underside through the instrument without reversing left and right.
    for obj in s.objects:
        if obj.type == "MESH":
            obj.scale.z = -1
            obj.data.materials.append(ghost)
            obj.data.polygons.foreach_set(
                "material_index", np.full(len(f), 2, dtype=np.int32)
            )
            layer = obj.data.color_attributes.new(
                name="tones", type="FLOAT_COLOR", domain="POINT"
            )
            layer.data.foreach_set("color", colors.astype(np.float32).ravel())
            obj.data.update()
    cam.data.clip_end = 1300
    save(f"b{n}")
    cam.data.clip_end = 811
    # Remove the current pose before building the next one.
    for o in list(s.objects):
        if o.type == "MESH":
            b.data.meshes.remove(o.data)
# Isolate the index mesh for the pad and upright brace close-ups.
s.render.resolution_x = 528
s.render.resolution_y = 432
cam.data.ortho_scale = 176
cam.location = (88, -72, 800)
cam.data.clip_end = 1400
for n in [72, 89]:
    U, V, H = P.T
    t = (V - 101) * 0.946 - (U + 42) * 0.324
    depth = H + 10 + 0.055 * t + 0.00055 * t * t
    lateral = (U + 42) * 0.946 + (V - 101) * 0.324
    ts = np.linspace(-300, 120, 4201)
    if n == 72:
        angle = (
            -0.17
            + 0.69 / (1 + np.exp(-(ts - 28) / 4))
            + 0.075 / (1 + np.exp(-(ts - 56) / 3))
        )
    else:
        angle = 1.10 + 0.47 / (1 + np.exp(-(ts - 21) / 5))

    def integral(vals, t=t, ts=ts):
        v = np.cumsum(vals) * 0.1
        return np.interp(t, ts, v) - v[3000]

    ang = np.interp(t, ts, angle)
    X1 = (integral(np.cos(angle)) + depth * np.sin(ang)) * 1.60
    Y1 = (integral(np.sin(angle)) - depth * np.cos(ang)) * 1.60
    if n == 72:
        Q = np.array([X1 + 24, -Y1 - 59, -lateral]).T
    else:
        Q = np.array([X1 + 82, -Y1 + 5, -lateral]).T
    ok = (x < (-29 - 0.2 * (y - 100))) & (z > -27)
    mesh = b.data.meshes.new("index")
    mesh.from_pydata(Q.tolist(), [], f[ok].tolist())
    mesh.update()
    o = b.data.objects.new("finger", mesh)
    s.collection.objects.link(o)
    o.data.materials.append(mat)
    o.data.materials.append(nail)
    mesh.polygons.foreach_set("material_index", nails[ok].astype(np.int32))
    mesh.polygons.foreach_set("use_smooth", np.ones(ok.sum(), bool))
    mod = o.modifiers.new("weld", "WELD")
    mod.merge_threshold = 0.02
    save(f"side{n}")
    b.data.meshes.remove(o.data)
temp.cleanup()
