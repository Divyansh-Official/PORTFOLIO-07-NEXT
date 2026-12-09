import BasicNavigationBar from "../components/nav/navBar";
import info from "../data/information.json";
import Introduction from "./Introduction";
import { useRef, useState, useEffect } from "react";
import gsap from "gsap";
import { useHeroAnimation } from "../hooks/useHeroAnimation";
import { use3dElement } from "../hooks/use3dElement";
import { useFluidEffect } from "../hooks/useFluidEffect";
import { useParticleMorph, type MorphPair } from "../hooks/useParticleMorph";

// ─── CTA button ───────────────────────────────────────────────────────────────
// Primary = solid crimson, secondary = outline. Inline SVG icons (currentColor)
// so they stay crisp and match the text. Keeps the .glass-button class because
// the entrance animation targets it.
const ICONS = {
  hire: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="3" y="7" width="18" height="13" rx="2" />
      <path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
      <path d="M3 13h18" />
    </svg>
  ),
  contact: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M7 17 17 7" />
      <path d="M8 7h9v9" />
    </svg>
  ),
};

const CtaButton = ({
  children,
  href,
  icon,
  variant = "primary",
  ref,
}: {
  children: React.ReactNode;
  href: string;
  icon: keyof typeof ICONS;
  variant?: "primary" | "ghost";
  ref?: React.Ref<HTMLAnchorElement>;
}) => (
  <a className={`glass-button cta-${variant}`} href={href} ref={ref}>
    <span className="cta-label">{children}</span>
    <span className="cta-icon">{ICONS[icon]}</span>
  </a>
);

