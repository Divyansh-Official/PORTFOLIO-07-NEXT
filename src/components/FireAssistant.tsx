"use client";

import { useEffect, useId, useRef, useState } from "react";
import Lottie from "lottie-react";
import fire from "../lottieFiles/Red_Fire.json";

// ── Edit these ────────────────────────────────────────────────────────────────
const NAME = "AGNI";
const MESSAGES = [
  "Hey there, wanderer! 🔥 Welcome to Divyansh's realm — where robust backends meet the apps that ride on them.",
  "Scroll on — the work, the skills, and the stories behind them are all just below.",
  "Like what you see? The Hire Me button up top reaches me directly.",
];
// ──────────────────────────────────────────────────────────────────────────────

// ── Physically-based glass lens ─────────────────────────────────────────────
// Builds a displacement map for a rounded-rect slab of glass whose rim is a
// convex squircle bevel. Each pixel's offset comes from Snell's law (n = 1.5)
// on that surface: flat centre = no bend, the rim bends the backdrop strongly
// (the Apple "liquid glass" look). R/G = x/y offset, 0.5 = none.
const RADIUS = 26, BEZEL = 26, THICK = 34, IOR = 1.5;
function lensMap(w: number, h: number): { url: string; max: number } {
  const S = 1; // map pixels per CSS px
  const W = Math.max(1, Math.round(w * S)), H = Math.max(1, Math.round(h * S));
  const c = document.createElement("canvas");
  c.width = W; c.height = H;
  const ctx = c.getContext("2d")!;
  const img = ctx.createImageData(W, H);
  const height = (t: number) => Math.pow(1 - Math.pow(1 - t, 4), 0.25); // squircle profile
  // lateral shift for a given depth-into-bezel t∈[0,1]
  const shift = (t: number) => {
    const e = 1e-3;
    const slope = ((height(Math.min(1, t + e)) - height(Math.max(0, t - e))) / (2 * e)) * (THICK / BEZEL);
    const th = Math.atan(slope);
    const tr = Math.asin(Math.sin(th) / IOR);
    return Math.tan(th - tr) * (THICK * height(t) + 6);
  };
  let max = 0;
  const LUT = new Float32Array(129);
  for (let i = 0; i <= 128; i++) { LUT[i] = shift(i / 128); max = Math.max(max, LUT[i]); }
  const hx = w / 2, hy = h / 2, r = Math.min(RADIUS, hx, hy);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const px = (x + 0.5) / S - hx, py = (y + 0.5) / S - hy;
      const qx = Math.abs(px) - (hx - r), qy = Math.abs(py) - (hy - r);
      let d: number, nx: number, ny: number;
      if (qx > 0 && qy > 0) {
        const l = Math.hypot(qx, qy) || 1;
        d = l - r; nx = qx / l; ny = qy / l;
      } else if (qx > qy) { d = qx - r; nx = 1; ny = 0; }
      else { d = qy - r; nx = 0; ny = 1; }
      nx *= Math.sign(px) || 1; ny *= Math.sign(py) || 1;
      const depth = -d; // px inside the edge
      let m = 0;
      if (depth > 0 && depth < BEZEL) m = LUT[Math.round((depth / BEZEL) * 128)] / max;
      // sample toward the centre (convex lens magnifies the rim inward)
      const o = (y * W + x) * 4;
      img.data[o] = Math.round(255 * (0.5 - 0.5 * nx * m));
      img.data[o + 1] = Math.round(255 * (0.5 - 0.5 * ny * m));
      img.data[o + 2] = 128;
      img.data[o + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return { url: c.toDataURL(), max };
}

// Fixed bottom-right Lottie button (does NOT scroll) with a chat-bubble message.
export default function FireAssistant() {
  const [shown, setShown] = useState(false);  // fades in after the splash clears
  const [open, setOpen] = useState(true);      // bubble visible
  const [idx, setIdx] = useState(0);           // which message
  // glass lens map, rebuilt whenever the bubble's size changes
  const filterId = "fa-lens-" + useId().replace(/:/g, "");
  const bubbleRef = useRef<HTMLDivElement>(null);
  const [lens, setLens] = useState<{ w: number; h: number; url: string; max: number } | null>(null);
  useEffect(() => {
    const el = bubbleRef.current;
    if (!el) return;
    const measure = () => {
      const w = el.offsetWidth, h = el.offsetHeight;
      if (!w || !h) return;
      setLens((L) => (L && L.w === w && L.h === h ? L : { w, h, ...lensMap(w, h) }));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [open]);
  // specular highlight follows the cursor around the rim
  const onMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const a = Math.atan2(e.clientY - (r.top + r.height / 2), e.clientX - (r.left + r.width / 2));
    e.currentTarget.style.setProperty("--fa-spec", `${(a * 180) / Math.PI + 90}deg`);
  };

  useEffect(() => {
    // Reveal ONLY once the splash has cleared — never before (no timed fallback,
    // so a slow/long splash can't surface the assistant early).
    const reveal = () => setShown(true);
    const w = window as Window & { __heroSplashDone?: boolean };
    if (w.__heroSplashDone) reveal();
    else window.addEventListener("splash:complete", reveal, { once: true });
    return () => {
      window.removeEventListener("splash:complete", reveal);
    };
  }, []);

  const last = idx >= MESSAGES.length - 1;
  const next = () => {
    if (last) { setOpen(false); setIdx(0); }  // close + reset for next time
    else setIdx((i) => i + 1);
  };
  const toggle = () => setOpen((o) => !o);

  return (
    <div className={`fa-root${shown ? " fa-shown" : ""}`}>
      <style>{`
        @property --fa-spec { syntax: "<angle>"; inherits: false; initial-value: 135deg; }
        .fa-root {
          position: fixed;
          right: clamp(1rem, 2vw, 2rem);
          bottom: clamp(1rem, 2vw, 2rem);
          z-index: 1200;
          display: flex;
          flex-direction: column;
          align-items: flex-end;
          gap: 0.6rem;
          opacity: 0;
          transform: translateY(18px);
          transition: opacity 0.6s ease, transform 0.6s ease;
          pointer-events: none;
        }
        .fa-root.fa-shown { opacity: 1; transform: none; pointer-events: auto; }

        /* Real glass: the backdrop is refracted through a computed lens
           (SVG displacement, per-channel for dispersion), lightly frosted,
           with a specular rim. Chromium gets the refraction; others fall
           back to frosted glass. */
        .fa-bubble {
          --fa-spec: 135deg;
          position: relative;
          width: min(340px, 78vw);
          padding: 1rem 1.1rem 0.9rem;
          box-sizing: border-box;
          border-radius: ${RADIUS}px;
          color: #fff;
          text-shadow: 0 1px 8px rgba(0, 0, 0, 0.5);
          background: rgba(12, 10, 14, 0.14);
          backdrop-filter: blur(10px) saturate(1.6);
          -webkit-backdrop-filter: blur(10px) saturate(1.6);
          box-shadow:
            0 18px 50px rgba(0, 0, 0, 0.35),
            0 2px 6px rgba(0, 0, 0, 0.2),
            inset 0 0 0 1px rgba(255, 255, 255, 0.10),
            inset 0 1px 0 rgba(255, 255, 255, 0.35),
            inset 0 -10px 24px rgba(255, 255, 255, 0.04);
          transform-origin: bottom right;
          animation: fa-pop 0.35s cubic-bezier(0.25, 1, 0.5, 1);
          isolation: isolate;
        }
        .fa-bubble.fa-refract {
          backdrop-filter: url(#${filterId}) saturate(1.5) brightness(1.06);
          -webkit-backdrop-filter: url(#${filterId}) saturate(1.5) brightness(1.06);
        }
        /* specular rim: bright arc that tracks the light / cursor */
        .fa-bubble::before {
          content: "";
          position: absolute;
          inset: 0;
          border-radius: inherit;
          padding: 1.3px;
          background: conic-gradient(from var(--fa-spec),
            rgba(255,255,255,0.85), rgba(255,255,255,0.08) 22%,
            rgba(255,255,255,0.02) 45%, rgba(255,255,255,0.55) 52%,
            rgba(255,255,255,0.05) 75%, rgba(255,255,255,0.85));
          -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0);
          -webkit-mask-composite: xor;
          mask-composite: exclude;
          pointer-events: none;
          transition: --fa-spec 0.3s ease;
        }
        /* soft inner sheen from the top, like light caught in the slab */
        .fa-bubble::after {
          content: "";
          position: absolute;
          inset: 0;
          border-radius: inherit;
          background: radial-gradient(120% 70% at 30% -10%, rgba(255,255,255,0.16), transparent 55%);
          pointer-events: none;
          z-index: -1;
        }
        .fa-msg {
          font-family: "Instrument Sans", sans-serif;
          font-size: 0.95rem;
          line-height: 1.5;
          margin: 0 0 0.85rem;
        }
        .fa-next {
          display: block;
          margin-left: auto;
          padding: 0.5rem 1.15rem;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.14);
          background: rgba(255, 255, 255, 0.08);
          color: #fff;
          font-family: "Geist Mono", monospace;
          font-size: 0.78rem;
          letter-spacing: 0.04em;
          cursor: pointer;
          transition: background 0.2s ease, border-color 0.2s ease, transform 0.15s ease;
        }
        .fa-next:hover { background: rgba(230, 0, 18, 0.28); border-color: rgba(230, 0, 18, 0.55); }
        .fa-next:active { transform: scale(0.94); }

        .fa-btn {
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 0.15rem;
          background: none;
          border: none;
          padding: 0;
          cursor: pointer;
          filter: drop-shadow(0 0 18px rgba(230, 0, 18, 0.45));
          transition: transform 0.2s ease;
        }
        .fa-btn:hover { transform: scale(1.06); }
        .fa-btn:active { transform: scale(0.96); }
        .fa-lottie { width: clamp(66px, 7vw, 96px); height: clamp(66px, 7vw, 96px); }
        .fa-name {
          font-family: "Geist Mono", monospace;
          font-size: 0.6rem;
          letter-spacing: 0.28em;
          text-transform: uppercase;
          color: var(--accent-2, #ff2d3f);
        }

        @keyframes fa-pop {
          from { opacity: 0; transform: translateY(10px) scale(0.96); }
          to   { opacity: 1; transform: none; }
        }
        @media (prefers-reduced-motion: reduce) {
          .fa-bubble { animation: none; }
        }
      `}</style>

      {lens && (
        <svg width="0" height="0" style={{ position: "absolute" }} aria-hidden="true">
          <filter id={filterId} x="0" y="0" width={lens.w} height={lens.h}
            filterUnits="userSpaceOnUse" primitiveUnits="userSpaceOnUse" colorInterpolationFilters="sRGB">
            <feGaussianBlur in="SourceGraphic" stdDeviation="1.6" result="frost" />
            <feImage href={lens.url} x="0" y="0" width={lens.w} height={lens.h} preserveAspectRatio="none" result="map" />
            {/* slightly different bend per channel → chromatic dispersion at the rim */}
            <feDisplacementMap in="frost" in2="map" scale={lens.max * 2 * 1.06} xChannelSelector="R" yChannelSelector="G" result="dr" />
            <feDisplacementMap in="frost" in2="map" scale={lens.max * 2} xChannelSelector="R" yChannelSelector="G" result="dg" />
            <feDisplacementMap in="frost" in2="map" scale={lens.max * 2 * 0.94} xChannelSelector="R" yChannelSelector="G" result="db" />
            <feColorMatrix in="dr" type="matrix" values="1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0" result="r" />
            <feColorMatrix in="dg" type="matrix" values="0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0" result="g" />
            <feColorMatrix in="db" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0" result="b" />
            <feBlend in="r" in2="g" mode="screen" result="rg" />
            <feBlend in="rg" in2="b" mode="screen" />
          </filter>
        </svg>
      )}

      {open && (
        <div
          ref={bubbleRef}
          className={`fa-bubble${lens ? " fa-refract" : ""}`}
          role="dialog"
          aria-label={`${NAME} message`}
          onPointerMove={onMove}
        >
          <p className="fa-msg">{MESSAGES[idx]}</p>
          <button className="fa-next" onClick={next}>{last ? "Got it" : "Next"}</button>
        </div>
      )}

      <button className="fa-btn" onClick={toggle} aria-label={`${NAME} assistant`}>
        <Lottie className="fa-lottie" animationData={fire} loop autoplay />
        <span className="fa-name">{NAME}</span>
      </button>
    </div>
  );
}
