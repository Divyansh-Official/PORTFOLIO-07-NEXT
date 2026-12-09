"use client";

import { useEffect } from "react";

/**
 * Pixelates + blurs whichever piece of text the cursor is over (natural block
 * pixels), and restores it when the cursor leaves.
 *
 * Works by hit-testing text elements against the cursor (instead of :hover),
 * because much of the hero text sits under canvases or has pointer-events:none.
 * Links and buttons are left alone so they stay readable and clickable.
 */
// Only these hero texts react; KEEP / PROTECT / REIMAGINE is one block.
const TEXT_SELECTOR = ".hero-statement, .heroSlogan, .heroSloganDark, .header-name h1";
const SKIP = "a, button, nav, .glass-button";
const FILTER = "url(#text-pixelate)";

export default function TextPixelHover() {
  useEffect(() => {
    let active: HTMLElement | null = null;
    let prevFilter = "";
    let x = -1, y = -1, raf = 0;

    const clear = () => {
      if (active) active.style.filter = prevFilter;
      active = null;
    };

    const pick = (): HTMLElement | null => {
      let best: HTMLElement | null = null;
      let bestArea = Infinity;
      const pre = document.querySelector<HTMLElement>(".preloader");
      const splashUp = !!pre && getComputedStyle(pre).display !== "none";
      document.querySelectorAll<HTMLElement>(TEXT_SELECTOR).forEach((el) => {
        if (el.closest(SKIP) || !el.textContent?.trim()) return;
        const r = el.getBoundingClientRect();
        if (x < r.left || x > r.right || y < r.top || y > r.bottom) return;
        const cs = getComputedStyle(el);
        if (cs.visibility === "hidden" || cs.display === "none" || +cs.opacity === 0) return;
        // while the splash covers the page, only its own text counts
        if (splashUp && !el.closest(".preloader, .preloader-backdrop")) return;
        const area = r.width * r.height;
        if (area < bestArea) { best = el; bestArea = area; }
      });
      return best;
    };

    const update = () => {
      raf = 0;
      const next = pick();
      if (next === active) return;
      clear();
      if (next) {
        active = next;
        prevFilter = next.style.filter;
        const base = getComputedStyle(next).filter;
        next.style.filter = base && base !== "none" ? `${FILTER} ${base}` : FILTER;
      }
    };

    const onMove = (e: MouseEvent) => {
      x = e.clientX; y = e.clientY;
      if (!raf) raf = requestAnimationFrame(update);
    };
    const onLeave = () => { x = y = -1; clear(); };

    window.addEventListener("mousemove", onMove, { passive: true });
    window.addEventListener("scroll", () => { if (x >= 0 && !raf) raf = requestAnimationFrame(update); }, { passive: true });
    document.documentElement.addEventListener("mouseleave", onLeave);
    return () => {
      window.removeEventListener("mousemove", onMove);
      document.documentElement.removeEventListener("mouseleave", onLeave);
      cancelAnimationFrame(raf);
      clear();
    };
  }, []);

  // Block-pixel filter: soften the glyphs, sample one point per 14px cell,
  // grow each sample into a solid square, then boost alpha so blocks read solid.
  return (
    <svg aria-hidden="true" style={{ position: "absolute", width: 0, height: 0 }}>
      <filter id="text-pixelate" x="0" y="0" width="100%" height="100%" colorInterpolationFilters="sRGB">
        <feGaussianBlur in="SourceGraphic" stdDeviation="3" result="soft" />
        <feFlood x="7" y="7" width="1" height="1" />
        <feComposite width="14" height="14" />
        <feTile result="grid" />
        <feComposite in="soft" in2="grid" operator="in" />
        <feMorphology operator="dilate" radius="7" />
        <feComponentTransfer>
          <feFuncA type="linear" slope="3" />
        </feComponentTransfer>
        <feGaussianBlur stdDeviation="0.8" />
      </filter>
    </svg>
  );
}
