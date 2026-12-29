"""Render the guide with Blender Cycles and the Mint Book hand mesh.

Download https://mint.gg/paper-files/dec647/hand-book.glb from
https://mint.gg/3d-hand-poser and keep the GLB outside the site.
With Python 3.11, bpy==4.3.0, numpy==1.26.4 and cwebp installed, run
python tools/render_grips.py /path/to/hand-book.glb [MIDI notes ...]
from the project root. The published site only needs the WebP output.
"""

import os
import subprocess
import sys
from pathlib import Path
from tempfile import TemporaryDirectory

import bpy as b
import numpy as np
from hand_pose import load_hand, pose
from mathutils import Vector

P, f = load_hand(sys.argv[1])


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
        mesh.from_pydata(
            pose(P, n, R, chart=True).tolist(), [], (f if R else f[:, ::-1]).tolist()
        )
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
