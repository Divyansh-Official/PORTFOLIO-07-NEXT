import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshSurfaceSampler } from "three/examples/jsm/math/MeshSurfaceSampler.js";

/**
 * Arc reactor model: "Arc Reactor Assembled" by OPREXT (CC BY 4.0)
 * https://sketchfab.com/3d-models/arc-reactor-assembled-d68a4e60d38f491f978f9a8ac2f05974
 *
 * Loads the glTF, turns it so its face looks at the viewer, centres it and
 * scales it to a diameter of 1. `sample()` returns surface points (area-weighted)
 * with their real material colours, for the particle morph to land on.
 */

export const ARC_URL = "/3dModel/arc-reactor/scene.gltf";

// The glTF export lost Sketchfab's look (most parts are plain white mirrors).
// Re-dress each part to match the original: gunmetal cage, copper coils,
// gold rims, blue accents, cyan glowing coil windows.
type Look = { color?: number; metal?: number; rough?: number; emissive?: number; ei?: number };
const LOOK: Record<string, Look> = {
  material_7:  { color: 0x0b3a44, metal: 0, rough: 0.3, emissive: 0x63f4ff, ei: 2.4 }, // coil windows (glow)
  material_12: { color: 0x0b3a44, metal: 0, rough: 0.3, emissive: 0x3feaff, ei: 3 },   // inner light ring
  // coil segments glow cyan (gold rims frame them), as in the original
  material_8:  { color: 0x123540, metal: 0.6, rough: 0.4, emissive: 0x1fd6ff, ei: 1.0 },
  material_5:  { color: 0xd4a548, metal: 1, rough: 0.32 },                            // gold rims
  material_6:  { color: 0xd4a548, metal: 1, rough: 0.32 },
  material_9:  { color: 0xd4a548, metal: 1, rough: 0.32 },
  material_10: { color: 0x8d9298, metal: 1, rough: 0.35 },                            // clamps
  material_35: { color: 0x2b2e34, metal: 0.85, rough: 0.42 },                         // outer cage
  material_37: { color: 0x1b1d21, metal: 0.8, rough: 0.5 },                           // back plate
  material_21: { color: 0x2f6bff, metal: 0.3, rough: 0.35 },                          // blue accents
  material_23: { color: 0x2f6bff, metal: 0.3, rough: 0.35 },
  material_22: { color: 0xc9ccd1, metal: 0.7, rough: 0.35 },
  material_24: { color: 0xc9ccd1, metal: 0.7, rough: 0.35 },
  material_4:  { color: 0xc9ccd1, metal: 0.6, rough: 0.35 },
  material_14: { color: 0xc9ccd1, metal: 0.6, rough: 0.35 },
  material_15: { color: 0x9ea4ad, metal: 0.75, rough: 0.35 },                         // inner silver rings
  material_16: { color: 0x9ea4ad, metal: 0.75, rough: 0.35 },
  material_25: { color: 0x9aa0a8, metal: 0.7, rough: 0.4 },
  material_26: { color: 0x9aa0a8, metal: 0.7, rough: 0.4 },
  material_30: { color: 0x3a3e45, metal: 0.8, rough: 0.45 },
  material_31: { color: 0x3a3e45, metal: 0.8, rough: 0.45 },
};

function dress(mat: THREE.MeshStandardMaterial) {
  const l = LOOK[mat.name];
  if (l) {
    if (l.color !== undefined) mat.color.setHex(l.color);
    if (l.metal !== undefined) mat.metalness = l.metal;
    if (l.rough !== undefined) mat.roughness = l.rough;
    if (l.emissive !== undefined) { mat.emissive.setHex(l.emissive); mat.emissiveIntensity = l.ei ?? 1; }
  } else {
    // remaining parts are perfect mirrors → brushed steel
    mat.roughness = Math.max(mat.roughness, 0.36);
    if (mat.metalness > 0.5) mat.color.multiplyScalar(0.62);
  }
  mat.needsUpdate = true;
}

export type ReactorPoints = {
  xy: Float32Array;  // x, y in units of the diameter, y down, origin at centre
  z: Float32Array;   // toward the viewer, same units
  col: Float32Array; // linear-ish RGB 0..1
};

export type ArcReactor = {
  object: THREE.Group;                 // ready to add to a scene (unit diameter)
  materials: THREE.Material[];
  sample: (n: number) => ReactorPoints;
};

type Part = {
  sampler: MeshSurfaceSampler;
  mesh: THREE.Mesh;
  color: THREE.Color;
  emissive: THREE.Color | null;
  map: { data: Uint8ClampedArray; w: number; h: number } | null;
};

function readTexture(tex: THREE.Texture | null): Part["map"] {
  const img = tex?.image as (CanvasImageSource & { width: number; height: number }) | undefined;
  if (!img || !img.width) return null;
  const w = Math.min(256, img.width), h = Math.min(256, img.height);
  const cv = document.createElement("canvas");
  cv.width = w; cv.height = h;
  const ctx = cv.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;
  ctx.drawImage(img, 0, 0, w, h);
  return { data: ctx.getImageData(0, 0, w, h).data, w, h };
}

