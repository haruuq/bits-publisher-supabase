import * as THREE from "three";

/**
 * Fluid-simulation cursor reveal.
 *
 * A small GPU Navier–Stokes solver (advection, vorticity, pressure projection) runs on half-float
 * render targets. Moving the pointer injects velocity and "dye"; the dye field is the mask that peels
 * the page away to reveal a photograph underneath, with refraction and a red rim along the liquid edge.
 * Scrolling also stirs the liquid, so the effect is reachable on touch devices without a cursor.
 */

/**
 * Look & feel. Everything you are likely to want to adjust lives here.
 * - Clearer photo: raise PHOTO_BRIGHTNESS, lower REFRACTION, lower SWIRL.
 * - More "liquid": raise SWIRL / REFRACTION, lower VELOCITY_DAMPING.
 */
const TUNING = {
  SWIRL: 5.5, // vorticity strength: how much the liquid curls (was 9)
  FORCE: 3000, // how hard the cursor pushes the liquid (was 3000)
  VELOCITY_DAMPING: 2.2, // how quickly motion settles; higher = calmer (was 0.7)
  DYE_FADE: 0.55, // how slowly the revealed area dissolves; lower = stays longer (was 0.85)
  DYE_AMOUNT: 2.4, // density per stroke; higher = fully opaque photo inside the blob (was 1.5)
  BRUSH: 0.0040, // brush radius (desktop); larger = wider reveal (was 0.0040)
  BRUSH_SMALL: 0.0075, // brush radius on small screens
  REFRACTION: 0.015, // edge distortion; keep low so the photo stays readable (was 0.12)
  PHOTO_BRIGHTNESS: 1.45, // brightness of the revealed photo (was 1.12)
  PHOTO_LIFT: 0.82, // gamma < 1 lifts the dark tones of the photo
  RIM: 0.4, // strength of the thin red contour (was 0.55)
  SHEEN: 0.5, // glassy highlight on edges (was 1.4)
} as const;

type Opts = {
  images: string[];
  /** 0..1 scroll progress of the stage; selects which photo is revealed. Omit for a single image. */
  progress?: { readonly current: number };
  onFail: () => void;
};

const VERT = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

