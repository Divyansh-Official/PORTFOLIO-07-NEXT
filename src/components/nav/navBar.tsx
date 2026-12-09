"use client";

import { useEffect, useState } from "react";
import info from "../../data/information.json";

type LenisLike = {
  scrollTo: (target: Element | number, opts?: { offset?: number; duration?: number }) => void;
};

const links = [
  { label: "About", href: "#about" },
  { label: "Skills", href: "#skills" },
  { label: "Work", href: "#work" },
  { label: "Edu", href: "#qualifications" },
  { label: "Awards", href: "#achievements" },
  { label: "Contact", href: "#contact" },
];

export default function BasicNavigationBar() {
  // At the top the pills sit inside the hero's clip-path notch (the notch is
  // their container); once scrolled they float over the image → give them glass.
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 4);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);

  // The top navbar hiding + the vertical navbar appearing are both driven by the
  // `grid-on` class on <html> (toggled by the About collapse once the card docks),
  // so the nav and the grid frame fade in together — see the CSS below.

  // Smooth-scroll in-page anchors through Lenis (exposed by useHeroAnimation),
  // with a native fallback if Lenis hasn't mounted yet.
  const handleAnchor = (e: React.MouseEvent<HTMLAnchorElement>, href: string) => {
    if (!href.startsWith("#")) return;
    // "#top" is a virtual target → the very top of the hero. Others must resolve.
    if (href !== "#top" && !document.querySelector(href)) return;
    e.preventDefault();
    // Prefer the WebGL section transition (covers the screen, jumps, dissolves).
    const transition = (window as Window & { __sectionTransition?: (t: string) => void }).__sectionTransition;
    if (transition) { transition(href); return; }
    // Fallback: plain smooth scroll if the transition isn't mounted yet.
    const lenis = (window as Window & { __lenis?: LenisLike }).__lenis;
    if (href === "#top") {
      if (lenis) lenis.scrollTo(0, { offset: 0 });
      else window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    const el = document.querySelector(href)!;
    if (lenis) lenis.scrollTo(el, { offset: 0 });
    else el.scrollIntoView({ behavior: "smooth" });
  };

  return (
    <>
      <style>{`
        .navbar {
          position: fixed;
          top: 0; left: 0;
          width: 100%;
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 1rem;
          padding: 0.9rem 1rem;
          z-index: 1000;
          transition: transform 0.7s cubic-bezier(0.76, 0, 0.24, 1);
        }
        /* When the grid appears, the top navbar slides up out of view */
        :root.grid-on .navbar { transform: translateY(-150%); }

        /* Vertical navbar — sits INSIDE the grid's left column (no container).
           Fades in TOGETHER with the grid (both driven by .grid-on). mix-blend-mode
           keeps it legible on any background. */
        .navbar-v {
          position: fixed;
          left: clamp(30px, 3vw, 46px);
          top: 50%;
          transform: translate(-12px, -50%);
          display: flex;
          flex-direction: column;
          align-items: flex-start;
          gap: 1.8rem;                     /* roomy spacing between logo + items */
          z-index: 1000;
          pointer-events: none;
          opacity: 0;
          mix-blend-mode: difference;
          transition: opacity 0.9s cubic-bezier(0.25, 1, 0.5, 1),
                      transform 0.9s cubic-bezier(0.25, 1, 0.5, 1);
        }
        :root.grid-on .navbar-v { opacity: 1; transform: translate(0, -50%); pointer-events: auto; }
        .navv-logo {
          font-family: "Geist Mono", ui-monospace, monospace;
          font-size: 0.82rem; font-weight: 700; letter-spacing: 0.22em;
          color: #fff; text-decoration: none;
        }
        .navv-links { display: flex; flex-direction: column; gap: 1.8rem; }
        .navv-links a {
          font-family: "Geist Mono", ui-monospace, monospace;
          font-size: 0.66rem; font-weight: 500; letter-spacing: 0.14em;
          text-transform: uppercase; color: rgba(255, 255, 255, 0.62);
          text-decoration: none; white-space: nowrap; line-height: 1;
          transition: color 0.2s ease, letter-spacing 0.25s ease;
        }
        .navv-links a:hover { color: #fff; letter-spacing: 0.2em; }

        /* ── Top nav: quiet editorial type, no pills / glass / badges ──
           Plain words on the page; difference blending keeps it legible over
           any part of the image once scrolled. */
        .navbar { mix-blend-mode: normal; }
        .navbar.is-scrolled { mix-blend-mode: difference; }
        .nav-logo a {
          font-family: "Instrument Sans", system-ui, sans-serif;
          font-size: 0.98rem;
          font-weight: 600;
          letter-spacing: -0.01em;
          color: #f4f1ec;
          text-decoration: none;
          line-height: 1;
        }
        .nav-logo small {
          display: block;
          margin-top: 0.3rem;
          font-family: "Geist Mono", ui-monospace, monospace;
          font-size: 0.6rem;
          font-weight: 400;
          letter-spacing: 0.08em;
          color: rgba(244, 241, 236, 0.5);
        }
        .nav-links {
          display: flex;
          align-items: baseline;
          gap: 1.6rem;
          padding-right: 0.4rem;
        }
        .nav-links a {
          position: relative;
          display: inline-block;
          overflow: hidden;
          font-family: "Instrument Sans", system-ui, sans-serif;
          font-size: 0.9rem;
          font-weight: 500;
          color: rgba(244, 241, 236, 0.72);
          text-decoration: none;
          line-height: 1.15;
          white-space: nowrap;
        }
        /* hover: the word rolls up and an identical copy rolls in */
        .nav-links a span { position: relative; display: inline-block; vertical-align: top; transition: transform 0.45s cubic-bezier(0.65, 0, 0.35, 1); }
        .nav-links a span::after {
          content: attr(data-t);
          position: absolute;
          left: 0; top: 100%;
          color: #fff;
        }
        .nav-links a:hover span { transform: translateY(-100%); }
        /* Contact: same type, just underlined + an arrow — the one CTA */
        .nav-links a.nav-cta { color: #f4f1ec; padding-bottom: 2px; }
        .nav-links a.nav-cta::before {
          content: "";
          position: absolute;
          left: 0; right: 0; bottom: 0;
          height: 1px;
          background: currentColor;
          transform-origin: right;
          transition: transform 0.45s cubic-bezier(0.65, 0, 0.35, 1);
        }
        .nav-links a.nav-cta:hover::before { transform: scaleX(0); }
        .nav-arrow { display: inline-block; margin-left: 0.25rem; font-size: 0.8em; }

        @media (max-width: 1000px) {
          .navbar { mix-blend-mode: difference; }
          .nav-links { gap: 1rem; }
          .nav-links a { font-size: 0.82rem; }
          .nav-logo small { display: none; }
        }
        @media (max-width: 680px) {
          .navbar { gap: 0.75rem; }
          .nav-links {
            gap: 0.85rem;
            overflow-x: auto;
            max-width: 64vw;
            scrollbar-width: none;
            -webkit-mask-image: linear-gradient(90deg, transparent, #000 6%, #000 94%, transparent);
                    mask-image: linear-gradient(90deg, transparent, #000 6%, #000 94%, transparent);
          }
          .nav-links::-webkit-scrollbar { display: none; }
        }
      `}</style>

      <nav className={`navbar${scrolled ? " is-scrolled" : ""}`}>
        <div className="nav-logo">
          <a href="#top" onClick={(e) => handleAnchor(e, "#top")}>
            {info.name}
            <small>Software Engineer</small>
          </a>
        </div>

        <div className="nav-links">
          {links.map((l) => {
            const cta = l.href === "#contact";
            return (
              <a
                key={l.href}
                href={l.href}
                className={cta ? "nav-cta" : undefined}
                onClick={(e) => handleAnchor(e, l.href)}
              >
                <span data-t={l.label}>{l.label}</span>
                {cta && <i className="nav-arrow" aria-hidden="true">↗</i>}
              </a>
            );
          })}
        </div>
      </nav>

      {/* Vertical navbar — fades in with the grid once the card has docked */}
      <nav className="navbar-v">
        <a className="navv-logo" href="#top" onClick={(e) => handleAnchor(e, "#top")}>
          {info.name.split(" ").map((w) => w[0]).join("")}
        </a>
        <div className="navv-links">
          {links.map((l) => (
            <a key={l.href} href={l.href} onClick={(e) => handleAnchor(e, l.href)}>
              {l.label}
            </a>
          ))}
        </div>
      </nav>
    </>
  );
}
