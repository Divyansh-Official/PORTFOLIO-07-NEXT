import { useEffect, type RefObject } from "react";
import * as THREE from "three";
import gsap from "gsap";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { loadArcReactor, fallbackReactor, type ArcReactor, type ReactorPoints } from "./arcReactorModel";

/**
 * Scroll-driven 3D particle morph.
 *
 * Each pair dissolves its SOURCE text into particles as the hero scrolls, flies
 * them through 3D space (burst + swirl + rotation + perspective, sagging
 * downward) and reassembles them as the TARGET text in the dark-zone frame.
 *
 * Both texts are real DOM elements. Particles are sampled from them by drawing
 * every character at its exact on-screen box, so they line up with the DOM text
 * at both ends; the DOM texts crossfade with the particles at the start/end.
 * Both anchors are read from the DOM every frame, so header parallax and scroll
 * are followed exactly. No WebGL / reduced motion → plain crossfade.
 */

export type MorphPair = {
  src: RefObject<HTMLElement | null>;
  tgt: RefObject<HTMLElement | null>;
  mode: "stroke" | "fill" | "box"; // box = a button: its outline/fill + label
  srcFade?: RefObject<HTMLElement | null>; // element whose opacity fades out (default: src)
  tgtModel?: boolean; // target is the 3D arc reactor, laid out in the tgt element's box
  restParticles?: boolean; // show the text as its particle copy even at rest (DOM text hidden once ready)
  tgtFade?: RefObject<HTMLElement | null>; // element whose opacity fades in (default: tgt)
  count: number;   // particle count
  size: number;    // point size in CSS px at rest
  colA: string;    // colour at the source
  colB: string;    // colour at the target
  from: number;    // hero-scroll progress where the flight starts
  to: number;      // hero-scroll progress where it has fully landed
};

const SRC_FADE: [number, number] = [0.003, 0.035];   // source DOM text → particles
const PART_OUT: [number, number] = [0.93, 0.99];   // particles → target DOM text
const TGT_IN: [number, number] = [0.9, 0.98];
// Arc reactor: particles pour down onto the chest early, then the solid model takes over.
// The particles wait as a loose cloud on the chest, and only start BUILDING the
// reactor once the dark image covers most of the screen (raw 0.65); then the
// solid model takes over.
const BUILD: [number, number] = [0.5, 0.63];
const MODEL_OUT: [number, number] = [0.64, 0.72];
const MODEL_IN: [number, number] = [0.62, 0.7];
const MAX_N = 36000; // particles per text (enough to tile the glyphs solidly)

const ss = (a: number, b: number, x: number) => {
  const t = Math.min(Math.max((x - a) / (b - a), 0), 1);
  return t * t * (3 - 2 * t);
};

type Sample = {
  pts: Float32Array; n: number; w: number; h: number; text: string;
  z?: Float32Array;    // per-point depth (3D targets)
  col?: Float32Array;  // per-point colour (3D targets)
  model?: boolean;     // built from the real model (vs the stand-in)
  key?: string;        // where the glyphs sat inside the box when sampled
  area?: number;       // lit area in CSS px² (to size resting dots so they tile solidly)
};

/** Glyph layout signature: changes while entrance tweens are still moving the text. */
function layoutKey(el: HTMLElement): string {
  const r = el.getBoundingClientRect();
  const rg = document.createRange();
  rg.selectNodeContents(el);
  const parts = [r.width, r.height];
  for (const c of Array.from(rg.getClientRects()).slice(0, 12)) {
    parts.push(c.left - r.left, c.top - r.top, c.width, c.height);
  }
  return parts.map((v) => Math.round(v)).join(",");
}

/** Arc reactor points laid out in a box of `d` px (centre of the box = centre of the reactor). */
function reactorSample(rp: ReactorPoints, d: number, model: boolean): Sample {
  const n = rp.z.length;
  const pts = new Float32Array(n * 2), z = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    pts[i * 2] = d / 2 + rp.xy[i * 2] * d;
    pts[i * 2 + 1] = d / 2 + rp.xy[i * 2 + 1] * d;
    z[i] = rp.z[i] * d;
  }
  return { pts, n, w: d, h: d, text: "", z, col: rp.col, model };
}

// Button icons (inline SVG) rasterised once, so the particles include them too.
const iconCache = new Map<string, HTMLImageElement>();
function iconImage(svg: SVGSVGElement): HTMLImageElement | null {
  const xml = new XMLSerializer().serializeToString(svg).replace(/currentColor/g, "#fff");
  let img = iconCache.get(xml);
  if (!img) {
    img = new Image();
    img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(xml);
    iconCache.set(xml, img);
  }
  return img.complete && img.naturalWidth ? img : null;
}

