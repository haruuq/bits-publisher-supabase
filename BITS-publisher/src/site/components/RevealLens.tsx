import { useCallback, useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import { useReducedMotion } from "../hooks/useReducedMotion";

type Props = {
  /** Visible surface. Decorative: it is hidden from assistive tech. */
  top: ReactNode;
  /** Hidden layer. Always in the DOM and readable by assistive tech, whether or not it is revealed. */
  bottom: ReactNode;
  /** Reveal radius in px. */
  radius?: number;
  /** 0 = hard edge, 1 = fully feathered. */
  feather?: number;
  /** Accessible name for the interactive region. */
  label: string;
  className?: string;
};

/**
 * Cursor-as-window reveal. The top layer is masked with a radial gradient that
 * follows the pointer, exposing the layer beneath.
 *
 * - Mouse/pen: smoothed follow (instant under reduced motion).
 * - Touch: tap or drag horizontally to move the lens; vertical swipes still scroll the page.
 * - Keyboard: focus the region and use arrow keys; "+"/"-" resize; Enter toggles full reveal.
 * - Everyone: a real button reveals the whole hidden layer.
 */
export default function RevealLens({ top, bottom, radius = 170, feather = 0.45, label, className = "" }: Props) {
  const reduced = useReducedMotion();
  const helpId = useId();
  const ref = useRef<HTMLDivElement>(null);
  const state = useRef({ x: 0.5, y: 0.5, tx: 0.5, ty: 0.5, r: radius, tr: radius, active: false });
  const raf = useRef(0);
  const [full, setFull] = useState(false);
  const fullRef = useRef(false);
  const reducedRef = useRef(reduced);

  useEffect(() => {
    reducedRef.current = reduced;
  }, [reduced]);

  const paint = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    const s = state.current;
    const w = el.clientWidth;
    const h = el.clientHeight;
    const diag = Math.hypot(w, h);
    el.style.setProperty("--lx", `${(s.x * 100).toFixed(2)}%`);
    el.style.setProperty("--ly", `${(s.y * 100).toFixed(2)}%`);
    el.style.setProperty("--lr", `${s.r.toFixed(1)}px`);
    el.style.setProperty("--lf", String(feather));
    el.dataset.full = fullRef.current ? "true" : "false";
    if (fullRef.current) el.style.setProperty("--lr", `${diag}px`);
  }, [feather]);

  const loopRef = useRef<() => void>(() => {});
  useEffect(() => {
    loopRef.current = () => {
      const s = state.current;
      const k = reducedRef.current ? 1 : 0.16;
      s.x += (s.tx - s.x) * k;
      s.y += (s.ty - s.y) * k;
      s.r += (s.tr - s.r) * (reducedRef.current ? 1 : 0.14);
      paint();
      const settled = Math.abs(s.tx - s.x) < 0.0005 && Math.abs(s.ty - s.y) < 0.0005 && Math.abs(s.tr - s.r) < 0.3;
      raf.current = settled ? 0 : requestAnimationFrame(() => loopRef.current());
    };
  }, [paint]);

  const kick = useCallback(() => {
    if (!raf.current) raf.current = requestAnimationFrame(() => loopRef.current());
  }, []);

  useEffect(() => {
    paint();
    const el = ref.current;
    const ro = el ? new ResizeObserver(paint) : null;
    if (el) ro?.observe(el);
    return () => {
      ro?.disconnect();
      cancelAnimationFrame(raf.current);
    };
  }, [paint]);

  const toNorm = (e: React.PointerEvent) => {
    const rect = ref.current!.getBoundingClientRect();
    return { x: Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width)), y: Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height)) };
  };

  const onPointer = (e: React.PointerEvent) => {
    const { x, y } = toNorm(e);
    const s = state.current;
    s.tx = x;
    s.ty = y;
    if (!s.active) {
      s.active = true;
      s.tr = radius;
    }
    kick();
  };

  const onLeave = (e: React.PointerEvent) => {
    if (e.pointerType === "touch") return; // touch keeps the lens where it was released
    // Return to the idle lens in the centre so there is always a visible hint to explore.
    state.current.tx = 0.5;
    state.current.ty = 0.5;
    state.current.tr = radius;
    state.current.active = false;
    kick();
  };

  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const s = state.current;
    const step = 0.06;
    let handled = true;
    if (e.key === "ArrowLeft") s.tx = Math.max(0, s.tx - step);
    else if (e.key === "ArrowRight") s.tx = Math.min(1, s.tx + step);
    else if (e.key === "ArrowUp") s.ty = Math.max(0, s.ty - step);
    else if (e.key === "ArrowDown") s.ty = Math.min(1, s.ty + step);
    else if (e.key === "+" || e.key === "=") s.tr = Math.min(radius * 2.2, (s.tr || radius) + 30);
    else if (e.key === "-") s.tr = Math.max(60, (s.tr || radius) - 30);
    else if (e.key === "Enter" || e.key === " ") toggleFull();
    else handled = false;
    if (handled) {
      e.preventDefault();
      if (s.tr < 60 && !fullRef.current) s.tr = radius;
      kick();
    }
  };

  const toggleFull = () => {
    fullRef.current = !fullRef.current;
    setFull(fullRef.current);
    state.current.tr = radius;
    paint();
    kick();
  };

  const style = { "--lx": "50%", "--ly": "50%", "--lr": "0px", "--lf": feather } as CSSProperties;

  return (
    <div className={`reveal ${className}`}>
      <div
        ref={ref}
        className="reveal__stage"
        style={style}
        role="group"
        aria-label={label}
        aria-describedby={helpId}
        tabIndex={0}
        onPointerMove={onPointer}
        onPointerDown={onPointer}
        onPointerLeave={onLeave}
        onKeyDown={onKey}
      >
        <div className="reveal__bottom">{bottom}</div>
        <div className="reveal__top" aria-hidden="true">{top}</div>
      </div>
      <div className="reveal__bar">
        <p id={helpId} className="reveal__help">
          <span className="reveal__help-pointer">Move your cursor over the image to uncover what is underneath.</span>
          <span className="reveal__help-touch">Tap or drag across the image to uncover what is underneath.</span>
        </p>
        <button type="button" className="s-btn s-btn--ghost reveal__toggle" aria-pressed={full} onClick={toggleFull}>
          {full ? "Hide hidden layer" : "Reveal the hidden layer"}
        </button>
      </div>
    </div>
  );
}
