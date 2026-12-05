import type Lenis from "lenis";

// Single shared Lenis instance (created in SmoothScroll) so any component can
// read scroll velocity or scroll programmatically without prop drilling.
let instance: Lenis | null = null;

export const getLenis = () => instance;
export const setLenis = (lenis: Lenis | null) => {
  instance = lenis;
};
