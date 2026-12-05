import { useEffect, useRef } from "react";
import { gsap } from "../lib/motion";
import { getLenis } from "../lib/lenis-instance";
import { useReducedMotion } from "../hooks/useReducedMotion";

/**
 * Scroll-velocity marquee (idea from React Bits' ScrollVelocity, rebuilt on the GSAP ticker + Lenis):
 * drifts slowly, speeds up with scroll speed and follows the scroll direction.
 */
export default function Marquee({ items, label }: { items: string[]; label: string }) {
  const trackRef = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();

  useEffect(() => {
    const track = trackRef.current;
    if (!track || reduced) return;
    let x = 0;
    let dir = -1;
    let lastY = window.scrollY;
    const tick = (_: number, deltaMs: number) => {
      const dt = Math.min(deltaMs, 50) / 1000;
      const lenis = getLenis();
      const v = lenis ? lenis.velocity : (window.scrollY - lastY) / Math.max(dt, 0.001) / 30;
      lastY = window.scrollY;
      if (Math.abs(v) > 0.4) dir = v > 0 ? -1 : 1;
      const speed = 55 + Math.min(Math.abs(v), 70) * 7;
      const half = track.scrollWidth / 2;
      x += dir * speed * dt;
      if (x <= -half) x += half;
      if (x > 0) x -= half;
      track.style.transform = `translate3d(${x}px,0,0)`;
    };
    gsap.ticker.add(tick);
    return () => gsap.ticker.remove(tick);
  }, [reduced]);

  const row = (hidden: boolean) =>
    items.map((t, i) => (
      <span key={`${hidden ? "b" : "a"}${i}`} className="marquee__item" aria-hidden={hidden || undefined}>
        {t}
        <span className="marquee__dot" aria-hidden="true" />
      </span>
    ));

  return (
    <section className="marquee" aria-label={label}>
      <div className="marquee__track" ref={trackRef}>
        {row(false)}
        {row(true)}
      </div>
    </section>
  );
}