/** Draw each character of `el` at its real layout box, then collect lit pixels. */
function sampleText(el: HTMLElement, mode: MorphPair["mode"]): Sample | null {
  const r = el.getBoundingClientRect();
  if (r.width < 2 || r.height < 2) return null;
  const pad = 24;
  const k = Math.min(window.devicePixelRatio || 1, 2); // sample at screen resolution
  const W = Math.ceil((r.width + pad * 2) * k), H = Math.ceil((r.height + pad * 2) * k);
  const cv = document.createElement("canvas");
  cv.width = W; cv.height = H;
  const ctx = cv.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;
  ctx.scale(k, k);
  ctx.fillStyle = ctx.strokeStyle = "#fff";
  ctx.lineJoin = "round";
  ctx.textAlign = "center";

  // Buttons: draw the box itself; a solid button gets its label knocked out.
  let knockout = false;
  if (mode === "box") {
    const cs = getComputedStyle(el);
    const rad = parseFloat(cs.borderTopLeftRadius) || 0;
    const bg = cs.backgroundColor.match(/[\d.]+/g)?.map(Number) || [0, 0, 0, 0];
    const solid = (bg.length < 4 ? 1 : bg[3]) > 0.4;
    ctx.beginPath();
    ctx.roundRect(pad, pad, r.width, r.height, rad);
    if (solid) { ctx.fill(); knockout = true; }
    else { ctx.lineWidth = 2; ctx.stroke(); }
    if (knockout) ctx.globalCompositeOperation = "destination-out";
  }

  const range = document.createRange();
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const txt = node.textContent || "";
    const pe = node.parentElement;
    if (!pe) continue;
    const cs = getComputedStyle(pe);
    const fs = parseFloat(cs.fontSize);
    const vertical = cs.writingMode.startsWith("vertical");
    ctx.font = `${cs.fontWeight} ${fs}px ${cs.fontFamily}`;
    // same outline weight the browser draws (-webkit-text-stroke)
    const sw = parseFloat((cs as CSSStyleDeclaration & { webkitTextStrokeWidth?: string }).webkitTextStrokeWidth || "0");
    ctx.lineWidth = sw > 0 ? sw : Math.max(2, fs * 0.035);
    for (let i = 0; i < txt.length; i++) {
      let ch = txt[i];
      if (!ch.trim()) continue;
      if (cs.textTransform === "uppercase") ch = ch.toUpperCase();
      range.setStart(node, i);
      range.setEnd(node, i + 1);
      const b = range.getBoundingClientRect();
      if (!b.width || !b.height) continue;
      const x = b.left - r.left + pad + b.width / 2;
      let y: number;
      if (vertical) {
        ctx.textBaseline = "middle";
        y = b.top - r.top + pad + b.height / 2;
      } else {
        // put the alphabetic baseline where CSS puts it inside the content box
        ctx.textBaseline = "alphabetic";
        const m = ctx.measureText(ch);
        const asc = m.fontBoundingBoxAscent || fs * 0.8;
        const desc = m.fontBoundingBoxDescent || fs * 0.2;
        y = b.top - r.top + pad + (b.height * asc) / (asc + desc);
      }
      if (mode === "stroke") ctx.strokeText(ch, x, y);
      else ctx.fillText(ch, x, y);
    }
  }

  // icons inside buttons, at their real boxes
  let pending = false;
  for (const svg of Array.from(el.querySelectorAll("svg"))) {
    const b = svg.getBoundingClientRect();
    if (!b.width) continue;
    const img = iconImage(svg as SVGSVGElement);
    if (img) ctx.drawImage(img, b.left - r.left + pad, b.top - r.top + pad, b.width, b.height);
    else pending = true;
  }

  const data = ctx.getImageData(0, 0, W, H).data;
  const lit: number[] = [];
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (data[(y * W + x) * 4 + 3] > 100) lit.push((x + 0.5) / k - pad, (y + 0.5) / k - pad);
    }
  }
  const n = lit.length / 2;
  if (!n) return null;
  // shuffle pairs so any prefix is an even spread over the glyphs
  const pts = new Float32Array(lit);
  for (let i = n - 1; i > 0; i--) {
    const j = (Math.random() * (i + 1)) | 0;
    const ax = pts[i * 2], ay = pts[i * 2 + 1];
    pts[i * 2] = pts[j * 2]; pts[i * 2 + 1] = pts[j * 2 + 1];
    pts[j * 2] = ax; pts[j * 2 + 1] = ay;
  }
  return { pts, n, w: r.width, h: r.height, text: el.textContent || "", key: layoutKey(el) + (pending ? "|icons-loading" : ""), area: n / (k * k) };
}

