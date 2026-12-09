"""M1 previews: front, side, three-quarter and face renders tiled into one contact sheet.

Run: Blender -b <latest checkpoint> --python scripts/m1_previews.py
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common as C  # noqa: E402

VIEWS = [("CAM_FRONT_ORTHO", "m1_front"), ("CAM_SIDE_ORTHO", "m1_side"),
         ("CAM_THREE_QUARTER", "m1_three_quarter"), ("CAM_FACE_DETAIL", "m1_face")]

paths = [C.render(cam, name, size=(560, 700), samples=32) for cam, name in VIEWS]
print("SHEET", C.contact_sheet(paths, "m1_base_preview"))