export default function Hero() {
  const heroRef = useRef<HTMLElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const contentRef = useRef<HTMLElement>(null);
  const headlineRef = useRef<HTMLParagraphElement>(null);
  const rightNameRef = useRef<HTMLHeadingElement>(null);
  const darkSloganRef = useRef<HTMLParagraphElement>(null);
  const statementRef = useRef<HTMLDivElement>(null);
  // Dark-zone copies the particles reassemble into + the overlay canvas
  const leftNameRef = useRef<HTMLHeadingElement>(null);
  const arcAnchorRef = useRef<HTMLDivElement>(null); // chest spot the arc reactor forms on
  const morphCanvasRef = useRef<HTMLCanvasElement>(null);
  const hireRef = useRef<HTMLAnchorElement>(null);
  const contactRef = useRef<HTMLAnchorElement>(null);
  const ctaWrapRef = useRef<HTMLDivElement>(null);
  const canvasRefInteractiveBG = useFluidEffect();

  const [clipPath, setClipPath] = useState<string | undefined>(undefined);
  const [heroHeadlineText, setHeroHeadlineText] = useState(info.slogan);

  // Scroll-driven 3D katana — tuned initial transform + scroll animation.
  use3dElement(
    "container3D",
    {
      position: { x: 1.6, y: 0.75, z: 0 },
      rotation: { x: 10, y: -60, z: -79 },
      scale: 0.75,
    },
    {
      speed: 0.71,
      rotation: { x: 20, y: 360.5, z: 390 },
      position: { x: -2.25, y: -2, z: 0 },
    }
  );

  // ── SVG clip-path notch cut around the nav (desktop only) ────────────────────
  useEffect(() => {
    const updateClipPath = () => {
      const heroEl = heroRef.current;
      const navEl = document.querySelector(".nav-links") as HTMLElement;
      const logoEl = document.querySelector(".nav-logo") as HTMLElement;

      if (!heroEl || !navEl || !logoEl) return;

      const W = heroEl.offsetWidth;
      const H = heroEl.offsetHeight;
      const R = 16;

      // Uniform gap: the nav cut-out sits GAP px from the pills on the inner
      // sides AND the bottom, so the spacing reads equal all the way around.
      // (Matches the navbar's own 0.75rem ≈ 12px padding on the outer sides/top.)
      const GAP = 12;

      const heroRect = heroEl.getBoundingClientRect();
      const navRect = navEl.getBoundingClientRect();
      const logoRect = logoEl.getBoundingClientRect();

      // Shared bottom edge for both notches — GAP below the lower of the pills.
      const cutoutY =
        Math.max(navRect.bottom, logoRect.bottom) - heroRect.top + GAP;

      const cutoutRightX = navRect.left - heroRect.left - GAP;
      const cutoutRightY = cutoutY;

      const cutoutLeftX = logoRect.right - heroRect.left + GAP;
      const cutoutLeftY = cutoutY;

      if (window.innerWidth < 1000) {
        setClipPath(undefined);
        return;
      }

      const path = `path("M ${cutoutLeftX + R} 0 L ${cutoutRightX - R} 0 A ${R} ${R} 0 0 1 ${cutoutRightX} ${R} L ${cutoutRightX} ${cutoutRightY - R} A ${R} ${R} 0 0 0 ${cutoutRightX + R} ${cutoutRightY} L ${W - R} ${cutoutRightY} A ${R} ${R} 0 0 1 ${W} ${cutoutRightY + R} L ${W} ${H - R} A ${R} ${R} 0 0 1 ${W - R} ${H} L ${R} ${H} A ${R} ${R} 0 0 1 0 ${H - R} L 0 ${cutoutLeftY + R} A ${R} ${R} 0 0 1 ${R} ${cutoutLeftY} L ${cutoutLeftX - R} ${cutoutLeftY} A ${R} ${R} 0 0 0 ${cutoutLeftX} ${cutoutLeftY - R} L ${cutoutLeftX} ${R} A ${R} ${R} 0 0 1 ${cutoutLeftX + R} 0 Z")`;
      setClipPath(path);
    };

    updateClipPath();

    let observer: ResizeObserver | null = null;
    const navElObserver = document.querySelector(".nav-links");
    const logoElObserver = document.querySelector(".nav-logo");

    if (window.ResizeObserver) {
      observer = new ResizeObserver(updateClipPath);
      if (navElObserver) observer.observe(navElObserver);
      if (logoElObserver) observer.observe(logoElObserver);
    }
    window.addEventListener("resize", updateClipPath);

    return () => {
      window.removeEventListener("resize", updateClipPath);
      if (observer) observer.disconnect();
    };
  }, []);

  // ── Scramble-in slogan (decodes once the hero scrolls into view) ─────────────
  useEffect(() => {
    const section = heroRef.current;
    const headline = headlineRef.current;
    const finalText = info.slogan;
    const letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789@#$%&";
    let revealInterval: number | null = null;
    let iteration = 0;

    if (!section || !headline) return;

    const startReveal = () => {
      revealInterval = window.setInterval(() => {
        setHeroHeadlineText(
          finalText
            .split("")
            .map((char, index) => {
              if (char === " ") return " ";
              if (index < iteration) return finalText[index];
              return letters[Math.floor(Math.random() * letters.length)];
            })
            .join("")
        );

        if (iteration >= finalText.length) {
          if (revealInterval) window.clearInterval(revealInterval);
          setHeroHeadlineText(finalText);
        }

        iteration += 0.5;
      }, 32);
    };

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        startReveal();
        observer.disconnect();
      },
      { threshold: 0.35 }
    );

    observer.observe(section);

    return () => {
      observer.disconnect();
      if (revealInterval) window.clearInterval(revealInterval);
    };
  }, []);

  // ── Right-side katakana name reveals char-by-char with scroll (over bg2) ─────
  // Glyphs are real .rn-char spans hidden by CSS (opacity:0) from the start, so
  // they can never flash in. This just resolves them as you scroll, driven
  // straight off scroll position (the same signal as the bg2 reveal).
  useEffect(() => {
    const heroEl = heroRef.current;
    if (!heroEl) return;

    // Chars are looked up on every update: the splash's SplitText rewrites the
    // contents of every .hero h1 after mount, so cached nodes go stale.
    const RISE = 26;
    const update = () => {
      const chars = rightNameRef.current?.querySelectorAll<HTMLElement>(".rn-char");
      if (!chars || !chars.length) return;
      const maxScroll = Math.max(1, heroEl.offsetHeight - window.innerHeight);
      const raw = window.scrollY / maxScroll; // 0..1 over the hero scroll
      // DELAY: stays hidden until START of the scroll, then resolves over SPAN
      // (first → last glyph mapped across that window).
      const START = 0.6;  // ← nothing appears until 60% scrolled (tune the delay)
      const SPAN = 0.2;   // ← then resolves over the next 20%
      const progress = Math.min(Math.max((raw - START) / SPAN, 0), 1);
      const n = chars.length;
      chars.forEach((c, i) => {
        const cp = i / n, ncp = (i + 1) / n;
        const v = progress >= ncp ? 1 : progress >= cp ? (progress - cp) / (ncp - cp) : 0;
        c.style.opacity = String(v);
        c.style.transform = `translateY(${(1 - v) * RISE}px)`;
      });
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    return () => window.removeEventListener("scroll", update);
  }, []);

  // ── Entrance: statement words rise + buttons fade in once the splash clears ──
  useEffect(() => {
    const statement = statementRef.current;
    const ctaWrap = ctaWrapRef.current;
    if (!statement || !ctaWrap) return;

    const lines = Array.from(statement.querySelectorAll<HTMLElement>(".hs-line"));
    const btns = Array.from(ctaWrap.querySelectorAll<HTMLElement>(".glass-button"));

    // Hide them up-front (behind the splash) so they never flash before entering.
    // statement lines stay put: they're only ever shown as particles (useParticleMorph)
    void lines;
    gsap.set(btns, { y: 26, opacity: 0 });

    let played = false;
    const playEntrance = () => {
      if (played) return;
      played = true;
      // REVEAL: each word rises out of its mask + fades in, staggered.
      gsap.timeline()
        .to(btns, { y: 0, opacity: 1, duration: 0.7, ease: "power3.out", stagger: 0.12, delay: 0.6 });
    };

    // Fire when the splash signals it's gone (or immediately if it already did).
    const w = window as Window & { __heroSplashDone?: boolean };
    if (w.__heroSplashDone) playEntrance();
    else window.addEventListener("splash:complete", playEntrance, { once: true });
    // Safety nets so the reveal can never be missed: first scroll, or a timeout.
    window.addEventListener("scroll", playEntrance, { once: true, passive: true });
    const fallback = window.setTimeout(playEntrance, 10000);

    return () => {
      window.removeEventListener("splash:complete", playEntrance);
      window.removeEventListener("scroll", playEntrance);
      window.clearTimeout(fallback);
    };
  }, []);

  // ── Face-anchored layout: statement + buttons hug the right side of the face ──
  // The hero image (3840×2160) is cover-fitted to the whole .hero by the fluid
  // shader, so its on-screen position changes with every screen ratio. We redo the
  // same cover math here and place the group in IMAGE space (right of the head),
  // sizing the statement to the free width so it never runs off-screen or onto the body.
  useEffect(() => {
    const heroEl = heroRef.current;
    const st = statementRef.current;
    const cta = ctaWrapRef.current;
    if (!heroEl || !st || !cta) return;

    const IMG_W = 3840, IMG_H = 2160;
    const FACE = { right: 0.565, top: 0.1, bottom: 0.38 }; // head bounds in image UVs
    const ARC = { u: 0.5, v: 0.555, size: 0.06 };         // sternum + reactor diameter (image UVs)
    const CTA_GAP = 26;

    const layout = () => {
      const W = heroEl.offsetWidth, H = heroEl.offsetHeight, vh = window.innerHeight;
      const scale = Math.max(W / IMG_W, H / IMG_H);
      const sw = IMG_W * scale, sh = IMG_H * scale;
      const ox = (W - sw) / 2, oy = (H - sh) / 2;
      const faceR = ox + FACE.right * sw;
      const faceTop = oy + FACE.top * sh;
      const faceBot = Math.min(oy + FACE.bottom * sh, vh * 0.85);

      const gap = Math.max(24, W * 0.025);
      const margin = Math.max(28, W * 0.05);
      const left = faceR + gap;
      const availW = Math.max(160, W - left - margin);

      cta.style.maxWidth = `${availW}px`;
      const ctaH = cta.offsetHeight;

      st.style.left = "0px";
      st.style.fontSize = "100px";
      const w100 = st.scrollWidth, h100 = st.scrollHeight;
      const availH = faceBot - faceTop - ctaH - CTA_GAP;
      const size = Math.max(28, Math.min((100 * availW) / w100, (100 * availH) / h100, 128));
      const stH = (h100 * size) / 100;

      const groupH = stH + CTA_GAP + ctaH;
      let top = (faceTop + faceBot) / 2 - groupH / 2;
      top = Math.max(90, Math.min(top, vh - 90 - groupH));

      st.style.fontSize = `${size}px`;
      st.style.left = cta.style.left = `${left}px`;
      st.style.top = `${top}px`;
      cta.style.top = `${top + stH + CTA_GAP}px`;
      st.style.visibility = cta.style.visibility = "visible";

      // Arc reactor anchor: centre of the sternum in the (dark-zone) image,
      // sized relative to the body so it reads like Iron Man's.
      const arc = arcAnchorRef.current;
      if (arc) {
        const d = ARC.size * sw;
        arc.style.width = arc.style.height = `${d}px`;
        arc.style.left = `${ox + ARC.u * sw - d / 2}px`;
        arc.style.top = `${oy + ARC.v * sh - d / 2}px`;
      }
    };

    layout();
    document.fonts?.ready.then(layout);
    const ro = new ResizeObserver(layout);
    ro.observe(heroEl);
    window.addEventListener("resize", layout);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", layout);
    };
  }, []);

  // ── Hire Me / Contact simply fade out with scroll (no particles) ──────────────
  useEffect(() => {
    const update = () => {
      const wrap = ctaWrapRef.current, hero = heroRef.current;
      if (!wrap || !hero) return;
      const max = Math.max(1, hero.offsetHeight - window.innerHeight);
      const raw = Math.min(Math.max(-hero.getBoundingClientRect().top / max, 0), 1);
      const t = Math.min(Math.max(raw / 0.08, 0), 1);
      const o = 1 - t * t * (3 - 2 * t);
      wrap.style.opacity = String(o);
      wrap.style.pointerEvents = o < 0.3 ? "none" : "";
    };
    update();
    const lenis = (window as Window & { __lenis?: { on: (e: string, f: () => void) => () => void } }).__lenis;
    const off = lenis?.on?.("scroll", update);
    window.addEventListener("scroll", update, { passive: true });
    return () => { off?.(); window.removeEventListener("scroll", update); };
  }, []);

  // ── Particle morph: as the hero scrolls, these texts burst into 3D particles,
  // fall down the page and reassemble in the dark-zone frame. The slogan lands
  // as WELCOME TO THE DARK ZONE (replacing its old separate reveal).
  const [morphPairs] = useState<MorphPair[]>(() => [
    // Name + statement are shown AS particles from the start (restParticles) and
    // pour down into a loose cloud on the chest; the reactor is only built from
    // it once the dark image covers most of the screen (BUILD in useParticleMorph).
    { src: leftNameRef, tgt: arcAnchorRef, tgtModel: true, restParticles: true, mode: "stroke", count: 9000, size: 2.1,
      colA: "#f4f4f4", colB: "#9be8ff", from: 0.03, to: 0.46 },
    { src: statementRef, tgt: arcAnchorRef, tgtModel: true, restParticles: true, mode: "stroke", count: 11000, size: 2.0,
      colA: "#ffffff", colB: "#9be8ff", from: 0.05, to: 0.48 },
    // The red-zone slogan becomes the dark-zone slogan.
    { src: headlineRef, tgt: darkSloganRef, mode: "fill", count: 4000, size: 1.8,
      colA: "#ffd6d9", colB: "#d6c0ff", from: 0.45, to: 0.9 },
  ]);
  useParticleMorph(heroRef, morphCanvasRef, morphPairs);

  useHeroAnimation(heroRef, canvasRef, contentRef);

  return (
    <section className="hero" ref={heroRef}>
      {/* Fixed overlay the morph particles are drawn on */}
      <canvas className="morph-canvas" ref={morphCanvasRef} aria-hidden="true" />
      <style>{`
        @import url('https://fonts.cdnfonts.com/css/ica-rubrik-black');

        @property --cut {
          syntax: '<length>';
          inherits: false;
          initial-value: 0px;
        }

        .hero {
          --base-100: #ebf5df;
          --base-200: #fff;
          --base-300: #000;
        }
        .hero img { width: 100%; height: 100%; object-fit: cover; }
        .hero h1, .hero h2 {
          text-transform: uppercase;
          font-family: "Instrument Serif", sans-serif;
          font-weight: 500;
          line-height: 0.9;
        }
        .hero h1 { font-size: clamp(4rem, 7.5vw, 10rem); }
        .hero h2 { font-size: clamp(2.5rem, 4.5vw, 5rem); }
        .hero p { font-family: "Instrument Sans", sans-serif; font-size: 1.125rem; font-weight: 400; }
        .hero {
          position: relative;
          width: 100%;
          height: 175svh;
          color: var(--base-200);
          overflow: hidden;
        }
        .hero-img { width: 100%; height: 100%; position: absolute; inset: 0; top: -150px; }
        .hero-header {
          position: absolute;
          width: 100%;
          height: 100svh;
          display: flex;
          flex-direction: column;
          justify-content: center;
          align-items: center;
          gap: 0.5rem;
        }

        .header-name {
          position: absolute;
          left: 5%;
          top: 45px;
          height: 100%;
          display: flex;
          align-items: center;
          justify-content: center;
          z-index: 5;
          pointer-events: none;
        }

        .header-name h1 {
          font-family: var(--font-jp), 'ICA Rubrik', 'Meiryo', sans-serif;
          font-weight: 800;
          font-size: clamp(4rem, 12vh, 12rem);
          color: transparent;
          -webkit-text-stroke: 2px rgba(255, 255, 255, 0.85);
          writing-mode: vertical-rl;
          text-orientation: upright;
          line-height: 0.85;
          letter-spacing: -0.05em;
          margin: 0;
          white-space: nowrap;

          --glow-size: 16px;
          --glow-color: rgba(230, 0, 18, 0.55);
          filter: drop-shadow(0 0 var(--glow-size) var(--glow-color))
                  drop-shadow(0 0 calc(var(--glow-size) * 2) var(--glow-color));
          transition: filter 0.3s ease;
        }
        .header-name h1:hover {
          --glow-size: 22px;
          --glow-color: rgba(230, 0, 18, 0.9);
        }

        /* Same name mirrored to the right — anchored in the LOWER hero, over bg2,
           rises + resolves with scroll (not in the parallaxing header) */
        .header-name-right {
          left: auto;
          right: 5%;
          top: auto;
          bottom: 0;
          height: 125svh;
          justify-content: flex-end;
        }
        /* Right name glows PURPLE (the left one stays crimson) */
        .header-name-right h1 {
          --glow-color: rgba(150, 80, 255, 0.6);
        }
        .header-name-right h1:hover {
          --glow-color: rgba(150, 80, 255, 0.95);
        }
        .header-name-right h1 .rn-char {
          display: inline-block;
          opacity: 0;                 /* hidden until the scroll reveal — never flashes in */
          will-change: opacity, transform;
        }

        .arc-anchor { position: absolute; pointer-events: none; }
        .morph-canvas {
          position: fixed;
          inset: 0;
          width: 100vw;
          height: 100vh;
          pointer-events: none;
          z-index: 6;
        }

        @media (max-width: 1000px) {
          .header-name { left: 50%; transform: translateX(-50%); top: 24px; }
          .header-name h1 { -webkit-text-stroke-width: 1.5px; }
          .header-name-right { display: none; }
        }

        /* Contact stacked directly below Hire Me, both the same width.
           ▼ POSITION KNOBS — move the whole pair:
             --cta-x  horizontal  (negative = left,  positive = right)
             --cta-y  vertical    (positive = down,  negative = up) */
        /* Positioned by the face-anchored layout effect (left/top/max-width set in JS):
           sits directly under the statement, to the right of the face, never over the body. */
        .engagment-button {
          position: absolute;
          left: 0;
          top: 0;
          display: flex;
          flex-direction: row;
          flex-wrap: wrap;
          align-items: center;
          gap: 0.75rem;
          z-index: 10;
          visibility: hidden;
        }
        .glass-button {
          position: relative;
          display: inline-flex;
          align-items: center;
          gap: 0.65rem;
          height: 46px;
          padding: 0 0.6rem 0 1.25rem;
          border-radius: 6px;
          font-family: "Instrument Sans", sans-serif;
          font-weight: 600;
          font-size: 0.82rem;
          letter-spacing: 0.08em;
          text-transform: uppercase;
          text-decoration: none;
          color: #fff;
          white-space: nowrap;
          transition: background-color 0.25s ease, color 0.25s ease, border-color 0.25s ease, box-shadow 0.25s ease;
        }
        .cta-icon {
          display: grid;
          place-items: center;
          width: 30px;
          height: 30px;
          border-radius: 4px;
          transition: transform 0.3s cubic-bezier(0.25, 1, 0.5, 1), background-color 0.25s ease;
        }
        .cta-icon svg { width: 16px; height: 16px; display: block; }
        .glass-button:hover .cta-icon { transform: translateX(3px); }

        .cta-primary {
          background: var(--accent);
          border: 1px solid var(--accent);
          box-shadow: 0 8px 28px -10px rgba(230, 0, 18, 0.75);
        }
        .cta-primary .cta-icon { background: rgba(0, 0, 0, 0.22); }
        .cta-primary:hover { background: var(--accent-2); border-color: var(--accent-2); box-shadow: 0 10px 34px -8px rgba(255, 45, 63, 0.85); }

        .cta-ghost {
          background: rgba(0, 0, 0, 0.28);
          border: 1px solid rgba(255, 255, 255, 0.55);
          -webkit-backdrop-filter: blur(8px);
          backdrop-filter: blur(8px);
        }
        .cta-ghost .cta-icon { background: rgba(255, 255, 255, 0.12); }
        .cta-ghost:hover { background: #fff; color: #000; border-color: #fff; }
        .cta-ghost:hover .cta-icon { background: rgba(0, 0, 0, 0.08); }

        .glass-button:focus-visible { outline: 2px solid #fff; outline-offset: 3px; }

        .hero-canvas { position: absolute; bottom: 0; width: 100%; height: 100%; pointer-events: none; }
        .hero-bg {
          position: absolute;
          inset: 0;
          width: 100%;
          height: 100%;
          transition: clip-path 0.4s cubic-bezier(0.25, 1, 0.5, 1);
        }
        .container3D {
          position: absolute;
          inset: 0;
          width: 100%;
          height: 100%;
          z-index: 100;
          pointer-events: none;
        }

        .heroSlogan {
          font-family: var(--font-anurati), "Geist Mono", monospace;
          position: absolute;
          bottom: 3rem;
          left: 50%;
          transform: translateX(-50%);
          text-align: center;
          letter-spacing: 0.2em;
          font-size: clamp(0.85rem, 1.5vw, 1.5rem);
          color: #fff;
          text-shadow: 0 0 18px rgba(230, 0, 18, 0.5);
          white-space: nowrap;
        }

        /* DARK ZONE slogan — same look as .heroSlogan but PURPLE, anchored higher
           so it sits over the bg2 shader; resolves char-by-char with scroll. */
        .heroSloganDark {
          font-family: var(--font-anurati), "Geist Mono", monospace;
          position: absolute;
          left: 50%;
          bottom: 32svh;
          transform: translateX(-50%);
          text-align: center;
          letter-spacing: 0.2em;
          font-size: clamp(0.85rem, 1.5vw, 1.5rem);
          color: #fff;
          text-shadow: 0 0 18px rgba(150, 80, 255, 0.65);
          white-space: nowrap;
          z-index: 5;
          pointer-events: none;
        }
        .heroSloganDark .ds-char { display: inline-block; }
        /* Morph targets start hidden; the particle morph fades them in on landing */
        .heroSloganDark { opacity: 0; }
        @media (max-width: 1000px) {
          .heroSloganDark { display: none; }
        }

        /* "KEEP PROTECT REIMAGINE" statement — sits ON the main background (under
           the bg2 dissolve, no positive z-index), right-aligned lower-right.
           Letters are stroke-only outlines whose INSIDE reveals the bg1 image.
           --statement-size = resize knob, --statement-font = swap the typeface. */
        .hero-statement {
          --statement-size: clamp(2.6rem, 7vw, 8rem);
          --statement-font: 'ICA Rubrik', 'Anton', 'Barlow Condensed', sans-serif;
          /* left/top/font-size are set by the face-anchored layout effect */
          position: absolute;
          left: 0;
          top: 0;
          text-align: left;
          white-space: nowrap;
          visibility: hidden;
          pointer-events: none;
          font-family: var(--statement-font);
          font-weight: 800;
          text-transform: uppercase;
          font-size: var(--statement-size);
          line-height: 0.92;
          letter-spacing: -0.01em;

          /* Glyph fill is fully transparent, so the ACTUAL hero background (the live
             fluid canvas directly behind) shows through the letters — no image is
             used. Only the stroke outline is drawn. */
          color: transparent;
          -webkit-text-fill-color: transparent;
          -webkit-text-stroke: 1.7px rgba(255, 255, 255, 0.92);

          will-change: transform, opacity;
        }
        .hero-statement .hs-mask { display: block; overflow: hidden; }
        .hero-statement .hs-line { display: block; will-change: transform; }
      `}</style>

      <BasicNavigationBar />

      <div className="hero-bg" style={clipPath ? { clipPath } : {}}>
        <canvas
          ref={canvasRefInteractiveBG}
          style={{ position: "absolute", top: 0, left: 0, width: "100%", height: "100%" }}
          data-sizes="100vw"
          data-priority="true"
          data-quality={75}
        />

        <div className="hero-header">
          <div className="header-name">
            <h1 ref={leftNameRef} style={{ opacity: 0 }}>{info.creativeFirstName}</h1>
          </div>

          <div className="engagment-button" ref={ctaWrapRef}>
            <CtaButton href={info.ctaPrimary.href} icon="hire" ref={hireRef}>{info.ctaPrimary.label}</CtaButton>
            <CtaButton href={info.ctaSecondary.href} icon="contact" variant="ghost" ref={contactRef}>{info.ctaSecondary.label}</CtaButton>
          </div>

          <p className="heroSlogan" ref={headlineRef} aria-label={info.slogan}>
            {heroHeadlineText}
          </p>

          {/* KEEP PROTECT REIMAGINE — on the MAIN background (this header layer,
              under the bg2 dissolve). Stroke-outline letters reveal the bg1 image;
              rises in after the splash and drifts/fades with scroll. */}
          <div className="hero-statement" ref={statementRef} style={{ opacity: 0 }} aria-label={info.heroStatement.join(" ")}>
            {info.heroStatement.map((word, i) => (
              <span className="hs-mask" key={i}>
                <span className="hs-line">{word}</span>
              </span>
            ))}
          </div>
        </div>

        <canvas className="hero-canvas" ref={canvasRef}></canvas>

        {/* Same name, right side — anchored OVER the bg2 canvas (rendered after it),
            rises + dissolves in with scroll, like the old Introduction text */}
        {/* Right-side name removed for now (kept for later redesign)
        <div className="header-name header-name-right">
          <h1 ref={rightNameRef} aria-label={info.creativeLastName}>
            {Array.from(info.creativeLastName).map((ch, i) => (
              <span className="rn-char" key={i}>{ch}</span>
            ))}
          </h1>
        </div>
        */}

        {/* Invisible box on the chest where the arc reactor forms (sized in JS) */}
        <div className="arc-anchor" ref={arcAnchorRef} aria-hidden="true" />


        {/* DARK ZONE slogan — over bg2, resolves char-by-char with scroll like the right name */}
        <p className="heroSloganDark" ref={darkSloganRef} aria-label={info.slogan2}>
          {Array.from(info.slogan2).map((ch, i) => (
            <span className="ds-char" key={i}>{ch === " " ? " " : ch}</span>
          ))}
        </p>

        {/* Scroll-driven 3D katana — host element the use3dElement hook mounts into */}
        {/* <div id="container3D" className="container3D" /> */}

        {/* Dissolve-shader reveal of the "Introduction" headline */}
        <Introduction contentRef={contentRef} />
      </div>
    </section>
  );
}