const vertexShader = /* glsl */ `
  uniform vec2 uView;
  uniform vec2 uSrc, uTgt, uSrcSize, uTgtSize;
  uniform float uProg, uTime, uAlpha, uSize, uPR;
  uniform vec3 uColA, uColB;
  uniform float uTgtCol, uTgtAlpha, uRest;
  uniform float uBuild; // 0 = loose cloud around the target, 1 = exact target shape
  uniform float uAsm;       // intro: 0 = scattered dust, 1 = assembled into the text
  uniform sampler2D uTrail; // cursor wake: rg = motion (px), b = energy; decays → particles re-form
  attribute float aTgtZ;  // target depth (3D model targets)
  attribute vec3 aTgtCol; // target colour (3D model targets)
  attribute vec2 aSrc;
  attribute vec2 aTgt;
  attribute vec4 aRnd;   // x delay, y spin dir, z size, w phase
  attribute vec3 aMid;   // 3D burst offset (sags downward)
  varying vec3 vCol;
  varying float vA;
  varying float vHard;

  float ease(float t) { return t < 0.5 ? 4.0 * t * t * t : 1.0 - pow(-2.0 * t + 2.0, 3.0) / 2.0; }

  void main() {
    // aRnd.x = launch order (lowest glyph parts leave first → the text pours down)
    float t = clamp((uProg - aRnd.x * 0.4) / 0.6, 0.0, 1.0);
    float e = ease(t);
    float arc = sin(3.14159265 * e);          // 0 at both ends → exact text

    // intro assembly: each particle flies in from scattered 3D dust to its glyph spot
    float ta = clamp((uAsm - aRnd.w * 0.45) / 0.55, 0.0, 1.0);
    float ea = 1.0 - pow(1.0 - ta, 3.0);
    float sa = aRnd.y * 6.2831853 + aRnd.x * 9.0;
    vec2 A = uSrc + aSrc + vec2(cos(sa), sin(sa)) * (90.0 + aRnd.z * 320.0) * (1.0 - ea);
    // Until the build starts, the destination is a slowly swirling cloud around
    // the target instead of its exact shape.
    vec2 tc = uTgt + uTgtSize * 0.5;
    float ca = aRnd.w * 6.2831853 + uTime * (0.25 + aRnd.y * 0.35);
    float cr = (0.12 + pow(aRnd.z, 0.7) * 0.85) * uTgtSize.x; // dense glowing core, soft edge
    vec2 cloud = tc + vec2(cos(ca), sin(ca)) * cr;
    float cz = (aRnd.x - 0.5) * uTgtSize.x * 1.6;
    float b = uBuild * uBuild * (3.0 - 2.0 * uBuild);
    vec2 B = mix(cloud, uTgt + aTgt, b);
    vec3 p = vec3(mix(A, B, e), (aTgtZ * b + cz * (1.0 - b)) * e * (1.0 - b * (1.0 - arc)));
    p += aMid * arc;
    p.z += (aRnd.z - 0.45) * 700.0 * (1.0 - ea);

    float ph = aRnd.w * 6.2831853 + uTime * 0.9;
    p.x += sin(ph + e * 7.0) * 14.0 * arc;
    p.y += cos(ph * 1.3 + e * 5.0) * 14.0 * arc;
    p.z += sin(ph * 0.7 + e * 4.0) * 60.0 * arc;

    // swing the cloud around a vertical axis through its centre
    vec2 C = mix(uSrc + uSrcSize * 0.5, uTgt + uTgtSize * 0.5, e);
    float ang = arc * 0.5 * (aRnd.y > 0.5 ? 1.0 : 0.85);
    float cs = cos(ang), sn = sin(ang);
    float dx = p.x - C.x;
    p.x = C.x + dx * cs - p.z * sn;
    p.z = dx * sn + p.z * cs;

    // perspective around the viewport centre
    float focal = 900.0;
    float s = focal / max(focal - p.z, 120.0);
    vec2 sc = uView * 0.5 + (p.xy - uView * 0.5) * s;

    // ── cursor wake: where the cursor moved, particles are flung in varied
    // directions (its motion, fanned out per particle, plus a random scatter);
    // the wake fades, so they glide back and re-form — even if it stays still.
    vec4 wake = texture2D(uTrail, vec2(sc.x / uView.x, 1.0 - sc.y / uView.y));
    float fan = (aRnd.w - 0.5) * 2.6;                       // ±75° spread
    float cf = cos(fan), sf = sin(fan);
    vec2 flow = vec2(wake.r * cf - wake.g * sf, wake.r * sf + wake.g * cf);
    float ra = aRnd.y * 6.2831853 + aRnd.x * 3.0;
    vec2 scatter = vec2(cos(ra), sin(ra));
    sc += flow * (0.8 + aRnd.z * 1.4)
        + scatter * wake.b * (12.0 + aRnd.w * 26.0);
    gl_Position = vec4(sc.x / uView.x * 2.0 - 1.0, 1.0 - sc.y / uView.y * 2.0, 0.0, 1.0);
    // at rest: uniform dots sized to tile the glyph solidly = looks exactly like the text
    float loose = max(smoothstep(0.0, 0.2, e) * (1.0 - smoothstep(0.85, 1.0, e) * b), 1.0 - smoothstep(0.75, 1.0, ta));
    gl_PointSize = mix(uRest, uSize * (0.7 + aRnd.z * 0.6), loose) * s * uPR * (1.0 + arc * 1.6) * (1.0 + (1.0 - b) * e * 0.7);
    vHard = 1.0 - loose;

    vCol = mix(uColA, mix(uColB, aTgtCol, uTgtCol * b), smoothstep(0.25, 0.75, e)); // cyan cloud → real colours as it builds
    vA = uAlpha * mix(1.0, 0.75 + 0.25 * aRnd.z, loose) * clamp(s, 0.5, 1.5) * mix(1.0, uTgtAlpha, e) * smoothstep(0.0, 0.35, ta);
  }
`;

