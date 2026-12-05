import { useEffect, useRef, type MutableRefObject } from "react";
import { createStageScene } from "./stage-scene";

type Props = { progressRef: MutableRefObject<number>; onFail: () => void };

/** Lazy-loaded (see Stage.tsx) so three.js is never part of the initial bundle. */
export default function StageCanvas({ progressRef, onFail }: Props) {
  const hostRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const progress = {
      get current() {
        return progressRef.current;
      },
    };
    const handle = createStageScene(host, progress, onFail);
    return () => handle.dispose();
  }, [progressRef, onFail]);

  return <div ref={hostRef} className="stage__canvas" aria-hidden="true" />;
}