export async function loadArcReactor(): Promise<ArcReactor> {
  const gltf = await new GLTFLoader().loadAsync(ARC_URL);
  const model = gltf.scene;

  // Face the viewer: the thinnest axis of the bounding box is the disc normal.
  model.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(model);
  const size = box.getSize(new THREE.Vector3());
  const pivot = new THREE.Group();
  pivot.add(model);
  if (size.x <= size.y && size.x <= size.z) pivot.rotation.y = -Math.PI / 2;
  else if (size.y <= size.x && size.y <= size.z) pivot.rotation.x = Math.PI / 2;
  pivot.updateMatrixWorld(true);

  // centre + unit diameter
  const box2 = new THREE.Box3().setFromObject(pivot);
  const s2 = box2.getSize(new THREE.Vector3());
  const c2 = box2.getCenter(new THREE.Vector3());
  const scale = 1 / Math.max(s2.x, s2.y);
  const root = new THREE.Group();
  pivot.position.sub(c2);
  const holder = new THREE.Group();
  holder.add(pivot);
  holder.scale.setScalar(scale);
  root.add(holder);
  root.updateMatrixWorld(true);

  const materials: THREE.Material[] = [];
  const parts: Part[] = [];
  const areas: number[] = [];
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();

  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const mat = mesh.material as THREE.MeshStandardMaterial;
    if (!materials.includes(mat)) {
      dress(mat);
      mat.userData.baseOpacity = mat.opacity;
      materials.push(mat);
    }
    if (mat.opacity < 0.05 || !mesh.visible) return; // invisible helper glass

    // world-space area (decides how many particles this part gets)
    const geo = mesh.geometry;
    const pos = geo.attributes.position;
    const idx = geo.index;
    const tri = idx ? idx.count / 3 : pos.count / 3;
    let area = 0;
    for (let t = 0; t < tri; t++) {
      const i0 = idx ? idx.getX(t * 3) : t * 3;
      const i1 = idx ? idx.getX(t * 3 + 1) : t * 3 + 1;
      const i2 = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;
      a.fromBufferAttribute(pos, i0).applyMatrix4(mesh.matrixWorld);
      b.fromBufferAttribute(pos, i1).applyMatrix4(mesh.matrixWorld);
      c.fromBufferAttribute(pos, i2).applyMatrix4(mesh.matrixWorld);
      area += b.sub(a).cross(c.sub(a)).length() / 2;
    }
    if (area <= 0) return;

    const em = mat.emissive && mat.emissive.getHex() !== 0 ? mat.emissive.clone() : null;
    parts.push({
      sampler: new MeshSurfaceSampler(mesh).build(),
      mesh,
      color: mat.color ? mat.color.clone() : new THREE.Color(1, 1, 1),
      emissive: em,
      map: readTexture(mat.map),
    });
    areas.push(area);
  });

  const cum: number[] = [];
  areas.reduce((acc, v, i) => (cum[i] = acc + v), 0);
  const total = cum[cum.length - 1] || 1;

  const p = new THREE.Vector3(), nrm = new THREE.Vector3(), uv = new THREE.Vector2();
  const col = new THREE.Color();
  const sample = (n: number): ReactorPoints => {
    const xy = new Float32Array(n * 2), z = new Float32Array(n), rgb = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const r = Math.random() * total;
      let lo = 0, hi = cum.length - 1;
      while (lo < hi) { const m = (lo + hi) >> 1; if (cum[m] < r) lo = m + 1; else hi = m; }
      const part = parts[lo];
      part.sampler.sample(p, nrm, undefined, uv);
      p.applyMatrix4(part.mesh.matrixWorld);
      xy[i * 2] = p.x;
      xy[i * 2 + 1] = -p.y;
      z[i] = p.z;

      col.copy(part.color);
      if (part.map) {
        const u = ((uv.x % 1) + 1) % 1, v = ((uv.y % 1) + 1) % 1;
        const px = Math.min(part.map.w - 1, (u * part.map.w) | 0);
        const py = Math.min(part.map.h - 1, (v * part.map.h) | 0);
        const k = (py * part.map.w + px) * 4;
        col.r *= part.map.data[k] / 255;
        col.g *= part.map.data[k + 1] / 255;
        col.b *= part.map.data[k + 2] / 255;
      }
      if (part.emissive) col.copy(part.emissive).multiplyScalar(1.2);
      // lift very dark metal a little so the particles still read on a dark background
      const lum = col.r * 0.3 + col.g * 0.59 + col.b * 0.11;
      if (lum < 0.18) col.lerp(new THREE.Color(0.32, 0.35, 0.42), 0.6);
      rgb[i * 3] = col.r; rgb[i * 3 + 1] = col.g; rgb[i * 3 + 2] = col.b;
    }
    return { xy, z, col: rgb };
  };

  return { object: root, materials, sample };
}

/** Stand-in reactor (concentric rings + core) used until the model has loaded. */
export function fallbackReactor(n: number): ReactorPoints {
  const xy = new Float32Array(n * 2), z = new Float32Array(n), col = new Float32Array(n * 3);
  const rings = [0.12, 0.22, 0.34, 0.44, 0.5];
  for (let i = 0; i < n; i++) {
    const ring = rings[(Math.random() * rings.length) | 0];
    const ang = Math.random() * Math.PI * 2;
    const rr = ring * (0.96 + Math.random() * 0.08);
    xy[i * 2] = Math.cos(ang) * rr;
    xy[i * 2 + 1] = Math.sin(ang) * rr;
    z[i] = (0.5 - ring) * 0.15;
    const cyan = ring < 0.25;
    col[i * 3] = cyan ? 0.4 : 0.75;
    col[i * 3 + 1] = cyan ? 0.95 : 0.78;
    col[i * 3 + 2] = cyan ? 1.0 : 0.82;
  }
  return { xy, z, col };
}
