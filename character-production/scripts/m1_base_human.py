"""M1: base human from MPFB, proportioned from Reference B.

Run: Blender -b <latest checkpoint> --python scripts/m1_base_human.py
TARGET_HEIGHT is a placeholder until the real height is known.
"""
import os
import sys

import addon_utils
import bpy

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common as C  # noqa: E402

M = "M1"
TARGET_HEIGHT = 1.75  # metres, soles to top of head
# Reference B: man in his mid twenties, slim-to-average build, average muscle tone.
MACROS = {"gender": 1.0, "age": 0.5, "muscle": 0.5, "weight": 0.45, "proportions": 0.5}

addon_utils.enable(C.MPFB, default_set=True)
from bl_ext.blender_org.mpfb.services.humanservice import HumanService  # noqa: E402
from bl_ext.blender_org.mpfb.services.targetservice import TargetService  # noqa: E402


def create(height_macro):
    info = TargetService.get_default_macro_info_dict()
    info.update(MACROS, height=height_macro)
    return HumanService.create_human(mask_helpers=True, detailed_helpers=True, extra_vertex_groups=True,
                                     feet_on_ground=True, scale=0.1, macro_detail_dict=info)


def height_of(obj):
    ev = obj.evaluated_get(bpy.context.evaluated_depsgraph_get())
    mesh = ev.to_mesh()
    zs = [(ev.matrix_world @ v.co).z for v in mesh.vertices]
    ev.to_mesh_clear()
    return max(zs) - min(zs)


def remove(obj):
    mesh = obj.data
    bpy.data.objects.remove(obj, do_unlink=True)
    bpy.data.meshes.remove(mesh)


def fit_height():
    """Binary-search MPFB's height macro until the body is TARGET_HEIGHT tall."""
    lo, hi = 0.0, 1.0
    for _ in range(8):
        mid = (lo + hi) / 2
        body = create(mid)
        too_short = height_of(body) < TARGET_HEIGHT
        remove(body)
        lo, hi = (mid, hi) if too_short else (lo, mid)
    macro = (lo + hi) / 2
    return create(macro), macro


def preview_skin():
    """Neutral SSS skin for proportion checks only. The real skin is built in M3."""
    mat, bsdf = C.principled("MAT_Skin_Preview", (0.36, 0.17, 0.095), roughness=0.48)
    bsdf.inputs["Subsurface Weight"].default_value = 1.0
    bsdf.inputs["Subsurface Radius"].default_value = (3.67, 1.37, 0.68)  # skin mean free path in mm
    bsdf.inputs["Subsurface Scale"].default_value = 0.001
    try:
        bsdf.subsurface_method = "RANDOM_WALK_SKIN"
    except TypeError:
        pass
    return mat


def build():
    body, macro = fit_height()
    body.name = body.data.name = "CH_Body"
    C.move_to(body, "01_CHARACTER_BODY")
    body.data.materials.clear()
    body.data.materials.append(preview_skin())
    sub = body.modifiers.new("Subdivision", "SUBSURF")
    sub.levels, sub.render_levels = 1, 2
    bpy.data.orphans_purge(do_recursive=True)
    h = height_of(body)
    keys = len(body.data.shape_keys.key_blocks) if body.data.shape_keys else 0
    print(f"HEIGHT {h:.3f} m (macro {macro:.3f}), {len(body.data.vertices)} verts, {keys} shape keys")
    print("GROUPS", [g.name for g in body.vertex_groups][:60])
    C.log(f"Base human: MPFB male, macros {MACROS}, height macro {macro:.3f} gives {h:.3f} m, "
          f"{len(body.data.vertices)} verts", M)
    C.save_checkpoint("MPFB base human with preview skin", M)


build()