const fragmentShader = /* glsl */ `
  varying vec3 vCol;
  varying float vA;
  varying float vHard;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    float soft = smoothstep(0.5, 0.0, d);
    soft = min(1.0, soft * soft + smoothstep(0.2, 0.0, d) * 0.6);
    float hard = 1.0 - smoothstep(0.38, 0.5, d);
    float a = mix(soft, hard, vHard) * vA;
    if (a < 0.01) discard;
    gl_FragColor = vec4(vCol * a, a); // premultiplied, normal blending (true colours, no blow-out)
  }
`;

type Live = {
  pair: MorphPair;
  home?: { x: number; y: number }; // source position at the top of the page
  homeTop?: number;                // pin reference top when home was captured
  pinRef?: HTMLElement;            // nearest moving ancestor (parallaxed .hero-header, else hero)
  fade?: number;                   // time-smoothed source opacity (1 = text, 0 = particles)
  sampledAt?: number;              // when the source was last (re)sampled
  asmStart?: number;               // when the intro assembly began
  src?: Sample | null;
  tgt?: Sample | null;
  points?: THREE.Points;
  mat?: THREE.ShaderMaterial;
};

export function useParticleMorph(
  heroRef: RefObject<HTMLElement | null>,
  canvasRef: RefObject<HTMLCanvasElement | null>,
  pairs: MorphPair[]
) {
  useEffect(() => {
    const hero = heroRef.current;
    const canvas = canvasRef.current;
    if (!hero || !canvas) return;

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let renderer: THREE.WebGLRenderer | null = null;
    if (!reduced) {
      try {
        renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: false, premultipliedAlpha: true });
        renderer.setClearColor(0x000000, 0);
      } catch {
        renderer = null;
      }
    }
    const pr = Math.min(window.devicePixelRatio, 2);
    const scene = new THREE.Scene();
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const view = new THREE.Vector2(window.innerWidth, window.innerHeight);
    const resizeRenderer = () => {
      view.set(window.innerWidth, window.innerHeight);
      if (renderer) {
        renderer.setPixelRatio(pr);
        renderer.setSize(view.x, view.y, false);
      }
    };
    resizeRenderer();

    const live: Live[] = pairs.map((pair) => ({ pair }));
    // ── Cursor wake field (screen-space, ping-pong). Each frame: previous × decay
    // (slightly blurred so it spreads softly) + a splat of the cursor's motion.
    const TW = 192;
    const mkRT = () => new THREE.WebGLRenderTarget(TW, Math.max(8, Math.round(TW * view.y / view.x)), {
      type: THREE.HalfFloatType, format: THREE.RGBAFormat,
      minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false,
    });
    let trailA = mkRT(), trailB = mkRT();
    const trailTex = () => trailA.texture;
    const trailMat = new THREE.ShaderMaterial({
      blending: THREE.NoBlending, depthTest: false, depthWrite: false,
      uniforms: {
        uPrev: { value: trailB.texture },
        uMouse: { value: new THREE.Vector2(-10, -10) }, // uv
        uVel: { value: new THREE.Vector2() },           // px/frame, y down
        uAspect: { value: view.x / view.y },
        uRadius: { value: 0.045 },
        uTexel: { value: new THREE.Vector2(1 / TW, 1 / TW) },
        uDecay: { value: 0.95 },
      },
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D uPrev; uniform vec2 uMouse, uVel, uTexel;
        uniform float uAspect, uRadius, uDecay;
        varying vec2 vUv;
        void main() {
          vec4 p = texture2D(uPrev, vUv) * 0.6
                 + (texture2D(uPrev, vUv + vec2(uTexel.x, 0.0)) + texture2D(uPrev, vUv - vec2(uTexel.x, 0.0))
                  + texture2D(uPrev, vUv + vec2(0.0, uTexel.y)) + texture2D(uPrev, vUv - vec2(0.0, uTexel.y))) * 0.1;
          p *= uDecay;
          float speed = length(uVel);
          vec2 d = (vUv - uMouse) * vec2(uAspect, 1.0);
          float r = uRadius * (1.0 + min(speed, 40.0) / 40.0 * 0.8);   // faster → wider wake
          float g = exp(-dot(d, d) / (r * r));
          p.rg += uVel * g * 0.55;
          p.b  += min(speed, 30.0) / 30.0 * g * 0.35;
          p.rg = clamp(p.rg, vec2(-60.0), vec2(60.0));
          p.b = min(p.b, 1.6);
          gl_FragColor = p;
        }`,
    });
    const trailScene = new THREE.Scene();
    trailScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), trailMat));
    const lastPtr = { x: -1e4, y: -1e4 };
    const stepTrail = (dt: number) => {
      if (!renderer) return;
      const inside = pointer.x > -1e3;
      const tu = trailMat.uniforms;
      if (inside && lastPtr.x > -1e3) {
        tu.uVel.value.set(
          Math.max(-60, Math.min(60, pointer.x - lastPtr.x)),
          Math.max(-60, Math.min(60, pointer.y - lastPtr.y)));
      } else tu.uVel.value.set(0, 0);
      lastPtr.x = pointer.x; lastPtr.y = pointer.y;
      tu.uMouse.value.set(inside ? pointer.x / view.x : -10, inside ? 1 - pointer.y / view.y : -10);
      tu.uAspect.value = view.x / view.y;
      tu.uDecay.value = Math.exp(-dt / 0.32); // time-based: re-forms in ~1s at any frame rate
      tu.uTexel.value.set(1 / trailA.width, 1 / trailA.height);
      // read last frame (A) → write new (B), then swap so A is current
      tu.uPrev.value = trailA.texture;
      renderer.setRenderTarget(trailB);
      renderer.render(trailScene, camera);
      renderer.setRenderTarget(null);
      const t = trailA; trailA = trailB; trailB = t;
    };

    // ── The real arc reactor mesh (fades in where the particles land) ──────────
    const anchorPair = pairs.find((p) => p.tgtModel);
    let reactor: ArcReactor | null = null;
    const meshScene = new THREE.Scene();
    // Orthographic, in CSS pixels: the reactor is seen dead-on wherever it sits on screen.
    const meshCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 6000);
    const fitCam = () => {
      meshCam.left = -view.x / 2; meshCam.right = view.x / 2;
      meshCam.top = view.y / 2; meshCam.bottom = -view.y / 2;
      meshCam.position.set(0, 0, 3000);
      meshCam.updateProjectionMatrix();
    };
    fitCam();
    let glow: THREE.Sprite | null = null;
    let bloom: THREE.Sprite | null = null; // wide cyan light spill over the chest
    const reactorRig = new THREE.Group(); // positioned/tilted every frame
    meshScene.add(reactorRig);
    if (renderer && anchorPair) {
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 0.85;
      const pmrem = new THREE.PMREMGenerator(renderer);
      meshScene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      meshScene.environmentIntensity = 0.7;
      pmrem.dispose();
      const key = new THREE.DirectionalLight(0xffffff, 0.9);
      key.position.set(-300, 400, 800);
      meshScene.add(key);
      meshScene.add(new THREE.AmbientLight(0x8899ff, 0.4));

      // soft cyan bloom behind the core
      const gc = document.createElement("canvas");
      gc.width = gc.height = 128;
      const g = gc.getContext("2d")!;
      const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
      grad.addColorStop(0, "rgba(40,200,255,0.15)");
      grad.addColorStop(0.32, "rgba(70,225,255,0.35)");
      grad.addColorStop(0.5, "rgba(110,245,255,0.85)");
      grad.addColorStop(0.68, "rgba(40,190,255,0.3)");
      grad.addColorStop(1, "rgba(0,120,255,0)");
      g.fillStyle = grad;
      g.fillRect(0, 0, 128, 128);
      glow = new THREE.Sprite(new THREE.SpriteMaterial({
        map: new THREE.CanvasTexture(gc), blending: THREE.AdditiveBlending,
        depthWrite: false, depthTest: false, transparent: true, toneMapped: false,
      }));
      glow.renderOrder = -1; // behind the model, so it halos instead of washing it out
      reactorRig.add(glow);

      const bc = document.createElement("canvas");
      bc.width = bc.height = 256;
      const b2 = bc.getContext("2d")!;
      const bg = b2.createRadialGradient(128, 128, 0, 128, 128, 128);
      bg.addColorStop(0, "rgba(90,230,255,0.75)");
      bg.addColorStop(0.15, "rgba(50,200,255,0.42)");
      bg.addColorStop(0.4, "rgba(20,140,255,0.14)");
      bg.addColorStop(1, "rgba(0,80,255,0)");
      b2.fillStyle = bg;
      b2.fillRect(0, 0, 256, 256);
      bloom = new THREE.Sprite(new THREE.SpriteMaterial({
        map: new THREE.CanvasTexture(bc), blending: THREE.AdditiveBlending,
        depthWrite: false, depthTest: false, transparent: true, toneMapped: false,
      }));
      bloom.renderOrder = -2;
      reactorRig.add(bloom);

      loadArcReactor().then((r) => {
        reactor = r;
        for (const m of r.materials) {
          m.transparent = true;
          m.depthWrite = true;
        }
        reactorRig.add(r.object);
      }).catch((e) => console.warn("arc reactor failed to load", e));
    }

    // Keep the source texts visually pinned where they sat at the top while they
    // dissolve, so the DOM text and its particles overlap exactly (no drift/jump).
    // Runs from Lenis' scroll callback (same frame as the scroll) and every tick.
    const pin = () => {
      for (const L of live) {
        if (L.homeTop === undefined || !L.pinRef) continue;
        const fe = L.pair.srcFade?.current ?? L.pair.src.current;
        if (!fe) continue;
        // The header has a laggy scrubbed parallax: measure the ancestor that
        // actually moves, so scroll + parallax are both cancelled exactly.
        const dy = L.homeTop - L.pinRef.getBoundingClientRect().top;
        fe.style.translate = Math.abs(dy) > 0.01 ? `0 ${dy}px` : "";
      }
    };
    // after GSAP has applied this frame's scrub (same frame, no lag)
    gsap.ticker.add(pin);
    // hover → the reactor spins slowly about Z; leave → it slows down and keeps its angle
    const pointer = { x: -1e4, y: -1e4 };
    const onPointer = (e: PointerEvent) => { pointer.x = e.clientX; pointer.y = e.clientY; };
    const onLeave = () => { pointer.x = pointer.y = -1e4; };
    window.addEventListener("pointermove", onPointer, { passive: true });
    document.documentElement.addEventListener("pointerleave", onLeave);
    const spin = { angle: 0, speed: 0 };

    let unLenis: (() => void) | null = null;
    const bindLenis = () => {
      if (unLenis) return;
      const lenis = (window as unknown as { __lenis?: { on: (e: string, f: () => void) => () => void } }).__lenis;
      if (lenis?.on) unLenis = lenis.on("scroll", pin);
    };

    const build = (L: Live) => {
      const s = L.src!, t = L.tgt!;
      const N = Math.min(MAX_N, Math.max(L.pair.count, s.n));
      const aSrc = new Float32Array(N * 2), aTgt = new Float32Array(N * 2);
      const aRnd = new Float32Array(N * 4), aMid = new Float32Array(N * 3);
      const aTgtZ = new Float32Array(N), aTgtCol = new Float32Array(N * 3);
      // Pair particles by their relative position along each text's long axis, so
      // the cloud keeps the text's silhouette while it travels (a coherent morph
      // instead of random criss-crossing dust).
      const order = (S: Sample) => {
        const vert = S.h > S.w;
        const idx = Array.from({ length: N }, (_, i) => i % S.n);
        const key = (k: number) =>
          vert ? S.pts[k * 2 + 1] / S.h + (S.pts[k * 2] / S.w) * 0.02
               : S.pts[k * 2] / S.w + (S.pts[k * 2 + 1] / S.h) * 0.02;
        return idx.sort((a, b) => key(a) - key(b));
      };
      const so = order(s), to = order(t);
      for (let i = 0; i < N; i++) {
        const si = so[i] * 2, ti = to[i] * 2;
        aSrc[i * 2] = s.pts[si]; aSrc[i * 2 + 1] = s.pts[si + 1];
        aTgt[i * 2] = t.pts[ti]; aTgt[i * 2 + 1] = t.pts[ti + 1];
        if (t.z) aTgtZ[i] = t.z[ti / 2];
        if (t.col) {
          aTgtCol[i * 3] = t.col[(ti / 2) * 3];
          aTgtCol[i * 3 + 1] = t.col[(ti / 2) * 3 + 1];
          aTgtCol[i * 3 + 2] = t.col[(ti / 2) * 3 + 2];
        }
        // launch order: lower parts of the text leave first (towards the chest below)
        const yn = s.h > 0 ? s.pts[si + 1] / s.h : Math.random();
        aRnd[i * 4] = Math.min(1, Math.max(0, (1 - yn) * 0.75 + Math.random() * 0.25));
        aRnd[i * 4 + 1] = Math.random();
        aRnd[i * 4 + 2] = Math.random();
        aRnd[i * 4 + 3] = Math.random();
        const ang = Math.random() * Math.PI * 2;
        const rad = 10 + Math.random() * 45;
        aMid[i * 3] = Math.cos(ang) * rad;
        aMid[i * 3 + 1] = Math.sin(ang) * rad * 0.6 + 20 + Math.random() * 60; // drifts down
        aMid[i * 3 + 2] = (Math.random() - 0.5) * 260;
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(N * 3), 3));
      geo.setAttribute("aSrc", new THREE.BufferAttribute(aSrc, 2));
      geo.setAttribute("aTgt", new THREE.BufferAttribute(aTgt, 2));
      geo.setAttribute("aRnd", new THREE.BufferAttribute(aRnd, 4));
      geo.setAttribute("aMid", new THREE.BufferAttribute(aMid, 3));
      geo.setAttribute("aTgtZ", new THREE.BufferAttribute(aTgtZ, 1));
      geo.setAttribute("aTgtCol", new THREE.BufferAttribute(aTgtCol, 3));

      if (!L.mat) {
        L.mat = new THREE.ShaderMaterial({
          vertexShader,
          fragmentShader,
          transparent: true,
          depthTest: false,
          depthWrite: false,
          blending: THREE.NormalBlending,
          premultipliedAlpha: true,
          uniforms: {
            uView: { value: view },
            uSrc: { value: new THREE.Vector2() },
            uTgt: { value: new THREE.Vector2() },
            uSrcSize: { value: new THREE.Vector2() },
            uTgtSize: { value: new THREE.Vector2() },
            uProg: { value: 0 },
            uTime: { value: 0 },
            uAlpha: { value: 0 },
            uSize: { value: L.pair.size },
            uPR: { value: pr },
            uColA: { value: new THREE.Color(L.pair.colA) },
            uColB: { value: new THREE.Color(L.pair.colB) },
            uTgtCol: { value: 0 },
            // many clouds pile onto one small reactor → dim them as they land
            uTgtAlpha: { value: 1 },
            uRest: { value: 1.5 },
            uBuild: { value: L.pair.tgtModel ? 0 : 1 },
            uTrail: { value: trailTex() },
            uAsm: { value: L.pair.restParticles ? 0 : 1 },
          },
        });
      }
      if (L.points) {
        L.points.geometry.dispose();
        L.points.geometry = geo;
      } else {
        L.points = new THREE.Points(geo, L.mat);
        L.points.frustumCulled = false;
        scene.add(L.points);
      }
      L.mat.uniforms.uSrcSize.value.set(s.w, s.h);
      L.mat.uniforms.uTgtSize.value.set(t.w, t.h);
      L.mat.uniforms.uTgtCol.value = t.col ? 1 : 0;
      // resting dot diameter that tiles the lit glyph area with N dots (+ overlap)
      const cover = Math.sqrt((s.area ?? s.n) / N);
      L.mat.uniforms.uRest.value = Math.max(1.1, cover * 1.8);
    };

    const ensure = (L: Live, idle = false) => {
      const se = L.pair.src.current, te = L.pair.tgt.current;
      if (!se || !te) return false;
      const stale = !L.src || !L.tgt || L.src.text !== (se.textContent || "")
        // model finished loading — swap only while nothing is on screen, never mid-flight
        || (idle && L.pair.tgtModel && !!reactor && !L.tgt.model)
        // text was sampled mid-entrance-animation → resample once it has settled
        || (idle && L.src.key !== layoutKey(se));
      if (stale) {
        L.src = sampleText(se, L.pair.mode);
        L.sampledAt = performance.now();
        if (L.pair.tgtModel) {
          const d = te.getBoundingClientRect().width;
          const n = L.pair.count;
          L.tgt = d > 0 ? reactorSample(reactor ? reactor.sample(n) : fallbackReactor(n), d, !!reactor) : null;
        } else {
          L.tgt = sampleText(te, L.pair.mode);
        }
        if (!L.src || !L.tgt) return false;
        build(L);
      }
      return true;
    };

    let raf = 0;
    let drawn = false;
    let lastWarm = 0;
    const t0 = performance.now();

    const splashDone = () => !!(window as Window & { __heroSplashDone?: boolean }).__heroSplashDone;
    let last = performance.now();
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
      last = now;
      const hr = hero.getBoundingClientRect();
      const max = Math.max(1, hero.offsetHeight - window.innerHeight);
      const raw = Math.min(Math.max(-hr.top / max, 0), 1);
      if (hr.bottom < 0) {
        if (drawn && renderer) { renderer.clear(); drawn = false; }
        return;
      }

      // Pre-sample everything while the page sits at the top, so the first scroll
      // frame doesn't stall (and the model swap never happens mid-flight).
      if (renderer && raw < 0.002 && now - lastWarm > 500) {
        lastWarm = now;
        for (const L of live) ensure(L, true);
      }

      bindLenis();
      pin();

      let any = false;
      for (const L of live) {
        const se = L.pair.src.current, te = L.pair.tgt.current;
        if (!se || !te) continue;
        const fe = L.pair.srcFade?.current ?? se;
        const tf = L.pair.tgtFade?.current ?? te;
        // Smooth the text→particle handoff in time, so a fast wheel flick still
        // dissolves over ~0.3s instead of snapping in one frame.
        let want = 1 - ss(SRC_FADE[0], SRC_FADE[1], raw);
        // Rest-particle texts are NEVER shown as 2D text: the particles assemble
        // into them once the splash is gone and the final layout is sampled.
        if (L.pair.restParticles) {
          want = 0;
          if (L.asmStart === undefined && L.src && L.points && L.src.key && !L.src.key.includes("|")
              && (raw > 0.002 || (splashDone() && L.src.key === layoutKey(se)))) L.asmStart = now;
        }
        L.fade = L.fade === undefined ? want : L.fade + (want - L.fade) * (1 - Math.exp(-dt / 0.12));
        if (Math.abs(L.fade - want) < 0.002) L.fade = want;
        const so = L.fade;
        const to = ss(TGT_IN[0], TGT_IN[1], raw);
        fe.style.opacity = String(so);
        tf.style.opacity = String(to);
        // faded-out controls must not catch clicks
        if (L.pair.srcFade) fe.style.pointerEvents = so < 0.5 ? "none" : "auto";
        if (L.pair.tgtFade) tf.style.pointerEvents = to < 0.5 ? "none" : "auto";
        if (!L.home || raw < 0.002) {
          fe.style.translate = "";
          L.pinRef ??= (fe.parentElement?.closest(".hero-header") as HTMLElement | null) ?? hero;
          const hr0 = se.getBoundingClientRect();
          L.home = { x: hr0.left, y: hr0.top };
          L.homeTop = L.pinRef.getBoundingClientRect().top;
        }
        if (!renderer) continue;

        // particles fade in exactly as the text fades out (true crossfade)
        const out = L.pair.tgtModel ? MODEL_OUT : PART_OUT;
        const alpha = (1 - so) * (1 - ss(out[0], out[1], raw));
        if (alpha <= 0.002 || !ensure(L)) {
          if (L.points) L.points.visible = false;
          continue;
        }
        const tr = te.getBoundingClientRect();
        const u = L.mat!.uniforms;
        // Source anchor stays exactly where the text sat at the top of the page:
        // the text swaps to particles in place (no jump), and they never get
        // carried up out of the frame by the scroll.
        u.uSrc.value.set(L.home.x, L.home.y);
        u.uTgt.value.set(tr.left, tr.top);
        // particles only start travelling once the text has fully handed over
        u.uProg.value = ss(L.pair.from, L.pair.to, raw) * ss(0.4, 1, 1 - so);
        u.uBuild.value = L.pair.tgtModel ? ss(BUILD[0], BUILD[1], raw) : 1;
        u.uTrail.value = trailTex();
        if (L.pair.restParticles) {
          u.uAsm.value = L.asmStart === undefined ? 0 : Math.min(1, (now - L.asmStart) / 2200);
          if (L.asmStart === undefined) { L.points!.visible = false; continue; }
        }
        u.uAlpha.value = alpha;
        u.uTime.value = (now - t0) / 1000;
        L.points!.visible = true;
        any = true;
      }

      if (!renderer) return;

      // reactor mesh
      let meshOn = false;
      const anchor = anchorPair?.tgt.current;
      const meshA = ss(MODEL_IN[0], MODEL_IN[1], raw);
      if (anchor && reactor && meshA > 0.002) {
        const ar = anchor.getBoundingClientRect();
        const d = ar.width;
        const cx = ar.left + d / 2, cy = ar.top + d / 2;
        reactorRig.position.set(cx - view.x / 2, -(cy - view.y / 2), 0);
        reactor.object.scale.setScalar(d);
        const hovered = meshA > 0.5 && Math.hypot(pointer.x - cx, pointer.y - cy) < d * 0.55;
        spin.speed += ((hovered ? 0.7 : 0) - spin.speed) * (1 - Math.exp(-dt / 0.35));
        spin.angle += spin.speed * dt; // eases to a stop and stays where it stopped
        reactor.object.rotation.set(0, 0, -spin.angle); // spins in its own plane (Z)
        for (const m of reactor.materials) m.opacity = (m.userData.baseOpacity ?? 1) * meshA;
        if (glow) {
          const pulse = 0.85 + 0.15 * Math.sin((now - t0) / 420);
          glow.scale.setScalar(d * 1.6);
          glow.position.z = 0;
          (glow.material as THREE.SpriteMaterial).opacity = meshA * 0.7 * pulse;
        }
        if (bloom) {
          const pulse = 0.9 + 0.1 * Math.sin((now - t0) / 420);
          bloom.scale.setScalar(d * 5);
          (bloom.material as THREE.SpriteMaterial).opacity = meshA * 0.55 * pulse;
        }
        meshOn = true;
      }

      if (any || meshOn) {
        renderer.autoClear = false;
        stepTrail(dt);
        renderer.clear();
        if (meshOn) renderer.render(meshScene, meshCam);
        if (any) renderer.render(scene, camera);
        drawn = true;
      } else if (drawn) { renderer.clear(); drawn = false; }
    };
    raf = requestAnimationFrame(tick);

    let resizeTimer = 0;
    const onResize = () => {
      resizeRenderer();
      trailA.dispose(); trailB.dispose();
      trailA = mkRT(); trailB = mkRT();
      fitCam();
      window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(() => {
        for (const L of live) { L.src = null; L.tgt = null; L.home = undefined; }
      }, 200);
    };
    window.addEventListener("resize", onResize);
    // web fonts change glyph shapes → resample once they are ready
    document.fonts?.ready.then(() => { for (const L of live) { L.src = null; L.tgt = null; } });

    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(resizeTimer);
      window.removeEventListener("resize", onResize);
      unLenis?.();
      gsap.ticker.remove(pin);
      window.removeEventListener("pointermove", onPointer);
      document.documentElement.removeEventListener("pointerleave", onLeave);
      for (const L of live) {
        const fe = L.pair.srcFade?.current ?? L.pair.src.current;
        if (fe) fe.style.translate = "";
      }
      meshScene.environment?.dispose();
      trailA.dispose(); trailB.dispose(); trailMat.dispose();
      for (const L of live) {
        L.points?.geometry.dispose();
        L.mat?.dispose();
      }
      renderer?.dispose();
    };
    // pairs are static for the component's lifetime
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}
