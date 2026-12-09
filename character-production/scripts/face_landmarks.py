"""Detect MediaPipe's 478 face landmarks in photos (runs in character-production/.venv).

Usage: .venv/bin/python scripts/face_landmarks.py OUT_DIR IMAGE [IMAGE ...]

Writes OUT_DIR/<image name>.landmarks.json with normalized landmarks (x and y as fractions
of the image, z as relative depth), the facial transformation matrix and expression scores.
"""
import json
import os
import sys

import mediapipe as mp
from mediapipe.tasks import python as mp_tasks
from mediapipe.tasks.python import vision

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MODEL = os.path.join(ROOT, "tools", "face_landmarker.task")


def main(out_dir, images):
    os.makedirs(out_dir, exist_ok=True)
    options = vision.FaceLandmarkerOptions(
        base_options=mp_tasks.BaseOptions(model_asset_path=MODEL),
        output_face_blendshapes=True,
        output_facial_transformation_matrixes=True,
        num_faces=1,
    )
    with vision.FaceLandmarker.create_from_options(options) as detector:
        for path in images:
            image = mp.Image.create_from_file(path)
            result = detector.detect(image)
            name = os.path.splitext(os.path.basename(path))[0]
            if not result.face_landmarks:
                print(f"{name}: no face found")
                continue
            matrices = result.facial_transformation_matrixes
            shapes = result.face_blendshapes
            data = {
                "image": os.path.abspath(path),
                "width": image.width,
                "height": image.height,
                "landmarks": [[p.x, p.y, p.z] for p in result.face_landmarks[0]],
                "matrix": [list(map(float, row)) for row in matrices[0]] if matrices else None,
                "blendshapes": {b.category_name: round(b.score, 3) for b in shapes[0]} if shapes else {},
            }
            with open(os.path.join(out_dir, name + ".landmarks.json"), "w") as f:
                json.dump(data, f)
            print(f"{name}: {len(data['landmarks'])} landmarks ({image.width}x{image.height})")


if __name__ == "__main__":
    if len(sys.argv) < 3:
        sys.exit(__doc__)
    main(sys.argv[1], sys.argv[2:])
