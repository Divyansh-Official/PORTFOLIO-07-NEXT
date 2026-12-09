"use client";

// Single continuous looped marquee that sits between the hero (bg2) and the
// About flip card. Design: a rounded, hairline-bordered bar inset from the
// screen edges; each word is preceded by a violet outlined icon badge and the
// words are separated by solid violet diamonds. Violet (not the site crimson)
// because this bar lands directly under the hero's purple "DARK ZONE" band.

// ── Icons ────────────────────────────────────────────────────────────────────
// Drawn at a 24×24 viewBox and inherit `currentColor` from the badge, so the
// accent below is the single knob for all of them.
const IconCode = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1"
       strokeLinecap="round" strokeLinejoin="round">
    <path d="M9 7.5 4.5 12 9 16.5" />
    <path d="M15 7.5 19.5 12 15 16.5" />
  </svg>
);

const IconMonitor = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9"
       strokeLinecap="round" strokeLinejoin="round">
    <rect x="2.4" y="3.6" width="19.2" height="13.4" rx="2.2" />
    <path d="M9.6 8.4 7.4 10.3l2.2 1.9" />
    <path d="M14.4 8.4l2.2 1.9-2.2 1.9" />
    <path d="M9 20.4h6" />
  </svg>
);

const IconBolt = () => (
  <svg viewBox="0 0 24 24" fill="currentColor">
    <path d="M13.6 1.8 4 13.9h5.9L9.2 22.2 20 10.1h-6.1l-.3-8.3z" />
  </svg>
);

// ── Content ──────────────────────────────────────────────────────────────────
// Word ↔ icon are paired 1:1, so this lives here rather than in
// information.json (which the marquee no longer reads). Edit freely — the
// track repeats itself to fill any viewport width.
const ITEMS: { label: string; Icon: () => React.ReactElement }[] = [
  { label: "Build", Icon: IconCode },
  { label: "Develop", Icon: IconMonitor },
  { label: "Dominate", Icon: IconBolt },
];

// The loop translates by -50%, so the track must be two IDENTICAL halves.
// COPIES_PER_HALF sets how many times the set repeats inside each half — 4 is
// enough that one half (~4000px) still overflows an ultrawide display, which is
// what keeps the seam from ever showing as a gap.
const COPIES_PER_HALF = 4;
const half = Array.from({ length: COPIES_PER_HALF }, () => ITEMS).flat();
const loop = [...half, ...half];

export default function Marquee() {
  return (
    <section className="marquee-sec" aria-hidden="true">
      <style>{`
        .marquee-sec {
          --mq-accent: #9650ff;                    /* matches the hero DARK ZONE purple */
          position: relative;
          background: #000;                        /* blends with bg2's bottom fade above */
          padding: clamp(0.8rem, 1.8vh, 1.4rem) clamp(8px, 0.9vw, 14px);
        }

        /* The bar itself — rounded hairline frame, content clipped to its shape. */
        .mq-bar {
          position: relative;
          border: 1px solid rgba(255, 255, 255, 0.16);
          border-radius: 18px;
          padding: clamp(1rem, 2.2vh, 1.6rem) 0;
          overflow: hidden;
        }

        .mq-row { display: flex; overflow: hidden; }

        .mq-track {
          display: flex;
          flex: none;
          align-items: center;
          width: max-content;
          gap: clamp(2rem, 4vw, 3.4rem);           /* space AFTER each diamond */
          padding-left: clamp(2rem, 4vw, 3.4rem);
          animation: mq-scroll 34s linear infinite;
          will-change: transform;
        }
        .marquee-sec:hover .mq-track { animation-play-state: paused; }

        .mq-item {
          display: inline-flex;
          align-items: center;
          gap: clamp(0.7rem, 1.2vw, 1.15rem);      /* icon ↔ label */
          flex: none;
        }

        /* Violet outlined badge holding the glyph. */
        .mq-icon {
          display: grid;
          place-items: center;
          width: clamp(28px, 2.5vw, 38px);
          height: clamp(28px, 2.5vw, 38px);
          border: 1.5px solid var(--mq-accent);
          border-radius: 9px;
          color: var(--mq-accent);
          flex: none;
        }
        .mq-icon svg { width: 60%; height: 60%; display: block; }

        .mq-label {
          font-family: "Geist Mono", ui-monospace, monospace;
          font-size: clamp(1.05rem, 2vw, 1.9rem);
          font-weight: 500;
          line-height: 1;
          text-transform: uppercase;
          letter-spacing: 0.18em;
          color: #fff;
          white-space: nowrap;
        }

        /* Solid violet diamond separator, spaced symmetrically with the track gap. */
        .mq-item::after {
          content: "";
          width: clamp(8px, 0.75vw, 11px);
          height: clamp(8px, 0.75vw, 11px);
          background: var(--mq-accent);
          transform: rotate(45deg);
          flex: none;
          margin-left: clamp(2rem, 4vw, 3.4rem);
        }

        @keyframes mq-scroll { from { transform: translateX(0); } to { transform: translateX(-50%); } }
        @media (prefers-reduced-motion: reduce) { .mq-track { animation: none; } }
      `}</style>

      <div className="mq-bar">
        <div className="mq-row">
          <div className="mq-track">
            {loop.map(({ label, Icon }, i) => (
              <span className="mq-item" key={`${label}-${i}`}>
                <span className="mq-icon">
                  <Icon />
                </span>
                <span className="mq-label">{label}</span>
              </span>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