const FRAG = {
  splat: /* glsl */ `
    precision highp float;
    varying vec2 vUv;
    uniform sampler2D uTarget; uniform float uAspect; uniform vec3 uColor; uniform vec2 uPoint; uniform float uRadius;
    void main() {
      vec2 p = vUv - uPoint; p.x *= uAspect;
      vec3 splat = exp(-dot(p, p) / uRadius) * uColor;
      gl_FragColor = vec4(texture2D(uTarget, vUv).xyz + splat, 1.0);
    }`,
  advect: /* glsl */ `
    precision highp float;
    varying vec2 vUv;
    uniform sampler2D uVelocity; uniform sampler2D uSource; uniform vec2 uTexel; uniform float uDt; uniform float uDissipation;
    void main() {
      vec2 coord = vUv - uDt * texture2D(uVelocity, vUv).xy * uTexel;
      gl_FragColor = texture2D(uSource, coord) / (1.0 + uDissipation * uDt);
    }`,
  curl: /* glsl */ `
    precision highp float;
    varying vec2 vUv; uniform sampler2D uVelocity; uniform vec2 uTexel;
    void main() {
      float L = texture2D(uVelocity, vUv - vec2(uTexel.x, 0.0)).y;
      float R = texture2D(uVelocity, vUv + vec2(uTexel.x, 0.0)).y;
      float T = texture2D(uVelocity, vUv + vec2(0.0, uTexel.y)).x;
      float B = texture2D(uVelocity, vUv - vec2(0.0, uTexel.y)).x;
      gl_FragColor = vec4(0.5 * (R - L - T + B), 0.0, 0.0, 1.0);
    }`,
  vorticity: /* glsl */ `
    precision highp float;
    varying vec2 vUv; uniform sampler2D uVelocity; uniform sampler2D uCurl; uniform vec2 uTexel; uniform float uStrength; uniform float uDt;
    void main() {
      float L = texture2D(uCurl, vUv - vec2(uTexel.x, 0.0)).x;
      float R = texture2D(uCurl, vUv + vec2(uTexel.x, 0.0)).x;
      float T = texture2D(uCurl, vUv + vec2(0.0, uTexel.y)).x;
      float B = texture2D(uCurl, vUv - vec2(0.0, uTexel.y)).x;
      float C = texture2D(uCurl, vUv).x;
      vec2 force = 0.5 * vec2(abs(T) - abs(B), abs(R) - abs(L));
      force /= length(force) + 0.0001;
      force *= uStrength * C; force.y *= -1.0;
      vec2 vel = texture2D(uVelocity, vUv).xy + force * uDt;
      gl_FragColor = vec4(clamp(vel, -1000.0, 1000.0), 0.0, 1.0);
    }`,
  divergence: /* glsl */ `
    precision highp float;
    varying vec2 vUv; uniform sampler2D uVelocity; uniform vec2 uTexel;
    void main() {
      float L = texture2D(uVelocity, vUv - vec2(uTexel.x, 0.0)).x;
      float R = texture2D(uVelocity, vUv + vec2(uTexel.x, 0.0)).x;
      float T = texture2D(uVelocity, vUv + vec2(0.0, uTexel.y)).y;
      float B = texture2D(uVelocity, vUv - vec2(0.0, uTexel.y)).y;
      vec2 C = texture2D(uVelocity, vUv).xy;
      if (vUv.x - uTexel.x < 0.0) L = -C.x;
      if (vUv.x + uTexel.x > 1.0) R = -C.x;
      if (vUv.y + uTexel.y > 1.0) T = -C.y;
      if (vUv.y - uTexel.y < 0.0) B = -C.y;
      gl_FragColor = vec4(0.5 * (R - L + T - B), 0.0, 0.0, 1.0);
    }`,
  clear: /* glsl */ `
    precision highp float;
    varying vec2 vUv; uniform sampler2D uTexture; uniform float uValue;
    void main() { gl_FragColor = uValue * texture2D(uTexture, vUv); }`,
  pressure: /* glsl */ `
    precision highp float;
    varying vec2 vUv; uniform sampler2D uPressure; uniform sampler2D uDivergence; uniform vec2 uTexel;
    void main() {
      float L = texture2D(uPressure, vUv - vec2(uTexel.x, 0.0)).x;
      float R = texture2D(uPressure, vUv + vec2(uTexel.x, 0.0)).x;
      float T = texture2D(uPressure, vUv + vec2(0.0, uTexel.y)).x;
      float B = texture2D(uPressure, vUv - vec2(0.0, uTexel.y)).x;
      float div = texture2D(uDivergence, vUv).x;
      gl_FragColor = vec4((L + R + B + T - div) * 0.25, 0.0, 0.0, 1.0);
    }`,
  gradient: /* glsl */ `
    precision highp float;
    varying vec2 vUv; uniform sampler2D uPressure; uniform sampler2D uVelocity; uniform vec2 uTexel;
    void main() {
      float L = texture2D(uPressure, vUv - vec2(uTexel.x, 0.0)).x;
      float R = texture2D(uPressure, vUv + vec2(uTexel.x, 0.0)).x;
      float T = texture2D(uPressure, vUv + vec2(0.0, uTexel.y)).x;
      float B = texture2D(uPressure, vUv - vec2(0.0, uTexel.y)).x;
      vec2 vel = texture2D(uVelocity, vUv).xy - vec2(R - L, T - B);
      gl_FragColor = vec4(vel, 0.0, 1.0);
    }`,
  display: /* glsl */ `
    precision highp float;
    varying vec2 vUv;
    uniform sampler2D uDye; uniform sampler2D uTexA; uniform sampler2D uTexB;
    uniform float uRefraction; uniform float uLift; uniform float uBright; uniform float uRim; uniform float uSheen;
    uniform float uMix; uniform float uView; uniform float uAspA; uniform float uAspB; uniform vec2 uTexel; uniform float uTime;
    vec2 cover(vec2 uv, float img, float view) {
      vec2 s = vec2(1.0);
      if (view > img) s.y = img / view; else s.x = view / img;
      return (uv - 0.5) * s + 0.5;
    }
    void main() {
      float m = texture2D(uDye, vUv).r;
      float gx = texture2D(uDye, vUv + vec2(uTexel.x, 0.0)).r - texture2D(uDye, vUv - vec2(uTexel.x, 0.0)).r;
      float gy = texture2D(uDye, vUv + vec2(0.0, uTexel.y)).r - texture2D(uDye, vUv - vec2(0.0, uTexel.y)).r;
      vec2 g = vec2(gx, gy);
      m += 0.006 * sin(vUv.x * 38.0 + uTime * 1.4 + vUv.y * 27.0) * smoothstep(0.05, 0.3, m);
      float reveal = smoothstep(0.16, 0.3, m);
      vec2 uv = vUv + g * uRefraction * reveal;
      vec3 a = texture2D(uTexA, cover(uv, uAspA, uView)).rgb;
      vec3 b = texture2D(uTexB, cover(uv, uAspB, uView)).rgb;
      vec3 col = pow(mix(a, b, uMix), vec3(uLift)) * uBright;
      float rim = exp(-pow((m - 0.27) / 0.03, 2.0));
      col += rim * vec3(1.0, 0.2, 0.26) * uRim;
      col += min(length(g), 0.12) * vec3(0.55, 0.75, 1.0) * uSheen * reveal;
      gl_FragColor = vec4(col * reveal, reveal);
    }`,
};

