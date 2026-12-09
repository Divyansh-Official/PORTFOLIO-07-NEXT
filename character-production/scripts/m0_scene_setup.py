"""M0: master scene. 12 collections, AgX colour management, six cameras, studio lights
and a preview-only ground. Saves blend/character_master_v001.blend.

Run: Blender --background --factory-startup --python scripts/m0_scene_setup.py
"""
import math
import os
import sys

import bpy

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common as C  # noqa: E402

M = "M0"
RIG = "10_LIGHTING_AND_CAMERAS"


def reset():
    for obj in list(bpy.data.objects):
        bpy.data.objects.remove(obj, do_unlink=True)
    for coll in list(bpy.data.collections):
        bpy.data.collections.remove(coll)
    for name in C.COLLECTIONS:
        C.collection(name)


def settings():
    scene = bpy.context.scene
    scene.name = "DIGITAL_DOUBLE"
    scene.unit_settings.system = "METRIC"
    scene.render.fps = 30
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.look = "None"
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 64
    scene.cycles.use_adaptive_sampling = True
    scene.cycles.use_denoising = True
    scene.render.resolution_x, scene.render.resolution_y = 1080, 1350

    world = scene.world or bpy.data.worlds.new("STUDIO_WORLD")
    world.name = "STUDIO_WORLD"
    scene.world = world
    if world.node_tree is None:
        world.use_nodes = True
    nodes, links = world.node_tree.nodes, world.node_tree.links
    bg = nodes.get("Background") or nodes.new("ShaderNodeBackground")
    out = next((n for n in nodes if n.type == "OUTPUT_WORLD"), None) or nodes.new("ShaderNodeOutputWorld")
    links.new(bg.outputs[0], out.inputs[0])
    bg.inputs["Color"].default_value = (0.010, 0.010, 0.012, 1.0)
    bg.inputs["Strength"].default_value = 1.0


def empty(name, location):
    obj = bpy.data.objects.new(name, None)
    obj.empty_display_type = "SPHERE"
    obj.empty_display_size = 0.04
    obj.location = location
    return C.move_to(obj, RIG)


def track(obj, target):
    con = obj.constraints.new("TRACK_TO")
    con.target = target
    con.track_axis = "TRACK_NEGATIVE_Z"
    con.up_axis = "UP_Y"


def camera(name, location, lens=50.0, target=None, ortho_scale=None, rotation=None):
    data = bpy.data.cameras.new(name)
    data.clip_start, data.clip_end = 0.05, 100.0
    if ortho_scale:
        data.type = "ORTHO"
        data.ortho_scale = ortho_scale
    else:
        data.lens = lens
    obj = bpy.data.objects.new(name, data)
    obj.location = location
    if rotation:
        obj.rotation_euler = [math.radians(a) for a in rotation]
    if target:
        track(obj, target)
    return C.move_to(obj, RIG)


def area_light(name, location, target, power, size, size_y=None, color=(1.0, 1.0, 1.0)):
    data = bpy.data.lights.new(name, "AREA")
    data.energy = power
    data.color = color
    data.shape = "RECTANGLE" if size_y else "DISK"
    data.size = size
    if size_y:
        data.size_y = size_y
    obj = bpy.data.objects.new(name, data)
    obj.location = location
    track(obj, target)
    return C.move_to(obj, RIG)


def ground():
    s = 10.0
    mesh = bpy.data.meshes.new("PREVIEW_GROUND")
    mesh.from_pydata([(-s, -s, 0), (s, -s, 0), (s, s, 0), (-s, s, 0)], [], [(0, 1, 2, 3)])
    obj = bpy.data.objects.new("PREVIEW_GROUND", mesh)
    obj["preview_only"] = True  # excluded from every export
    mat, _ = C.principled("MAT_Preview_Ground", (0.045, 0.045, 0.048), roughness=0.6)
    mesh.materials.append(mat)
    return C.move_to(obj, RIG)


def build():
    reset()
    settings()
    tgt_body = empty("TGT_BODY", (0, 0, 0.92))
    tgt_face = empty("TGT_FACE", (0, 0, 1.62))
    tgt_light = empty("TGT_LIGHT", (0, 0, 1.30))

    # Character stands at the origin, facing -Y (Blender's front view).
    camera("CAM_MAIN", (0, -3.4, 1.05), 50, tgt_body)
    camera("CAM_FRONT_ORTHO", (0, -10, 0.92), ortho_scale=2.1, rotation=(90, 0, 0))
    camera("CAM_SIDE_ORTHO", (10, 0, 0.92), ortho_scale=2.1, rotation=(90, 0, 90))
    camera("CAM_REAR_ORTHO", (0, 10, 0.92), ortho_scale=2.1, rotation=(90, 0, 180))
    camera("CAM_THREE_QUARTER", (3.8, -3.8, 1.2), 85, tgt_body)
    camera("CAM_FACE_DETAIL", (0, -1.17, 1.63), 100, tgt_face)

    area_light("LGT_KEY", (-2.0, -2.4, 2.5), tgt_light, 160, 1.6, color=(1.0, 0.96, 0.92))
    area_light("LGT_FILL", (2.6, -2.2, 1.5), tgt_light, 45, 2.4, color=(0.94, 0.97, 1.0))
    area_light("LGT_RIM_L", (-1.8, 2.0, 2.1), tgt_light, 120, 0.5, 2.2, color=(0.88, 0.94, 1.0))
    area_light("LGT_RIM_R", (1.9, 2.1, 2.0), tgt_light, 110, 0.5, 2.2, color=(0.88, 0.94, 1.0))
    area_light("LGT_HAIR", (0.0, 1.2, 3.0), tgt_face, 35, 0.8)
    ground()

    bpy.context.scene.camera = bpy.data.objects["CAM_MAIN"]
    C.save_checkpoint("master scene with 12 collections, AgX, 6 cameras, 5 studio lights, preview ground", M)


build()
