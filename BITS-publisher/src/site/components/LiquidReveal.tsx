import { useEffect, useRef, useState, type MutableRefObject } from "react";
import { useRichMotion } from "../hooks/useStageMode";
import { createLiquidReveal } from "./liquid-fluid";

type Props = {
  /** Photographs revealed under the liquid. Decorative: they are always available as normal content elsewhere. */
  images: string[];
  /** Stage scroll progress (0..1). Switches the revealed photo per section and lets scrolling stir the liquid. */
  progressRef?: MutableRefObject<number>;
  className?: string;
};

/**
 * Full-bleed fluid cursor reveal that lives inside a hero. Everything here is decorative
 * (aria-hidden, pointer-events: none). Reduced motion, no WebGL or weak devices get a faint,
 * static version of the same photograph instead.
 */
export default function LiquidReveal({ images, progressRef, className = "" }: Props) {
  const rich = useRichMotion();
  const [failed, setFailed] = useState(false);
  const hostRef = useRef<HTMLDivElement>(null);
  const key = images.join("|");

  useEffect(() => {
    const host = hostRef.current;
    if (!host || !rich || failed) return;
    const progress = progressRef
      ? {
          get current() {
            return progressRef.current;
          },
        }
      : undefined;
    const handle = createLiquidReveal(host, { images: key.split("|"), progress, onFail: () => setFailed(true) });
    return () => handle.dispose();
  }, [rich, failed, key, progressRef]);

  if (!rich || failed) {
    return <div className={`liquid liquid--static ${className}`} style={{ backgroundImage: `url(${images[0]})` }} aria-hidden="true" />;
  }
  return <div ref={hostRef} className={`liquid ${className}`} aria-hidden="true" />;
}
