import { useState } from "react";
import { useReducedMotion } from "./useReducedMotion";

let capableCache: boolean | null = null;
/** WebGL available and not a low-end / data-saver device. Probed once, synchronously (client-only app). */
function canRunRichMotion(): boolean {
  if (capableCache === null) capableCache = webglAvailable() && !lowEndDevice();
  return capableCache;
}

/** True when heavy WebGL effects (3D stage, fluid reveal) may run. */
export function useRichMotion(): boolean {
  const reduced = useReducedMotion();
  return !reduced && canRunRichMotion();
}

export type StageMode = "webgl" | "static";

function webglAvailable(): boolean {
  try {
    const canvas = document.createElement("canvas");
    const gl = canvas.getContext("webgl2") || canvas.getContext("webgl");
    return Boolean(gl);
  } catch {
    return false;
  }
}

function lowEndDevice(): boolean {
  const nav = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
  if (nav.connection?.saveData) return true;
  if (typeof nav.deviceMemory === "number" && nav.deviceMemory <= 2) return true;
  if (typeof nav.hardwareConcurrency === "number" && nav.hardwareConcurrency <= 2) return true;
  return false;
}

/**
 * Decides whether the scroll-driven 3D stage may run. Anything that cannot
 * (reduced motion, no WebGL, low-end/data-saver device, context lost) gets the
 * static, fully readable version of the same content.
 */
export function useStageMode(): { mode: StageMode; fail: () => void } {
  const reduced = useReducedMotion();
  const [failed, setFailed] = useState(false);
  // Client-only app: safe to probe capabilities synchronously on first render, which avoids a layout jump.
  const [capable] = useState(canRunRichMotion);

  const mode: StageMode = !reduced && !failed && capable ? "webgl" : "static";
  return { mode, fail: () => setFailed(true) };
}
