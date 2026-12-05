import { useMemo } from "react";

/**
 * Generated "circuit mane" pattern: nodes joined by curved traces, echoing the
 * circuit nodes in the BITS lion logo. Deterministic per seed so each activity
 * keeps its own recognisable pattern.
 */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

type Props = { seed: number; className?: string; stroke?: string; fill?: string };

export default function Glyph({ seed, className, stroke = "currentColor", fill = "currentColor" }: Props) {
  const { nodes, paths } = useMemo(() => {
    const rand = rng(seed * 7919);
    const count = 9;
    const pts = Array.from({ length: count }, (_, i) => {
      const col = i % 3;
      const row = Math.floor(i / 3);
      return { x: 40 + col * 110 + (rand() - 0.5) * 50, y: 36 + row * 78 + (rand() - 0.5) * 36, r: 4 + rand() * 4 };
    });
    const segs: string[] = [];
    for (let i = 0; i < count; i++) {
      const a = pts[i];
      const links = 1 + Math.floor(rand() * 2);
      for (let k = 0; k < links; k++) {
        const b = pts[Math.floor(rand() * count)];
        if (a === b) continue;
        const mx = (a.x + b.x) / 2 + (rand() - 0.5) * 60;
        const my = (a.y + b.y) / 2 + (rand() - 0.5) * 40;
        segs.push(`M${a.x.toFixed(1)} ${a.y.toFixed(1)} Q${mx.toFixed(1)} ${my.toFixed(1)} ${b.x.toFixed(1)} ${b.y.toFixed(1)}`);
      }
    }
    return { nodes: pts, paths: segs };
  }, [seed]);

  return (
    <svg className={className} viewBox="0 0 360 260" fill="none" aria-hidden="true" focusable="false">
      {paths.map((d, i) => (
        <path key={i} d={d} stroke={stroke} strokeWidth="2.2" strokeLinecap="round" opacity="0.8" />
      ))}
      {nodes.map((n, i) => (
        <circle key={i} cx={n.x} cy={n.y} r={n.r} fill={fill} />
      ))}
    </svg>
  );
}
