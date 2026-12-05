import * as THREE from "three";

export type SceneHandle = { dispose: () => void };
type Progress = { current: number };

// ── Logo path ────────────────────────────────────────────────────────────────
// One continuous spline through these waypoints: [progress, x, y, z, pitch, yaw, scale].
// The logo stays mostly face-on (|yaw| <= ~0.6 rad) so it never turns edge-on into a sliver, and it
// swoops through the centre at depth while text panels are swapped, instead of easing to a stop
// at every waypoint (which is what read as "stuck, then snapping").
const WAYPOINTS: number[][] = [
  [0.0, 2.6, 0.0, 0.0, 0.0, -0.35, 1.0],
  [0.12, 2.6, 0.08, 0.0, 0.03, 0.0, 1.0],
  [0.25, 0.0, 0.0, -2.2, 0.0, 0.25, 0.85],
  [0.36, -2.8, 0.05, -1.0, 0.04, 0.55, 0.88],
  [0.44, -2.8, 0.15, -1.0, 0.06, 0.45, 0.88],
  [0.52, 0.0, 0.0, -2.4, 0.0, 0.0, 0.85],
  [0.62, 2.9, 0.05, -1.4, -0.04, -0.55, 0.9],
  [0.7, 2.9, 0.12, -1.4, -0.06, -0.45, 0.9],
  [0.76, 0.0, 0.0, -2.6, 0.0, 0.0, 0.88],
  [0.87, -2.7, 0.1, -2.3, 0.04, 0.5, 0.95],
  [1.0, -2.6, 0.2, -3.0, 0.06, 0.6, 1.0],
];
const BUMPS = [0.25, 0.52, 0.76]; // moments the layered logo briefly "explodes" in depth

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/** Monotone cubic Hermite (Fritsch–Carlson) per channel: C1-continuous, never overshoots the waypoints. */
function makeSpline(points: number[][]) {
  const n = points.length;
  const channels = points[0].length - 1;
  const t = points.map((p) => p[0]);
  const tangents: number[][] = [];
  for (let c = 1; c <= channels; c++) {
    const y = points.map((p) => p[c]);
    const d = Array.from({ length: n - 1 }, (_, i) => (y[i + 1] - y[i]) / (t[i + 1] - t[i]));
    const m = new Array<number>(n).fill(0);
    m[0] = d[0];
    m[n - 1] = d[n - 2];
    for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2;
    for (let i = 0; i < n - 1; i++) {
      if (d[i] === 0) {
        m[i] = 0;
        m[i + 1] = 0;
        continue;
      }
      const a = m[i] / d[i];
      const b = m[i + 1] / d[i];
      const h = Math.hypot(a, b);
      if (h > 3) {
        m[i] = (3 * a * d[i]) / h;
        m[i + 1] = (3 * b * d[i]) / h;
      }
    }
    tangents.push(m);
  }
  return (p: number): number[] => {
    const x = clamp01(p);
    let i = 0;
    while (i < n - 2 && x > t[i + 1]) i++;
    const h = t[i + 1] - t[i];
    const u = (x - t[i]) / h;
    const u2 = u * u;
    const u3 = u2 * u;
    const h00 = 2 * u3 - 3 * u2 + 1;
    const h10 = u3 - 2 * u2 + u;
    const h01 = -2 * u3 + 3 * u2;
    const h11 = u3 - u2;
    return tangents.map((m, k) => {
      const c = k + 1;
      return h00 * points[i][c] + h10 * h * m[i] + h01 * points[i + 1][c] + h11 * h * m[i + 1];
    });
  };
}
const sampleLogo = makeSpline(WAYPOINTS);

function glowTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d")!;
  const grad = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  grad.addColorStop(0, "rgba(91,148,224,0.9)");
  grad.addColorStop(0.45, "rgba(50,108,186,0.28)");
  grad.addColorStop(1, "rgba(50,108,186,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createStageScene(host: HTMLElement, progress: Progress, onFail: () => void): SceneHandle {
  const small = window.innerWidth < 820;
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ alpha: true, antialias: !small, powerPreference: "high-performance" });
  } catch {
    onFail();
    return { dispose: () => {} };
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, small ? 1.5 : 2));
  renderer.setClearColor(0x000000, 0);
  const canvas = renderer.domElement;
  canvas.setAttribute("aria-hidden", "true");
  canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;";
  host.appendChild(canvas);

  const lost = (e: Event) => {
    e.preventDefault();
    onFail();
  };
  canvas.addEventListener("webglcontextlost", lost);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 80);
  camera.position.set(0, 0, 9);

  // ── Logo: stacked copies of the official PNG give a layered, extruded look when rotated.
  const logo = new THREE.Group();
  scene.add(logo);
  const LAYERS = small ? 5 : 8;
  const layerMats: THREE.MeshBasicMaterial[] = [];
  const layers: THREE.Mesh[] = [];
  const planeGeo = new THREE.PlaneGeometry(4.6, 4.6);
  const texture = new THREE.TextureLoader().load("/brand/bits-blue.png", () => {
    loaded = true;
  });
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  let loaded = false;
  let fade = 0;
  for (let i = 0; i < LAYERS; i++) {
    const front = i === LAYERS - 1;
    const mat = new THREE.MeshBasicMaterial({ map: texture, transparent: true, opacity: 0, depthWrite: false });
    layerMats.push(mat);
    const mesh = new THREE.Mesh(planeGeo, mat);
    layers.push(mesh);
    mesh.userData.base = (i - (LAYERS - 1)) * 0.09;
    mesh.userData.alpha = front ? 1 : 0.1 + (i / LAYERS) * 0.2;
    logo.add(mesh);
  }

  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }));
  glow.scale.set(11, 11, 1);
  glow.position.z = -1;
  scene.add(glow);

  // ── Node network: echoes the circuit nodes in the mane. Swells outward as you scroll.
  const N = small ? 64 : 120;
  const base = new Float32Array(N * 3);
  const pos = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
    const r = 5.2 + Math.random() * 3.6;
    const th = Math.random() * Math.PI * 2;
    const ph = Math.acos(2 * Math.random() - 1);
    base[i * 3] = r * Math.sin(ph) * Math.cos(th);
    base[i * 3 + 1] = r * Math.sin(ph) * Math.sin(th) * 0.7;
    base[i * 3 + 2] = r * Math.cos(ph) - 2;
  }
  pos.set(base);
  const pointsGeo = new THREE.BufferGeometry();
  pointsGeo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  const pointsMat = new THREE.PointsMaterial({ color: 0xcfe0fa, size: small ? 0.11 : 0.09, transparent: true, opacity: 0, depthWrite: false });
  const points = new THREE.Points(pointsGeo, pointsMat);

  const edges: number[] = [];
  for (let i = 0; i < N; i++) {
    const d: [number, number][] = [];
    for (let j = 0; j < N; j++) {
      if (j === i) continue;
      const dx = base[i * 3] - base[j * 3], dy = base[i * 3 + 1] - base[j * 3 + 1], dz = base[i * 3 + 2] - base[j * 3 + 2];
      d.push([dx * dx + dy * dy + dz * dz, j]);
    }
    d.sort((x, y) => x[0] - y[0]);
    edges.push(i, d[0][1], i, d[1][1]);
  }
  const linePos = new Float32Array(edges.length * 3);
  const lineGeo = new THREE.BufferGeometry();
  lineGeo.setAttribute("position", new THREE.BufferAttribute(linePos, 3));
  const lineMat = new THREE.LineBasicMaterial({ color: 0x5b94e0, transparent: true, opacity: 0, depthWrite: false });
  const lines = new THREE.LineSegments(lineGeo, lineMat);

  const network = new THREE.Group();
  network.add(points, lines);
  scene.add(network);

  // ── Sizing, pointer parallax, visibility
  let narrow = small;
  const resize = () => {
    const w = host.clientWidth || 1;
    const h = host.clientHeight || 1;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    narrow = w < 820;
  };
  resize();
  const ro = new ResizeObserver(resize);
  ro.observe(host);

  const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
  const fine = window.matchMedia("(pointer: fine)").matches;
  const onPointer = (e: PointerEvent) => {
    pointer.tx = (e.clientX / window.innerWidth - 0.5) * 2;
    pointer.ty = (e.clientY / window.innerHeight - 0.5) * 2;
  };
  if (fine) window.addEventListener("pointermove", onPointer, { passive: true });

  let visible = true;
  const io = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
  });
  io.observe(host);

  let raf = 0;
  let smoothP = progress.current;
  const t0 = performance.now();
  let lastTime = 0;

  const tick = () => {
    raf = requestAnimationFrame(tick);
    if (!visible || document.hidden) return;
    const time = (performance.now() - t0) / 1000;
    const dt = Math.min(0.05, time - lastTime);
    lastTime = time;
    // Frame-rate independent damping on top of Lenis' own smoothing: removes tiny scroll jitter only.
    smoothP += (progress.current - smoothP) * (1 - Math.exp(-dt * 14));
    const p = smoothP;
    if (loaded && fade < 1) fade = Math.min(1, fade + 0.035);

    const [x, y, z, rx, ry, sc] = sampleLogo(p);
    const spread = 1 + BUMPS.reduce((acc, c) => acc + Math.exp(-(((p - c) / 0.045) ** 2)), 0) * 1.1;
    const nx = narrow ? x * 0.12 : x;
    const ny = narrow ? y + 1.55 : y;
    const s = narrow ? sc * 0.55 : sc;
    pointer.x += (pointer.tx - pointer.x) * 0.06;
    pointer.y += (pointer.ty - pointer.y) * 0.06;

    logo.position.set(nx, ny + Math.sin(time * 0.8) * 0.06, z);
    logo.rotation.set(rx + pointer.y * 0.08, ry + pointer.x * 0.18 + Math.sin(time * 0.35) * 0.05, 0);
    logo.scale.setScalar(s);
    layers.forEach((m, i) => {
      m.position.z = (m.userData.base as number) * spread;
      layerMats[i].opacity = (m.userData.alpha as number) * fade;
    });
    glow.material.opacity = 0.55 * fade;
    glow.position.set(nx, ny, z - 1.2);

    // Network: swells outward as you scroll and drifts gently. It never rotates far enough to go edge-on
    // (that is what used to collapse it into a vertical clump at the end).
    const swell = 1 + p * 0.55 + Math.sin(clamp01(p) * Math.PI) * 0.2;
    for (let i = 0; i < N * 3; i += 3) {
      pos[i] = base[i] * swell;
      pos[i + 1] = base[i + 1] * swell;
      pos[i + 2] = base[i + 2] * swell;
    }
    pointsGeo.attributes.position.needsUpdate = true;
    for (let e = 0; e < edges.length; e++) {
      const n = edges[e] * 3;
      linePos[e * 3] = pos[n];
      linePos[e * 3 + 1] = pos[n + 1];
      linePos[e * 3 + 2] = pos[n + 2];
    }
    lineGeo.attributes.position.needsUpdate = true;
    network.rotation.y = Math.sin(p * Math.PI * 1.5) * 0.28 + Math.sin(time * 0.12) * 0.05;
    network.rotation.x = Math.sin(time * 0.2) * 0.04 + p * 0.1;
    const tail = 1 - clamp01((p - 0.88) / 0.12) * 0.55; // ease the network back at the very end
    pointsMat.opacity = 0.85 * fade * tail;
    lineMat.opacity = (0.16 + 0.1 * Math.sin(p * Math.PI)) * fade * tail;

    camera.position.z = 9 - Math.sin(clamp01(p) * Math.PI) * 1.2;
    camera.position.x = pointer.x * 0.25;
    camera.position.y = -pointer.y * 0.15;
    camera.lookAt(0, 0, -1);
    renderer.render(scene, camera);
  };
  tick();

  return {
    dispose: () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      window.removeEventListener("pointermove", onPointer);
      canvas.removeEventListener("webglcontextlost", lost);
      planeGeo.dispose();
      layerMats.forEach((m) => m.dispose());
      texture.dispose();
      (glow.material.map as THREE.Texture | null)?.dispose();
      glow.material.dispose();
      pointsGeo.dispose();
      pointsMat.dispose();
      lineGeo.dispose();
      lineMat.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}
