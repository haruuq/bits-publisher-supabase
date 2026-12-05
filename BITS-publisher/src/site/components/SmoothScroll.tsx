import { useEffect } from "react";
import Lenis from "lenis";
import { gsap, ScrollTrigger } from "../lib/motion";
import { setLenis } from "../lib/lenis-instance";
import { useReducedMotion } from "../hooks/useReducedMotion";

/**
 * Lenis smooth scrolling, driven by GSAP's ticker so ScrollTrigger, the 3D stage
 * and the fluid reveal all read the exact same smoothed scroll position.
 * Disabled for reduced-motion users (native scrolling is kept).
 */
export default function SmoothScroll() {
  const reduced = useReducedMotion();

  useEffect(() => {
    if (reduced) return;
    const lenis = new Lenis({ lerp: 0.1, smoothWheel: true, wheelMultiplier: 1 });
    setLenis(lenis);
    lenis.on("scroll", ScrollTrigger.update);
    const tick = (time: number) => lenis.raf(time * 1000);
    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);
    return () => {
      gsap.ticker.remove(tick);
      lenis.destroy();
      setLenis(null);
    };
  }, [reduced]);

  return null;
}
