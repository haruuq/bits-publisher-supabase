import { useLayoutEffect } from "react";
import { gsap, ScrollTrigger, SplitText } from "../lib/motion";
import { useReducedMotion } from "./useReducedMotion";

const HEADINGS = ".s-pagehero__title, .s-section-head h2, .about-h, .joincta h2, .mv__word, .ora__title";
const REVEAL_ITEMS = [
  ".s-grid-3 > *",
  ".s-events-grid > *",
  ".values > li",
  ".steps > li",
  ".paths > *",
  ".why > li",
  ".channels > li",
  ".act",
  ".highlights > figure",
  ".joincta__paths > *",
  ".s-acard--featured",
  ".facts > div",
].join(", ");

/**
 * Page-wide scroll choreography (GSAP): headings rise out of a line mask via
 * SplitText, and cards/items fade up in staggered batches as they enter.
 * Runs once per route; fully skipped for reduced motion.
 */
export function useSectionMotion(routeKey: string) {
  const reduced = useReducedMotion();

  useLayoutEffect(() => {
    if (reduced) return;
    let cancelled = false;
    let ctx: gsap.Context | null = null;

    const setup = () => {
      if (cancelled) return;
      ctx = gsap.context(() => {
        gsap.utils.toArray<HTMLElement>(HEADINGS).forEach((el) => {
          SplitText.create(el, {
            type: "lines",
            mask: "lines",
            autoSplit: true,
            onSplit: (self) =>
              gsap.from(self.lines, {
                yPercent: 115,
                duration: 1.05,
                ease: "power4.out",
                stagger: 0.09,
                scrollTrigger: { trigger: el, start: "top 90%", once: true },
              }),
          });
        });

        const items = gsap.utils.toArray<HTMLElement>(REVEAL_ITEMS);
        if (items.length) {
          gsap.set(items, { opacity: 0, y: 46 });
          ScrollTrigger.batch(items, {
            start: "top 92%",
            once: true,
            onEnter: (batch) => gsap.to(batch, { opacity: 1, y: 0, duration: 0.95, stagger: 0.09, ease: "power3.out", overwrite: true }),
          });
        }
      });
      ScrollTrigger.refresh();
    };

    // Split after web fonts settle so line breaks are measured correctly.
    const fonts = (document as Document & { fonts?: FontFaceSet }).fonts;
    if (fonts?.ready) void fonts.ready.then(setup);
    else setup();

    return () => {
      cancelled = true;
      ctx?.revert();
    };
  }, [routeKey, reduced]);
}
