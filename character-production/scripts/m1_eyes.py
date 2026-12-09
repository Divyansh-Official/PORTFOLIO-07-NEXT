"""M1: eyeballs (sclera, iris, pupil) and corneas fitted to MPFB's eye sockets.

Run: Blender -b <latest checkpoint> --python scripts/m1_eyes.py
The materials are a first pass; M3 adds the tearline, eye occlusion and baked textures.
"""
import math
import os
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common as C  # noqa: E402

M = "M1"


def helper_points(body, group):
    """World positions of a helper vertex group, with shape keys applied and modifiers off."""
    states = [(m, m.show_viewport) for m in body.modifiers]
    for m, _ in states:
        m.show_viewport = False
    ev = body.evaluated_get(bpy.context.evaluated_depsgraph_get())
    mesh = ev.to_mesh()
    gi = body.vertex_groups[group].index
    pts = [ev.matrix_world @ mesh.vertices[v.index].co for v in body.data.vertices
           if any(g.group == gi and g.weight > 0.5 for g in v.groups)]
    ev.to_mesh_clear()
    for m, shown in states:
        m.show_viewport = shown
    return pts


def smoothstep(e0, e1, x):
    t = max(0.0, min(1.0, (x - e0) / (e1 - e0)))
    return t * t * (3 - 2 * t)


def sphere_bm(radius):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=64, v_segments=32, radius=radius, calc_uvs=True)
    # Rotate the pole to the front so the gaze axis is -Y, where the character faces.
    bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=Matrix.Rotation(math.radians(90), 3, "X"))
    return bm


def mesh_object(name, bm, location, material, collection):
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    mesh.shade_smooth()
    mesh.materials.append(material)
    obj = bpy.data.objects.new(name, mesh)
    obj.location = location
    return C.move_to(obj, collection)


def sock(sockets, identifier):
    return next(s for s in sockets if s.identifier == identifier)


def eye_material():
    """Procedural sclera, iris, limbal ring and pupil, driven by the angle from the gaze axis."""
    mat, bsdf = C.principled("MAT_Eye", (0.62, 0.56, 0.5), roughness=0.3)
    tree = mat.node_tree
    new, link = tree.nodes.new, tree.links.new

    coord = new("ShaderNodeTexCoord")
    norm = new("ShaderNodeVectorMath")
    norm.operation = "NORMALIZE"
    link(coord.outputs["Object"], norm.inputs[0])
    sep = new("ShaderNodeSeparateXYZ")
    link(norm.outputs["Vector"], sep.inputs[0])
    gaze = new("ShaderNodeMath")  # cosine of the angle from the gaze axis (-Y)
    gaze.operation = "MULTIPLY"
    gaze.inputs[1].default_value = -1.0
    link(sep.outputs["Y"], gaze.inputs[0])

    def band(e0, e1):
        node = new("ShaderNodeMapRange")
        node.interpolation_type = "SMOOTHSTEP"
        node.inputs["From Min"].default_value = e0
        node.inputs["From Max"].default_value = e1
        link(gaze.outputs[0], node.inputs["Value"])
        return node.outputs["Result"]

    def mix(factor, a, b):
        node = new("ShaderNodeMix")
        node.data_type = "RGBA"
        link(factor, sock(node.inputs, "Factor_Float"))
        for ident, value in (("A_Color", a), ("B_Color", b)):
            if isinstance(value, tuple):
                sock(node.inputs, ident).default_value = (*value, 1.0)
            else:
                link(value, sock(node.inputs, ident))
        return sock(node.outputs, "Result_Color")

    iris, pupil = band(0.855, 0.872), band(0.984, 0.988)
    outer = band(0.872, 0.905)
    ring = new("ShaderNodeMath")  # limbal ring: just inside the iris edge
    ring.operation = "SUBTRACT"
    link(iris, ring.inputs[0])
    link(outer, ring.inputs[1])

    noise = new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = 900.0
    noise.inputs["Detail"].default_value = 6.0
    link(coord.outputs["Object"], noise.inputs["Vector"])
    fibres = new("ShaderNodeValToRGB")
    fibres.color_ramp.elements[0].color = (0.028, 0.012, 0.005, 1)
    fibres.color_ramp.elements[1].color = (0.12, 0.06, 0.024, 1)
    link(noise.outputs["Fac"], fibres.inputs["Fac"])

    color = mix(iris, (0.62, 0.56, 0.5), fibres.outputs["Color"])
    color = mix(ring.outputs[0], color, (0.012, 0.007, 0.004))
    color = mix(pupil, color, (0.003, 0.003, 0.003))
    link(color, bsdf.inputs["Base Color"])
    return mat


def cornea_material():
    mat, bsdf = C.principled("MAT_Cornea", (1.0, 1.0, 1.0), roughness=0.0)
    bsdf.inputs["Transmission Weight"].default_value = 1.0
    bsdf.inputs["IOR"].default_value = 1.376
    return mat


def build():
    body = bpy.data.objects["CH_Body"]
    eye_mat, cornea_mat = eye_material(), cornea_material()
    centers = []
    for side, group in (("L", "helper-l-eye"), ("R", "helper-r-eye")):
        pts = helper_points(body, group)
        center = sum(pts, Vector()) / len(pts)
        radius = sum((p - center).length for p in pts) / len(pts)
        centers.append(center)
        mesh_object(f"EYE_{side}", sphere_bm(radius), center, eye_mat, "03_EYES_AND_TEETH")
        bm = sphere_bm(radius * 1.01)
        for v in bm.verts:  # corneal bulge in front of the iris
            d = v.co.normalized()
            v.co += d * radius * 0.16 * smoothstep(0.80, 1.0, -d.y)
        cornea = mesh_object(f"CORNEA_{side}", bm, center, cornea_mat, "03_EYES_AND_TEETH")
        cornea.visible_shadow = False  # keeps the iris from being shadowed by the glass
        print(f"EYE {side}: centre {tuple(round(c, 4) for c in center)}, radius {radius * 1000:.1f} mm")

    mid = (centers[0] + centers[1]) / 2
    print(f"IPD {(centers[0] - centers[1]).length * 1000:.1f} mm")
    bpy.data.objects["TGT_FACE"].location = (0, mid.y, mid.z - 0.03)
    bpy.data.objects["CAM_FACE_DETAIL"].location = (0, mid.y - 1.15, mid.z - 0.02)
    C.log("Eyes: sclera/iris/pupil eyeballs and bulged corneas fitted to MPFB eye helpers", M)
    C.save_checkpoint("eyes and corneas", M)


build()
