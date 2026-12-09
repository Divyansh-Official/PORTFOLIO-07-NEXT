"""Shared helpers for the digital-double pipeline (runs inside Blender's Python).

Milestone scripts import this so paths, collection names, logging, checkpoints and
preview renders behave the same everywhere.
"""
import datetime
import os
import re

import bpy

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BLEND_DIR = os.path.join(ROOT, "blend")
RENDER_DIR = os.path.join(ROOT, "renders")
LOG_FILE = os.path.join(ROOT, "logs", "production_log.md")
MPFB = "bl_ext.blender_org.mpfb"

COLLECTIONS = (
    "01_CHARACTER_BODY", "02_CHARACTER_HEAD", "03_EYES_AND_TEETH", "04_HAIR_GROOM",
    "05_UPPER_BODY_CLOTHING", "06_LOWER_BODY_CLOTHING", "07_SHOES", "08_ACCESSORIES",
    "09_RIG_AND_CONTROLS", "10_LIGHTING_AND_CAMERAS", "11_PARTICLE_SYSTEM", "12_RENDER_ASSETS",
)


def log(message, milestone=""):
    """Append a timestamped line to logs/production_log.md and echo it."""
    os.makedirs(os.path.dirname(LOG_FILE), exist_ok=True)
    first = not os.path.exists(LOG_FILE)
    with open(LOG_FILE, "a", encoding="utf-8") as f:
        if first:
            f.write("# Production log\n\nCheckpoints, failures and fixes, newest last.\n\n")
        stamp = datetime.datetime.now().strftime("%Y-%m-%d %H:%M")
        tag = f"[{milestone}] " if milestone else ""
        f.write(f"- {stamp} {tag}{message}\n")
    print("LOG:", message)


def collection(name):
    """Return a top-level collection by name, creating and linking it if needed."""
    coll = bpy.data.collections.get(name) or bpy.data.collections.new(name)
    if coll.name not in bpy.context.scene.collection.children:
        bpy.context.scene.collection.children.link(coll)
    return coll


def move_to(obj, name):
    """Link obj to exactly one collection."""
    target = collection(name)
    for coll in list(obj.users_collection):
        coll.objects.unlink(obj)
    target.objects.link(obj)
    return obj


def principled(name, color, roughness=0.5):
    """Create a material with a Principled BSDF. Returns (material, bsdf node)."""
    mat = bpy.data.materials.new(name)
    try:
        mat.use_nodes = True  # deprecated (always on) in newer Blender, harmless
    except (AttributeError, TypeError):
        pass
    tree = mat.node_tree
    bsdf = next((n for n in tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
    if bsdf is None:
        bsdf = tree.nodes.new("ShaderNodeBsdfPrincipled")
        out = next((n for n in tree.nodes if n.type == "OUTPUT_MATERIAL"), None)
        out = out or tree.nodes.new("ShaderNodeOutputMaterial")
        tree.links.new(bsdf.outputs[0], out.inputs[0])
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Roughness"].default_value = roughness
    return mat, bsdf


def save_checkpoint(note, milestone=""):
    """Save the next numbered checkpoint (character_master_vNNN.blend). Never overwrites."""
    os.makedirs(BLEND_DIR, exist_ok=True)
    numbers = [int(m.group(1)) for f in os.listdir(BLEND_DIR)
               if (m := re.fullmatch(r"character_master_v(\d{3})\.blend", f))]
    path = os.path.join(BLEND_DIR, f"character_master_v{max(numbers, default=0) + 1:03d}.blend")
    bpy.ops.wm.save_as_mainfile(filepath=path)
    log(f"Saved {os.path.basename(path)}: {note}", milestone)
    return path


def use_gpu():
    """Render Cycles on the Apple GPU (Metal) when available."""
    try:
        prefs = bpy.context.preferences.addons["cycles"].preferences
        prefs.compute_device_type = "METAL"
        prefs.get_devices()
        for device in prefs.devices:
            device.use = True
        bpy.context.scene.cycles.device = "GPU"
    except Exception as exc:  # CPU still renders correctly, only slower
        print("GPU setup failed, rendering on CPU:", exc)


def render(camera, name, size=(720, 900), samples=48):
    """Render one camera with Cycles to renders/<name>.png and return the path."""
    scene = bpy.context.scene
    scene.camera = bpy.data.objects[camera]
    scene.render.engine = "CYCLES"
    use_gpu()
    scene.cycles.samples = samples
    scene.cycles.use_denoising = True
    scene.render.resolution_x, scene.render.resolution_y = size
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    os.makedirs(RENDER_DIR, exist_ok=True)
    path = os.path.join(RENDER_DIR, name + ".png")
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True)
    return path


def contact_sheet(paths, name, cols=None, gap=8):
    """Tile same-sized PNGs into renders/<name>.png so several views can be checked at once."""
    import numpy as np

    images = [bpy.data.images.load(p, check_existing=False) for p in paths]
    w, h = images[0].size
    cols = cols or len(images)
    rows = -(-len(images) // cols)
    width, height = cols * w + (cols - 1) * gap, rows * h + (rows - 1) * gap
    sheet = np.full((height, width, 4), 0.06, dtype=np.float32)
    sheet[..., 3] = 1.0
    for i, img in enumerate(images):
        pixels = np.empty(w * h * 4, dtype=np.float32)
        img.pixels.foreach_get(pixels)
        row, col = divmod(i, cols)
        y = height - (row + 1) * h - row * gap  # Blender stores images bottom-up
        x = col * (w + gap)
        sheet[y:y + h, x:x + w] = pixels.reshape(h, w, 4)
    out = bpy.data.images.new(name, width, height, alpha=True)
    out.pixels.foreach_set(sheet.ravel())
    path = os.path.join(RENDER_DIR, name + ".png")
    out.filepath_raw = path
    out.file_format = "PNG"
    out.save()
    for img in images + [out]:
        bpy.data.images.remove(img)
    return path