type Target = THREE.WebGLRenderTarget;
type Pair = { read: Target; write: Target; swap: () => void };

export function createLiquidReveal(host: HTMLElement, opts: Opts): { dispose: () => void } {
  const small = window.innerWidth < 820;
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ alpha: true, antialias: false, premultipliedAlpha: true, powerPreference: "high-performance" });
  } catch {
    opts.onFail();
    return { dispose: () => {} };
  }
  const gl = renderer.getContext();
  const floatOk = renderer.capabilities.isWebGL2 && (gl.getExtension("EXT_color_buffer_half_float") || gl.getExtension("EXT_color_buffer_float"));
  if (!floatOk) {
    renderer.dispose();
    opts.onFail();
    return { dispose: () => {} };
  }

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, small ? 1.25 : 1.5));
  renderer.setClearColor(0x000000, 0);
  const canvas = renderer.domElement;
  canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;";
  canvas.setAttribute("aria-hidden", "true");
  host.appendChild(canvas);
  const lost = (e: Event) => {
    e.preventDefault();
    opts.onFail();
  };
  canvas.addEventListener("webglcontextlost", lost);

  const SIM = small ? 96 : 128;
  const DYE = small ? 320 : 512;
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  const scene = new THREE.Scene();
  scene.add(quad);

  const mat = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>) =>
    new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader, uniforms, depthTest: false, depthWrite: false });

  const u = (v: unknown): THREE.IUniform => ({ value: v });
  const M = {
    splat: mat(FRAG.splat, { uTarget: u(null), uAspect: u(1), uColor: u(new THREE.Vector3()), uPoint: u(new THREE.Vector2()), uRadius: u(0.003) }),
    advect: mat(FRAG.advect, { uVelocity: u(null), uSource: u(null), uTexel: u(new THREE.Vector2()), uDt: u(0.016), uDissipation: u(1) }),
    curl: mat(FRAG.curl, { uVelocity: u(null), uTexel: u(new THREE.Vector2()) }),
    vorticity: mat(FRAG.vorticity, { uVelocity: u(null), uCurl: u(null), uTexel: u(new THREE.Vector2()), uStrength: u(TUNING.SWIRL), uDt: u(0.016) }),
    divergence: mat(FRAG.divergence, { uVelocity: u(null), uTexel: u(new THREE.Vector2()) }),
    clear: mat(FRAG.clear, { uTexture: u(null), uValue: u(0.8) }),
    pressure: mat(FRAG.pressure, { uPressure: u(null), uDivergence: u(null), uTexel: u(new THREE.Vector2()) }),
    gradient: mat(FRAG.gradient, { uPressure: u(null), uVelocity: u(null), uTexel: u(new THREE.Vector2()) }),
    display: mat(FRAG.display, {
      uRefraction: u(TUNING.REFRACTION), uLift: u(TUNING.PHOTO_LIFT), uBright: u(TUNING.PHOTO_BRIGHTNESS), uRim: u(TUNING.RIM), uSheen: u(TUNING.SHEEN),
      uDye: u(null), uTexA: u(null), uTexB: u(null), uMix: u(0), uView: u(1), uAspA: u(1.5), uAspB: u(1.5), uTexel: u(new THREE.Vector2()), uTime: u(0),
    }),
  };
  M.display.transparent = true;
  M.display.blending = THREE.NoBlending;

  const rtOpts = { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, stencilBuffer: false } as const;
  const makeRT = (w: number, h: number) => new THREE.WebGLRenderTarget(w, h, rtOpts);
  const makePair = (w: number, h: number): Pair => {
    const p = { read: makeRT(w, h), write: makeRT(w, h), swap() { [p.read, p.write] = [p.write, p.read]; } };
    return p;
  };
  const dims = (res: number) => {
    const w = canvas.width || 1;
    const h = canvas.height || 1;
    let a = w / h;
    if (a < 1) a = 1 / a;
    const lo = Math.round(res);
    const hi = Math.round(res * a);
    return w > h ? { w: hi, h: lo } : { w: lo, h: hi };
  };

  let velocity: Pair, dye: Pair, pressure: Pair;
  let divergenceRT: Target, curlRT: Target;
  let simD = { w: 1, h: 1 };
  let dyeD = { w: 1, h: 1 };

  const disposeTargets = () => {
    [velocity, dye, pressure].forEach((p) => {
      p?.read.dispose();
      p?.write.dispose();
    });
    divergenceRT?.dispose();
    curlRT?.dispose();
  };
  const build = () => {
    disposeTargets();
    simD = dims(SIM);
    dyeD = dims(DYE);
    velocity = makePair(simD.w, simD.h);
    dye = makePair(dyeD.w, dyeD.h);
    pressure = makePair(simD.w, simD.h);
    divergenceRT = makeRT(simD.w, simD.h);
    curlRT = makeRT(simD.w, simD.h);
    M.display.uniforms.uTexel.value.set(1 / dyeD.w, 1 / dyeD.h);
  };

  const resize = () => {
    const w = host.clientWidth || 1;
    const h = host.clientHeight || 1;
    renderer.setSize(w, h, false);
    M.display.uniforms.uView.value = w / h;
    build();
  };
  let resizeTimer = 0;
  const ro = new ResizeObserver(() => {
    window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(resize, 120);
  });
  resize();
  ro.observe(host);

  const blit = (material: THREE.ShaderMaterial, target: Target | null) => {
    quad.material = material;
    renderer.setRenderTarget(target);
    renderer.render(scene, camera);
  };

  // ── Photos (cover-fitted in the shader). Falls back gracefully if one fails to load.
  const placeholder = new THREE.DataTexture(new Uint8Array([6, 12, 30, 255]), 1, 1);
  placeholder.needsUpdate = true;
  const textures: THREE.Texture[] = opts.images.map(() => placeholder);
  const aspects: number[] = opts.images.map(() => 1.5);
  const loader = new THREE.TextureLoader();
  opts.images.forEach((src, i) => {
    loader.load(
      src,
      (tex) => {
        tex.colorSpace = THREE.SRGBColorSpace;
        textures[i] = tex;
        aspects[i] = tex.image.width / tex.image.height;
      },
      undefined,
      () => {}
    );
  });
  let shownIndex = 0;

  // ── Input → splats
  let lastInput = performance.now();
  const splat = (x: number, y: number, dx: number, dy: number, strength = 1) => {
    const aspect = canvas.width / canvas.height;
    M.splat.uniforms.uAspect.value = aspect;
    M.splat.uniforms.uPoint.value.set(x, y);
    M.splat.uniforms.uRadius.value = (small ? TUNING.BRUSH_SMALL : TUNING.BRUSH) * (aspect > 1 ? 1 : 1 / aspect);
    M.splat.uniforms.uTarget.value = velocity.read.texture;
    M.splat.uniforms.uColor.value.set(dx * TUNING.FORCE, dy * TUNING.FORCE, 0);
    blit(M.splat, velocity.write);
    velocity.swap();
    M.splat.uniforms.uTarget.value = dye.read.texture;
    M.splat.uniforms.uColor.value.set(TUNING.DYE_AMOUNT * strength, 0, 0);
    blit(M.splat, dye.write);
    dye.swap();
    lastInput = performance.now();
  };

  const prev = { x: -1, y: -1 };
  const onPointer = (e: PointerEvent) => {
    const r = canvas.getBoundingClientRect();
    if (r.width === 0 || e.clientY < r.top || e.clientY > r.bottom || e.clientX < r.left || e.clientX > r.right) {
      prev.x = -1;
      return;
    }
    const x = (e.clientX - r.left) / r.width;
    const y = 1 - (e.clientY - r.top) / r.height;
    if (prev.x >= 0) {
      const dx = x - prev.x;
      const dy = y - prev.y;
      if (Math.abs(dx) + Math.abs(dy) > 0.0004) splat(x, y, dx, dy);
    }
    prev.x = x;
    prev.y = y;
  };
  window.addEventListener("pointermove", onPointer, { passive: true });
  const onLeave = () => {
    prev.x = -1;
  };
  document.addEventListener("pointerleave", onLeave);

  // Intro swirl so the effect announces itself without a mouse.
  const intro = Array.from({ length: 7 }, (_, i) => i);
  let introStart = -1;

  // Scroll stirs the liquid too (works on touch devices).
  let lastProgress = opts.progress?.current ?? 0;
  let scrollX = 0.5;

  const visibleObserver = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
  });
  let visible = true;
  visibleObserver.observe(host);

  let lastNow = performance.now();
  let raf = 0;
  let timeAcc = 0;
  let mixIdx = 0;

  const step = (dt: number) => {
    M.curl.uniforms.uVelocity.value = velocity.read.texture;
    M.curl.uniforms.uTexel.value.set(1 / simD.w, 1 / simD.h);
    blit(M.curl, curlRT);

    M.vorticity.uniforms.uVelocity.value = velocity.read.texture;
    M.vorticity.uniforms.uCurl.value = curlRT.texture;
    M.vorticity.uniforms.uTexel.value.set(1 / simD.w, 1 / simD.h);
    M.vorticity.uniforms.uDt.value = dt;
    blit(M.vorticity, velocity.write);
    velocity.swap();

    M.divergence.uniforms.uVelocity.value = velocity.read.texture;
    M.divergence.uniforms.uTexel.value.set(1 / simD.w, 1 / simD.h);
    blit(M.divergence, divergenceRT);

    M.clear.uniforms.uTexture.value = pressure.read.texture;
    blit(M.clear, pressure.write);
    pressure.swap();

    M.pressure.uniforms.uDivergence.value = divergenceRT.texture;
    M.pressure.uniforms.uTexel.value.set(1 / simD.w, 1 / simD.h);
    for (let i = 0; i < (small ? 14 : 20); i++) {
      M.pressure.uniforms.uPressure.value = pressure.read.texture;
      blit(M.pressure, pressure.write);
      pressure.swap();
    }

    M.gradient.uniforms.uPressure.value = pressure.read.texture;
    M.gradient.uniforms.uVelocity.value = velocity.read.texture;
    M.gradient.uniforms.uTexel.value.set(1 / simD.w, 1 / simD.h);
    blit(M.gradient, velocity.write);
    velocity.swap();

    const texel = new THREE.Vector2(1 / simD.w, 1 / simD.h);
    M.advect.uniforms.uTexel.value = texel;
    M.advect.uniforms.uDt.value = dt;
    M.advect.uniforms.uVelocity.value = velocity.read.texture;
    M.advect.uniforms.uSource.value = velocity.read.texture;
    M.advect.uniforms.uDissipation.value = TUNING.VELOCITY_DAMPING;
    blit(M.advect, velocity.write);
    velocity.swap();

    M.advect.uniforms.uVelocity.value = velocity.read.texture;
    M.advect.uniforms.uSource.value = dye.read.texture;
    M.advect.uniforms.uDissipation.value = TUNING.DYE_FADE;
    blit(M.advect, dye.write);
    dye.swap();
  };

  const tick = () => {
    raf = requestAnimationFrame(tick);
    const now = performance.now();
    const dt = Math.min((now - lastNow) / 1000, 1 / 30);
    lastNow = now;
    if (!visible || document.hidden) return;

    // Intro swirl, once, after the first photo has had a moment to load.
    if (introStart < 0 && now > 500) introStart = now;
    if (introStart >= 0 && intro.length) {
      const t = (now - introStart) / 1000;
      while (intro.length && t > intro[0] * 0.09) {
        const i = intro.shift()!;
        const a = i / 6;
        splat(0.2 + a * 0.45, 0.5 + Math.sin(a * Math.PI * 1.6) * 0.18, 0.012, Math.cos(a * Math.PI * 1.6) * 0.01, 0.9);
      }
    }

    if (opts.progress) {
      const p = opts.progress.current;
      const dp = p - lastProgress;
      lastProgress = p;
      if (Math.abs(dp) > 0.0006) {
        scrollX = (scrollX + 0.173 + Math.abs(dp) * 9) % 1;
        const y = 0.5 + Math.sin(p * 31) * 0.32;
        splat(0.1 + scrollX * 0.8, y, Math.sin(p * 17) * 0.01, (dp > 0 ? 1 : -1) * 0.012, Math.min(1, 0.45 + Math.abs(dp) * 60));
      }
      // Reveal photo follows the stage section: hero, intro, mission, vision.
      const idx = p < 0.24 ? 0 : p < 0.5 ? 1 : p < 0.76 ? 2 : 3;
      const target = Math.min(idx, opts.images.length - 1);
      mixIdx += (target - mixIdx) * (1 - Math.exp(-dt * 3.2));
    }

    // Skip the (relatively expensive) solver once everything has faded out and nothing is happening.
    if (now - lastInput > 8000) return;

    timeAcc += dt;
    step(dt);

    const lo = Math.max(0, Math.min(opts.images.length - 1, Math.floor(mixIdx)));
    const hi = Math.min(opts.images.length - 1, lo + 1);
    shownIndex = lo;
    const D = M.display.uniforms;
    D.uDye.value = dye.read.texture;
    D.uTexA.value = textures[lo];
    D.uTexB.value = textures[hi];
    D.uAspA.value = aspects[lo];
    D.uAspB.value = aspects[hi];
    D.uMix.value = hi === lo ? 0 : Math.min(1, Math.max(0, mixIdx - lo));
    D.uTime.value = timeAcc;
    blit(M.display, null);
  };
  tick();
  void shownIndex;

  return {
    dispose: () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(resizeTimer);
      ro.disconnect();
      visibleObserver.disconnect();
      window.removeEventListener("pointermove", onPointer);
      document.removeEventListener("pointerleave", onLeave);
      canvas.removeEventListener("webglcontextlost", lost);
      disposeTargets();
      Object.values(M).forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
      placeholder.dispose();
      quad.geometry.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}
