import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

// ---------------------------------------------------------------------------
// DOM references
// ---------------------------------------------------------------------------
const sceneEl = document.getElementById('scene');
const labelContainer = document.getElementById('labels');
const transitionEl = document.getElementById('transition');
const levelNameEl = document.getElementById('level-name');
const levelDotsEl = document.getElementById('level-dots');
const btnPrev = document.getElementById('btn-prev');
const btnNext = document.getElementById('btn-next');
const btnTour = document.getElementById('btn-tour');
const btnReset = document.getElementById('btn-reset');
const guideLog = document.getElementById('guide-log');
const askForm = document.getElementById('ask-form');
const askInput = document.getElementById('ask-input');
const depthSimple = document.getElementById('depth-simple');
const depthDeep = document.getElementById('depth-deep');
const healthEl = document.getElementById('health');
const healthText = document.getElementById('health-text');
const hintEl = document.getElementById('hint');

const ACCENT = 0x53e8d8;

// ---------------------------------------------------------------------------
// Renderer / scene / camera / controls / lights
// ---------------------------------------------------------------------------
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setClearColor(0x000000, 0);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.06;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
sceneEl.appendChild(renderer.domElement);

const scene = new THREE.Scene();
// Opaque backdrop + faint fog: the bloom pass composites against the frame
// buffer, and the fog adds depth across the wide board scene.
scene.background = new THREE.Color(0x05080f);
scene.fog = new THREE.FogExp2(0x05080f, 0.0055);

// Custom high-contrast Macro Studio Softbox Environment (baked into PMREM):
// dark negative-fill walls + bright overhead softbox + cool cyan rim strip +
// warm gold kicker card give real product-photography reflections across metals,
// gold BGA balls, clearcoat solder mask, and iridescent silicon.
function buildStudioEnvironment() {
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x04060b);

  const panel = (w, h, colorHex, intensity, pos, lookAt = [0, 0, 0]) => {
    const col = new THREE.Color(colorHex).multiplyScalar(intensity);
    const mat = new THREE.MeshBasicMaterial({ color: col, side: THREE.DoubleSide });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    m.position.set(...pos);
    m.lookAt(...lookAt);
    envScene.add(m);
  };

  // Large warm-white overhead main softbox
  panel(18, 12, 0xfff5e8, 3.6, [5, 14, 7]);
  // Secondary soft overhead fill strip for broad metallic gradients
  panel(24, 5, 0xd8e8ff, 1.8, [-6, 13, -4]);
  // Crisp cool-cyan rim strip light (defines beveled edges & silicon fins)
  panel(22, 3.2, 0x6ef2e8, 3.0, [-15, 5.5, -10]);
  // Warm amber/gold kicker card (makes gold BGA balls & copper contacts gleam)
  panel(12, 6, 0xffd296, 2.5, [15, 4, -8]);
  // Subtle cool front fill so front-facing metals keep form without washing out
  panel(14, 7, 0xb8d0f2, 1.15, [-3, 4.5, 16]);
  // Warm-slate studio bounce floor so underside metallic BGA balls catch rich
  // solid 3D gold reflections instead of dark black centers when orbited below.
  panel(36, 36, 0x3b4d68, 1.45, [0, -10, 0]);
  panel(18, 18, 0xffe4b8, 1.15, [6, -9, 6]);

  return envScene;
}
const pmrem = new THREE.PMREMGenerator(renderer);
pmrem.compileEquirectangularShader();
const studioEnvScene = buildStudioEnvironment();
scene.environment = pmrem.fromScene(studioEnvScene, 0.025).texture;
studioEnvScene.traverse((o) => {
  if (o.geometry) o.geometry.dispose();
  if (o.material) o.material.dispose();
});
pmrem.dispose();

const camera = new THREE.PerspectiveCamera(
  50, window.innerWidth / window.innerHeight, 0.1, 500
);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.06;
controls.minDistance = 2;
controls.maxDistance = 90;
controls.autoRotateSpeed = 1.0;

// Balanced macro studio rig: subtle ambient floor, warm-white key light with
// per-level fitted shadow frustum, cool cyan rim, and subtle warm back kicker.
scene.add(new THREE.AmbientLight(0x7c8fb0, 0.14));
scene.add(new THREE.HemisphereLight(0xc2d8ff, 0x090e18, 0.24));
const key = new THREE.DirectionalLight(0xfff7ee, 2.05);
key.position.set(9, 15, 11);
key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);
key.shadow.camera.left = -20;
key.shadow.camera.right = 20;
key.shadow.camera.top = 20;
key.shadow.camera.bottom = -20;
key.shadow.camera.near = 0.5;
key.shadow.camera.far = 80;
key.shadow.bias = -0.0003;
key.shadow.normalBias = 0.018;
key.shadow.radius = 2.5;
scene.add(key);
const rim = new THREE.DirectionalLight(ACCENT, 0.65);
rim.position.set(-11, 6, -9);
scene.add(rim);
const kicker = new THREE.DirectionalLight(0xffcf94, 0.32);
kicker.position.set(11, 3, -9);
scene.add(kicker);

// ---------------------------------------------------------------------------
// Small geometry & physical material helpers
// ---------------------------------------------------------------------------
function std(color, opts = {}) {
  return new THREE.MeshStandardMaterial(
    Object.assign({ color, roughness: 0.55, metalness: 0.15 }, opts)
  );
}
function phys(color, opts = {}) {
  return new THREE.MeshPhysicalMaterial(
    Object.assign({ color, roughness: 0.4, metalness: 0.2 }, opts)
  );
}
function box(w, h, d, material) {
  return new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
}

// Micro-beveled box geometry with smooth analytical edge normals, undistorted
// planar face UVs, and BoxGeometry's 6-material face group layout intact.
// Catches crisp specular rim highlights on real hardware corners.
function createBevelBoxGeo(w, h, d, radius = 0.05) {
  const r = Math.min(radius, w * 0.42, h * 0.42, d * 0.42);
  const seg = 6; // grid coordinates: -1, -2/3, -1/3, 0, 1/3, 2/3, 1
  const geo = new THREE.BoxGeometry(2, 2, 2, seg, seg, seg);
  const pos = geo.attributes.position;
  const norm = geo.attributes.normal;
  const uv = geo.attributes.uv;

  const hw = w / 2, hh = h / 2, hd = d / 2;
  const iw = Math.max(0, hw - r);
  const ih = Math.max(0, hh - r);
  const id = Math.max(0, hd - r);

  // Map normalized [-1, 1] grid coordinate onto flat interior [-inner, +inner]
  // with two smooth bevel steps along the outer radius band.
  const mapAxis = (u, inner, rad) => {
    const s = Math.sign(u);
    const a = Math.abs(u);
    if (a <= 1 / 3 + 1e-4) return s * (a * 3) * inner;
    const t = Math.min(1, (a - 1 / 3) / (2 / 3)); // 0 at tangent, 0.5 mid, 1 outer
    return s * (inner + rad * t);
  };

  const v = new THREE.Vector3();
  const c = new THREE.Vector3();
  const dir = new THREE.Vector3();

  for (let i = 0; i < pos.count; i++) {
    const ox = pos.getX(i), oy = pos.getY(i), oz = pos.getZ(i);
    const nx = norm.getX(i), ny = norm.getY(i), nz = norm.getZ(i);

    v.set(mapAxis(ox, iw, r), mapAxis(oy, ih, r), mapAxis(oz, id, r));
    c.set(
      Math.max(-iw, Math.min(iw, v.x)),
      Math.max(-ih, Math.min(ih, v.y)),
      Math.max(-id, Math.min(id, v.z))
    );
    dir.subVectors(v, c);
    const len = dir.length();
    if (len > 1e-5) {
      dir.divideScalar(len);
      v.copy(c).addScaledVector(dir, r);
      norm.setXYZ(i, dir.x, dir.y, dir.z);
    }
    pos.setXYZ(i, v.x, v.y, v.z);

    // Recompute clean world-aligned planar UVs per original cube face so textures
    // never stretch across the micro-bevel border.
    if (Math.abs(ny) > 0.5) {
      uv.setXY(i, (v.x + hw) / w, ny > 0 ? 1 - (v.z + hd) / d : (v.z + hd) / d);
    } else if (Math.abs(nz) > 0.5) {
      uv.setXY(i, nz > 0 ? (v.x + hw) / w : 1 - (v.x + hw) / w, (v.y + hh) / h);
    } else {
      uv.setXY(i, nx > 0 ? 1 - (v.z + hd) / d : (v.z + hd) / d, (v.y + hh) / h);
    }
  }
  pos.needsUpdate = true;
  norm.needsUpdate = true;
  uv.needsUpdate = true;
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}
function bevelBox(w, h, d, material, radius = 0.05) {
  return new THREE.Mesh(createBevelBoxGeo(w, h, d, radius), material);
}

function cyl(rt, rb, h, material, seg = 18) {
  return new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), material);
}
function sphere(r, material, seg = 20) {
  return new THREE.Mesh(new THREE.SphereGeometry(r, seg, seg), material);
}
function cylBetween(a, b, radius, material) {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length();
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, len, 10, 1), material);
  mesh.position.copy(a).add(b).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
  return mesh;
}

const MAX_ANISO = Math.min(8, renderer.capabilities.getMaxAnisotropy());
function makeCanvasTex(canvas, isColor = true, repeat = null, shared = false) {
  const tex = new THREE.CanvasTexture(canvas);
  if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = MAX_ANISO;
  if (repeat) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeat[0], repeat[1]);
  }
  if (shared) tex.userData.shared = true;
  tex.needsUpdate = true;
  return tex;
}

// Convert a grayscale height canvas into a true tangent-space normal map via Sobel
// gradients so copper traces, vias, and brushed metal catch crisp directional light.
function heightCanvasToNormalCanvas(heightCanvas, strength = 2.4) {
  const W = heightCanvas.width, H = heightCanvas.height;
  const src = heightCanvas.getContext('2d').getImageData(0, 0, W, H).data;
  const outC = document.createElement('canvas');
  outC.width = W; outC.height = H;
  const outCtx = outC.getContext('2d');
  const outImg = outCtx.createImageData(W, H);
  const dst = outImg.data;

  const hAt = (x, y) => {
    const cx = x < 0 ? 0 : x >= W ? W - 1 : x;
    const cy = y < 0 ? 0 : y >= H ? H - 1 : y;
    return src[(cy * W + cx) * 4] / 255;
  };

  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const tl = hAt(x - 1, y - 1), t = hAt(x, y - 1), tr = hAt(x + 1, y - 1);
      const l = hAt(x - 1, y),                          rr = hAt(x + 1, y);
      const bl = hAt(x - 1, y + 1), b = hAt(x, y + 1), br = hAt(x + 1, y + 1);
      const dx = ((tr + 2 * rr + br) - (tl + 2 * l + bl)) * strength;
      const dy = ((bl + 2 * b + br) - (tl + 2 * t + tr)) * strength;
      const inv = 1 / Math.sqrt(dx * dx + dy * dy + 1);
      const idx = (y * W + x) * 4;
      dst[idx]     = Math.round((-dx * inv * 0.5 + 0.5) * 255);
      dst[idx + 1] = Math.round((dy * inv * 0.5 + 0.5) * 255);
      dst[idx + 2] = Math.round((inv * 0.5 + 0.5) * 255);
      dst[idx + 3] = 255;
    }
  }
  outCtx.putImageData(outImg, 0, 0);
  return outC;
}

// Reusable global micro-surface textures (shared across levels; never disposed)
function buildBrushedMetalMaps() {
  const S = 256;
  const rC = document.createElement('canvas');
  rC.width = S; rC.height = S;
  const rc = rC.getContext('2d');

  const hC = document.createElement('canvas');
  hC.width = S; hC.height = S;
  const hc = hC.getContext('2d');

  // Deterministic pseudo-random streaks for brushed anodized/machined metal
  let seed = 1337;
  const rand = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };

  rc.fillStyle = '#5c5c5c';
  rc.fillRect(0, 0, S, S);
  hc.fillStyle = '#808080';
  hc.fillRect(0, 0, S, S);

  for (let y = 0; y < S; y++) {
    const v = Math.round(68 + rand() * 54);
    rc.fillStyle = `rgb(${v},${v},${v})`;
    rc.fillRect(0, y, S, 1);
    const hv = Math.round(108 + rand() * 40);
    hc.fillStyle = `rgb(${hv},${hv},${hv})`;
    hc.fillRect(0, y, S, 1);
  }
  // Fine micro-scratches along brush direction
  for (let i = 0; i < 420; i++) {
    const x = rand() * S, y = rand() * S, len = 18 + rand() * 70;
    const v = Math.round(52 + rand() * 90);
    rc.fillStyle = `rgba(${v},${v},${v},0.35)`;
    rc.fillRect(x, y, len, 1);
    hc.fillStyle = `rgba(${v + 40},${v + 40},${v + 40},0.35)`;
    hc.fillRect(x, y, len, 1);
  }
  const nC = heightCanvasToNormalCanvas(hC, 1.3);
  return {
    roughnessMap: makeCanvasTex(rC, false, [2, 2], true),
    normalMap: makeCanvasTex(nC, false, [2, 2], true),
  };
}
const BRUSHED_METAL = buildBrushedMetalMaps();

function buildSiliconMicroMaps() {
  const S = 256;
  const hC = document.createElement('canvas');
  hC.width = S; hC.height = S;
  const hc = hC.getContext('2d');
  hc.fillStyle = '#7c7c7c';
  hc.fillRect(0, 0, S, S);
  // Microscopic lithography grating lines
  hc.fillStyle = '#909090';
  for (let i = 0; i < S; i += 8) {
    hc.fillRect(i, 0, 2, S);
    hc.fillRect(0, i, S, 2);
  }
  const nC = heightCanvasToNormalCanvas(hC, 0.9);
  return {
    normalMap: makeCanvasTex(nC, false, [6, 6], true),
  };
}
const SILICON_MICRO = buildSiliconMicroMaps();

// ---------------------------------------------------------------------------
// Procedural surface textures (100% offline, no external assets)
// ---------------------------------------------------------------------------
function makeCpuIhsTextures() {
  const S = 512;
  const colC = document.createElement('canvas');
  colC.width = S; colC.height = S;
  const ctx = colC.getContext('2d');

  const roughC = document.createElement('canvas');
  roughC.width = S; roughC.height = S;
  const rctx = roughC.getContext('2d');

  const bumpC = document.createElement('canvas');
  bumpC.width = S; bumpC.height = S;
  const bctx = bumpC.getContext('2d');

  // Brushed nickel-plated copper base with horizontal directional grain
  ctx.fillStyle = '#aeb8c4';
  ctx.fillRect(0, 0, S, S);
  rctx.fillStyle = '#4c4c4c'; // smooth brushed nickel (~0.30 roughness)
  rctx.fillRect(0, 0, S, S);
  bctx.fillStyle = '#888888';
  bctx.fillRect(0, 0, S, S);

  let seed = 4242;
  const rand = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  for (let y = 0; y < S; y++) {
    const v = Math.round(162 + rand() * 26);
    ctx.fillStyle = `rgb(${v},${v + 4},${v + 10})`;
    ctx.fillRect(0, y, S, 1);
    const rv = Math.round(62 + rand() * 34);
    rctx.fillStyle = `rgb(${rv},${rv},${rv})`;
    rctx.fillRect(0, y, S, 1);
    const bv = Math.round(126 + rand() * 18);
    bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bctx.fillRect(0, y, S, 1);
  }

  // Helper to laser-etch marks simultaneously into albedo (dark annealed),
  // roughness (matte ablated ~0.86), and height (recessed groove for Sobel normal)
  const etch = (fn) => {
    ctx.save(); ctx.fillStyle = '#242c38'; ctx.strokeStyle = '#323c4c'; fn(ctx); ctx.restore();
    rctx.save(); rctx.fillStyle = '#dcdcdc'; rctx.strokeStyle = '#d0d0d0'; fn(rctx); rctx.restore();
    bctx.save(); bctx.fillStyle = '#383838'; bctx.strokeStyle = '#484848'; fn(bctx); bctx.restore();
  };

  // Chamfered perimeter laser rule + Pin-1 corner triangle
  etch((g2d) => {
    g2d.lineWidth = 6;
    g2d.strokeRect(24, 24, S - 48, S - 48);
    g2d.beginPath();
    g2d.moveTo(44, 44);
    g2d.lineTo(100, 44);
    g2d.lineTo(44, 100);
    g2d.closePath();
    g2d.fill();
  });

  // High-contrast laser-etched CPU typography
  etch((g2d) => {
    g2d.font = 'bold 38px monospace';
    g2d.fillText('SILICON ATLAS', 76, 178);
    g2d.font = 'bold 52px monospace';
    g2d.fillText('SA-9900X', 76, 244);
    g2d.font = 'bold 24px monospace';
    g2d.fillText('3.80GHz  16C / 32T', 76, 296);
    g2d.font = 'bold 20px monospace';
    g2d.fillText('DIFFUSED IN SILICON  2648A', 76, 342);
  });

  // Authentic 2D DataMatrix laser code bottom-right
  const dmX = 364, dmY = 364, cell = 7.5;
  const dmBits = [];
  for (let r = 0; r < 11; r++) {
    for (let k = 0; k < 11; k++) {
      if (r === 10 || k === 0 || (r === 0 && k % 2 === 0) || (k === 10 && r % 2 === 1) || rand() > 0.48) {
        dmBits.push([dmX + k * cell, dmY + r * cell]);
      }
    }
  }
  etch((g2d) => {
    for (const [dx, dy] of dmBits) g2d.fillRect(dx, dy, cell - 1, cell - 1);
  });

  const normC = heightCanvasToNormalCanvas(bumpC, 3.0);
  return {
    map: makeCanvasTex(colC, true),
    roughnessMap: makeCanvasTex(roughC, false),
    normalMap: makeCanvasTex(normC, false),
  };
}

function makeCoinBatteryTexture() {
  const S = 256;
  const c = document.createElement('canvas');
  c.width = S; c.height = S;
  const ctx = c.getContext('2d');
  // Radial brushed stainless CR2032 lithium cell
  const grad = ctx.createRadialGradient(S / 2, S / 2, 10, S / 2, S / 2, S / 2);
  grad.addColorStop(0, '#eef3f8');
  grad.addColorStop(0.7, '#cdd6e0');
  grad.addColorStop(1, '#9aa5b2');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, S, S);
  // Subtle concentric lathe rings
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 1;
  for (let r = 18; r < 120; r += 8) {
    ctx.beginPath(); ctx.arc(S / 2, S / 2, r, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(60,70,84,0.45)';
  ctx.lineWidth = 4;
  ctx.beginPath(); ctx.arc(S / 2, S / 2, 114, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = 'rgba(42,50,62,0.82)';
  ctx.textAlign = 'center';
  ctx.font = 'bold 34px monospace';
  ctx.fillText('+', S / 2, 74);
  ctx.font = 'bold 30px monospace';
  ctx.fillText('CR2032', S / 2, 134);
  ctx.font = 'bold 20px monospace';
  ctx.fillText('3V LITHIUM', S / 2, 170);
  ctx.font = '15px monospace';
  ctx.fillText('JAPAN STD', S / 2, 200);
  return makeCanvasTex(c, true);
}

function makeChokeTopTexture() {
  const S = 128;
  const c = document.createElement('canvas');
  c.width = S; c.height = S;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#2b303c';
  ctx.fillRect(0, 0, S, S);
  ctx.strokeStyle = 'rgba(130,144,164,0.25)';
  ctx.lineWidth = 4;
  ctx.strokeRect(8, 8, S - 16, S - 16);
  ctx.fillStyle = 'rgba(196,208,224,0.75)';
  ctx.textAlign = 'center';
  ctx.font = 'bold 36px monospace';
  ctx.fillText('R22', S / 2, 68);
  ctx.font = '16px monospace';
  ctx.fillStyle = 'rgba(160,174,192,0.55)';
  ctx.fillText('2648', S / 2, 98);
  return makeCanvasTex(c, true);
}

function makePostDisplayTexture() {
  const W = 256, H = 160;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#090a0e';
  ctx.fillRect(0, 0, W, H);
  // Subtle unlit 7-segment ghost bars
  const drawSeg = (x, y, w, h, lit) => {
    ctx.fillStyle = lit ? '#ff4a28' : 'rgba(65, 22, 16, 0.35)';
    ctx.fillRect(x, y, w, h);
  };
  const drawDigit = (ox, mask) => {
    // a,b,c,d,e,f,g
    drawSeg(ox + 16, 18, 56, 12, mask & 1);
    drawSeg(ox + 74, 28, 12, 46, mask & 2);
    drawSeg(ox + 74, 86, 12, 46, mask & 4);
    drawSeg(ox + 16, 130, 56, 12, mask & 8);
    drawSeg(ox + 4, 86, 12, 46, mask & 16);
    drawSeg(ox + 4, 28, 12, 46, mask & 32);
    drawSeg(ox + 16, 74, 56, 12, mask & 64);
  };
  // "A0" — standard BIOS handoff / healthy boot code
  drawDigit(22, 1 | 2 | 4 | 16 | 32 | 64); // A
  drawDigit(136, 1 | 2 | 4 | 8 | 16 | 32); // 0
  // Decimal dot
  ctx.fillStyle = '#ff4a28';
  ctx.beginPath(); ctx.arc(236, 136, 6, 0, Math.PI * 2); ctx.fill();
  return makeCanvasTex(c, true);
}

function makeBoardPlateTexture(title, sub, accentHex = '#53e8d8') {
  const W = 512, H = 256;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#1b202a';
  ctx.fillRect(0, 0, W, H);
  // Fine brushed dark anodized grain
  let seed = 9001;
  const rand = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  for (let y = 0; y < H; y++) {
    const v = Math.round(24 + rand() * 14);
    ctx.fillStyle = `rgb(${v},${v + 4},${v + 10})`;
    ctx.fillRect(0, y, W, 1);
  }
  // CNC diagonal speed lines
  ctx.strokeStyle = 'rgba(120, 145, 175, 0.16)';
  ctx.lineWidth = 3;
  for (let i = -H; i < W + H; i += 24) {
    ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i - 90, H); ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(180, 200, 224, 0.25)';
  ctx.lineWidth = 4;
  ctx.strokeRect(12, 12, W - 24, H - 24);
  // Subtle accent bar
  ctx.fillStyle = accentHex;
  ctx.fillRect(28, H - 44, 140, 6);
  // Crisp etched lettering
  ctx.fillStyle = 'rgba(218, 230, 244, 0.88)';
  ctx.font = 'bold 38px monospace';
  ctx.fillText(title, 28, 118);
  ctx.fillStyle = 'rgba(155, 175, 198, 0.72)';
  ctx.font = 'bold 20px monospace';
  ctx.fillText(sub, 28, 162);
  return makeCanvasTex(c, true);
}

function makeIoShroudTexture() {
  const W = 256, H = 1024;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#1b202a';
  ctx.fillRect(0, 0, W, H);
  let seed = 7777;
  const rand = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  for (let x = 0; x < W; x++) {
    const v = Math.round(24 + rand() * 14);
    ctx.fillStyle = `rgb(${v},${v + 4},${v + 10})`;
    ctx.fillRect(x, 0, 1, H);
  }
  ctx.strokeStyle = 'rgba(120, 145, 175, 0.16)';
  ctx.lineWidth = 3;
  for (let i = -W; i < H + W; i += 28) {
    ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(W, i - 80); ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(180, 200, 224, 0.24)';
  ctx.lineWidth = 4;
  ctx.strokeRect(14, 14, W - 28, H - 28);
  // Rotate -90 deg so lettering runs lengthwise along the I/O shroud cleanly
  ctx.save();
  ctx.translate(W / 2, H / 2);
  ctx.rotate(-Math.PI / 2);
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(218, 230, 244, 0.88)';
  ctx.font = 'bold 46px monospace';
  ctx.fillText('SILICON ATLAS', 0, -14);
  ctx.fillStyle = 'rgba(155, 175, 198, 0.72)';
  ctx.font = 'bold 24px monospace';
  ctx.fillText('WI-FI 7  •  2.5G LAN  •  USB4', 0, 34);
  ctx.fillStyle = '#4cc9f0';
  ctx.fillRect(-160, 56, 320, 6);
  ctx.restore();
  return makeCanvasTex(c, true);
}

function makePcbTextures() {
  const W = 2048, H = 1365;
  const worldW = 30, worldD = 20;
  const toX = (x) => ((x + worldW / 2) / worldW) * W;
  const toY = (z) => ((z + worldD / 2) / worldD) * H;
  const scaleX = W / worldW;
  const scaleY = H / worldD;

  const colC = document.createElement('canvas');
  colC.width = W; colC.height = H;
  const c = colC.getContext('2d');

  const roughC = document.createElement('canvas');
  roughC.width = W; roughC.height = H;
  const r = roughC.getContext('2d');

  const bumpC = document.createElement('canvas');
  bumpC.width = W; bumpC.height = H;
  const b = bumpC.getContext('2d');

  // Deep workstation dark-emerald solder mask
  c.fillStyle = '#062816';
  c.fillRect(0, 0, W, H);
  r.fillStyle = '#b4b4b4';
  r.fillRect(0, 0, W, H);
  b.fillStyle = '#6c6c6c';
  b.fillRect(0, 0, W, H);

  // Subtle woven FR-4 fiberglass micro-grid under mask
  c.strokeStyle = 'rgba(255,255,255,0.018)';
  c.lineWidth = 1;
  for (let px = 0; px < W; px += 12) {
    c.beginPath(); c.moveTo(px, 0); c.lineTo(px, H); c.stroke();
  }
  for (let py = 0; py < H; py += 12) {
    c.beginPath(); c.moveTo(0, py); c.lineTo(W, py); c.stroke();
  }

  // Copper ground/power pour zones with crisp isolation clearances
  function pourRect(x0, z0, x1, z1) {
    const px = toX(x0), py = toY(z0), pw = (x1 - x0) * scaleX, ph = (z1 - z0) * scaleY;
    c.fillStyle = '#0a3a20';
    c.fillRect(px, py, pw, ph);
    c.strokeStyle = '#041c0f';
    c.lineWidth = 3.5;
    c.strokeRect(px, py, pw, ph);

    r.fillStyle = '#767676';
    r.fillRect(px, py, pw, ph);
    b.fillStyle = '#929292';
    b.fillRect(px, py, pw, ph);
  }
  pourRect(-11.2, -9.2, 4.6, -5.0);   // North VRM power plane
  pourRect(-11.2, -4.6, -5.0, 3.6);   // West VRM power plane
  pourRect(4.8, -8.8, 12.2, 4.6);     // DDR5 memory ground plane
  pourRect(4.8, 5.0, 12.8, 9.2);      // Chipset / SATA ground plane
  pourRect(-8.8, 3.0, 4.4, 9.2);      // PCIe / M.2 ground plane

  // Audio subsystem PCB isolation trench (classic gold/copper ground separation line)
  c.strokeStyle = '#136639';
  c.lineWidth = 7;
  c.beginPath();
  c.moveTo(toX(-14.6), toY(4.3));
  c.lineTo(toX(-9.6), toY(4.3));
  c.lineTo(toX(-9.1), toY(4.8));
  c.lineTo(toX(-9.1), toY(9.6));
  c.stroke();
  c.strokeStyle = 'rgba(220, 174, 74, 0.62)';
  c.lineWidth = 2.2;
  c.stroke();

  // Routed copper trace helper (with 45-degree mitered bends)
  function drawTrace(pts, widthPx = 3.6, color = '#177542', bumpVal = '#cccccc') {
    for (const [ctx, stroke, lw] of [
      [c, color, widthPx],
      [r, '#5a5a5a', widthPx],
      [b, bumpVal, widthPx],
    ]) {
      ctx.save();
      ctx.strokeStyle = stroke;
      ctx.lineWidth = lw;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      pts.forEach(([wx, wz], idx) => {
        if (idx === 0) ctx.moveTo(toX(wx), toY(wz));
        else ctx.lineTo(toX(wx), toY(wz));
      });
      ctx.stroke();
      ctx.restore();
    }
  }

  // Dense DDR5 memory channel buses (20 differential lanes with serpentine meanders)
  for (let i = 0; i < 20; i++) {
    const z0 = -4.3 + i * 0.34;
    const z1 = -6.8 + i * 0.56;
    const m1 = 3.35 + (i % 4) * 0.18;
    const m2 = 4.95 + (i % 4) * 0.18;
    const pts = [[2.8, z0], [m1, z0]];
    if (i >= 4 && i <= 15) {
      pts.push([m1 + 0.22, z0 - 0.12], [m1 + 0.44, z0 + 0.12], [m1 + 0.66, z0]);
    }
    pts.push([m2, z1], [6.0, z1]);
    drawTrace(pts, 2.6, '#1a7f49');
  }

  // PCIe Gen5 x16 high-speed differential pairs (CPU -> M.2 & Primary PCIe x16)
  for (let i = 0; i < 16; i++) {
    const x0 = -4.1 + i * 0.42;
    drawTrace([[x0, 2.4], [x0, 3.1], [x0 - 0.35, 3.65], [x0 - 0.35, 5.4]], 2.6, '#197a46');
  }

  // Secondary PCIe & M.2 differential fan-out traces
  for (let i = 0; i < 10; i++) {
    const x0 = -6.8 + i * 0.72;
    drawTrace([[x0, 6.0], [x0, 6.5], [x0 + 0.35, 7.0], [x0 + 0.35, 8.1]], 2.4, '#156a3c');
  }

  // DMI high-speed link (CPU socket -> PCH Chipset bottom-right)
  for (let i = 0; i < 8; i++) {
    const z0 = 0.4 + i * 0.26;
    const bx = 3.5 + i * 0.18;
    drawTrace([[2.8, z0], [bx, z0], [bx + 1.5, 5.1 + i * 0.22], [5.8, 5.1 + i * 0.22]], 2.8, '#1c854d');
  }

  // Chipset -> SATA & Rear expansion routing
  for (let i = 0; i < 8; i++) {
    const z = 5.3 + i * 0.36;
    drawTrace([[9.8, z], [12.9, z]], 2.8, '#177240');
  }
  for (let i = 0; i < 6; i++) {
    const z = 7.3 + i * 0.24;
    drawTrace([[5.2, z], [2.4, z], [1.8, z + 0.32]], 2.5, '#166e3e');
  }

  // North & West VRM heavy copper power buses feeding CPU socket
  for (let i = 0; i < 8; i++) {
    const vx = -5.2 + i * 1.12;
    drawTrace([[vx, -6.2], [vx, -4.6]], 6.4, '#1f8a51', '#e2e2e2');
  }
  for (let i = 0; i < 5; i++) {
    const vz = -4.0 + i * 1.08;
    drawTrace([[-7.6, vz], [-4.5, vz]], 6.4, '#1f8a51', '#e2e2e2');
  }

  // 24-pin ATX & USB 3.0 routing buses
  for (let i = 0; i < 10; i++) {
    const z = -4.2 + i * 0.44;
    drawTrace([[13.2, z], [11.7, z], [11.1, z + 0.35]], 3.6, '#187543');
  }

  // Rear I/O high-speed USB/Ethernet/Display traces
  for (let i = 0; i < 10; i++) {
    const z = -5.4 + i * 0.78;
    drawTrace([[-12.8, z], [-11.4, z], [-10.6, z + 0.42]], 2.8, '#166d3e');
  }

  // Gold-plated via & test-point pad helper
  function drawVia(wx, wz, radPx = 4.6) {
    const px = toX(wx), py = toY(wz);
    c.fillStyle = '#d1ac4b';
    c.beginPath(); c.arc(px, py, radPx, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#05150c';
    c.beginPath(); c.arc(px, py, radPx * 0.46, 0, Math.PI * 2); c.fill();
    r.fillStyle = '#303030';
    r.beginPath(); r.arc(px, py, radPx, 0, Math.PI * 2); r.fill();
    b.fillStyle = '#e4e4e4';
    b.beginPath(); b.arc(px, py, radPx, 0, Math.PI * 2); b.fill();
  }
  function drawTestPad(wx, wz, radPx = 4.2) {
    const px = toX(wx), py = toY(wz);
    c.fillStyle = '#d8b75a';
    c.beginPath(); c.arc(px, py, radPx, 0, Math.PI * 2); c.fill();
    r.fillStyle = '#282828';
    r.beginPath(); r.arc(px, py, radPx, 0, Math.PI * 2); r.fill();
    b.fillStyle = '#dcdcdc';
    b.beginPath(); b.arc(px, py, radPx, 0, Math.PI * 2); b.fill();
  }

  // Dense via stitching along PCB perimeter, buses, and socket
  for (let x = -13.4; x <= 13.4; x += 1.05) {
    drawVia(x, -9.4, 4.0);
    drawVia(x, 9.48, 4.0);
  }
  for (let z = -8.0; z <= 8.2; z += 1.05) {
    drawVia(4.65, z, 3.8);
    drawVia(12.25, z, 3.8);
  }
  for (let i = -3.4; i <= 3.4; i += 0.56) {
    drawVia(-0.8 + i, -4.95, 3.6);
    drawVia(-0.8 + i, 2.55, 3.6);
    drawVia(-4.55, -1.2 + i, 3.6);
    drawVia(2.95, -1.2 + i, 3.6);
  }
  // Tiny gold diagnostic test-point clusters
  for (let i = 0; i < 6; i++) drawTestPad(10.8 + (i % 3) * 0.38, -8.3 + Math.floor(i / 3) * 0.36, 4.0);
  for (let i = 0; i < 6; i++) drawTestPad(-9.4 + (i % 3) * 0.38, 3.4 + Math.floor(i / 3) * 0.36, 4.0);

  // Crisp off-white silkscreen layer (kept matte & below bloom threshold)
  c.strokeStyle = 'rgba(206, 222, 214, 0.74)';
  c.fillStyle = 'rgba(206, 222, 214, 0.82)';
  c.lineWidth = 2.2;
  r.fillStyle = '#dfdfdf';

  function silkRect(x, z, w, d) {
    c.strokeRect(toX(x - w / 2), toY(z - d / 2), w * scaleX, d * scaleY);
  }
  c.strokeRect(18, 18, W - 36, H - 36);
  silkRect(-0.8, -1.2, 7.6, 7.6);       // CPU socket
  silkRect(7.6, 6.8, 5.0, 4.4);         // Chipset
  silkRect(-1.0, 3.65, 6.9, 1.9);       // M.2_1 slot
  silkRect(-2.8, 5.6, 9.5, 0.85);       // PCIEX16_1
  silkRect(-2.8, 8.3, 9.5, 0.85);       // PCIEX16_2
  for (let i = 0; i < 4; i++) silkRect(6.2 + i * 1.3, -1.6, 0.72, 12.2);

  // Pin-1 socket triangle
  c.beginPath();
  c.moveTo(toX(-4.7), toY(-5.1));
  c.lineTo(toX(-4.1), toY(-5.1));
  c.lineTo(toX(-4.7), toY(-4.5));
  c.closePath();
  c.fill();

  // Authentic ATX silkscreen markings (cleanly positioned with zero overlap)
  c.font = 'bold 21px monospace';
  c.fillText('SILICON ATLAS  PRO-ATX Z890', toX(-4.0), toY(6.74));
  c.font = 'bold 15px monospace';
  c.fillText('REV 2.4   PCIe 5.0 READY', toX(-4.0), toY(7.12));
  c.font = 'bold 16px monospace';
  c.fillText('LGA1851', toX(-4.4), toY(2.82));
  c.fillText('M2_1  PCIe 5.0 x4', toX(-4.3), toY(4.78));
  c.fillText('PCIEX16_1', toX(-7.4), toY(6.32));
  c.fillText('PCIEX16_2', toX(-7.4), toY(9.12));
  c.fillText('DIMM_A1 A2 B1 B2', toX(5.7), toY(-8.0));
  c.fillText('ATX_24P', toX(12.6), toY(-4.8));
  c.fillText('CPU_8P', toX(-11.8), toY(-7.4));
  c.fillText('DEBUG', toX(11.65), toY(-6.65));
  c.fillText('SATA6G_1-4', toX(12.2), toY(8.85));
  c.fillText('BAT1', toX(2.8), toY(8.05));
  c.fillText('F_PANEL', toX(-1.2), toY(9.0));
  c.fillText('HD_AUDIO', toX(-13.8), toY(9.15));
  c.fillText('PCH_Z890', toX(6.1), toY(9.28));
  c.font = 'bold 13px monospace';
  c.fillText('CPU_FAN', toX(4.4), toY(-8.7));
  c.fillText('SYS_FAN1', toX(10.8), toY(-8.7));
  c.fillText('U12 SIO', toX(-11.1), toY(3.32));
  c.fillText('BIOS', toX(-8.8), toY(2.75));
  c.fillText('Q_LED', toX(12.55), toY(0.95));

  // 9 Standard ATX brass mounting hole rings with radial thermal grounding pads
  for (const [mx, mz] of [
    [-14.1, -9.2], [0.2, -9.2], [14.1, -9.2],
    [-14.1, 0.2],  [3.6, 0.2],  [14.1, 0.2],
    [-14.1, 9.2],  [0.2, 9.2],  [14.1, 9.2],
  ]) {
    const px = toX(mx), py = toY(mz);
    c.fillStyle = '#d4ae4c';
    c.beginPath(); c.arc(px, py, 19, 0, Math.PI * 2); c.fill();
    // 8 tiny ground solder bumps around each ATX mounting hole
    c.fillStyle = '#e2c56e';
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      c.beginPath(); c.arc(px + Math.cos(a) * 14, py + Math.sin(a) * 14, 2.6, 0, Math.PI * 2); c.fill();
    }
    c.fillStyle = '#051009';
    c.beginPath(); c.arc(px, py, 9.5, 0, Math.PI * 2); c.fill();
    r.fillStyle = '#2a2a2a';
    r.beginPath(); r.arc(px, py, 19, 0, Math.PI * 2); r.fill();
    b.fillStyle = '#eeeeee';
    b.beginPath(); b.arc(px, py, 19, 0, Math.PI * 2); b.fill();
  }

  // Baked Component Contact Ambient Occlusion
  function contactShadowRect(x, z, w, d, blurPx = 24, alpha = 0.68) {
    c.save();
    c.shadowColor = `rgba(0, 0, 0, ${alpha})`;
    c.shadowBlur = blurPx;
    c.fillStyle = `rgba(0, 0, 0, ${alpha * 0.76})`;
    c.fillRect(toX(x - w / 2), toY(z - d / 2), w * scaleX, d * scaleY);
    c.restore();
  }
  function contactShadowDisc(x, z, radW, alpha = 0.62) {
    const px = toX(x), py = toY(z), pr = radW * scaleX;
    const grad = c.createRadialGradient(px, py, pr * 0.3, px, py, pr * 1.55);
    grad.addColorStop(0, `rgba(0,0,0,${alpha})`);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = grad;
    c.beginPath(); c.arc(px, py, pr * 1.55, 0, Math.PI * 2); c.fill();
  }
  contactShadowRect(-0.8, -1.2, 7.2, 7.2, 28, 0.70);   // CPU socket
  contactShadowRect(-1.1, -8.2, 10.4, 1.7, 26, 0.68);  // North VRM heatsink
  contactShadowRect(-9.6, -2.5, 1.8, 6.4, 26, 0.68);   // West VRM heatsink
  contactShadowRect(7.6, 6.8, 4.7, 4.1, 26, 0.66);     // Chipset heatsink
  contactShadowRect(-13.7, -2.2, 2.2, 11.4, 28, 0.66); // Rear I/O stack
  contactShadowRect(-1.0, 3.65, 6.5, 1.7, 16, 0.56);   // M.2 SSD
  contactShadowRect(-2.8, 5.6, 9.3, 0.65, 16, 0.62);   // PCIe x16 #1
  contactShadowRect(-5.9, 7.0, 2.9, 0.62, 12, 0.56);   // PCIe x1
  contactShadowRect(-2.8, 8.3, 9.3, 0.65, 16, 0.62);   // PCIe x16 #2
  contactShadowRect(13.7, -2.2, 1.15, 4.65, 18, 0.62); // 24-pin ATX
  contactShadowRect(-10.8, -8.5, 1.75, 1.1, 14, 0.58); // 8-pin EPS
  contactShadowRect(13.7, 2.2, 0.9, 1.9, 14, 0.58);    // USB 3.0
  contactShadowRect(12.2, -7.8, 1.45, 0.95, 14, 0.58); // POST debug LED
  contactShadowRect(-10.4, 2.2, 1.55, 1.55, 14, 0.55); // Super I/O
  contactShadowRect(-11.8, 6.2, 1.35, 1.35, 14, 0.55); // Audio shield
  contactShadowDisc(3.3, 6.8, 1.0, 0.65);              // CR2032 battery holder
  for (let i = 0; i < 4; i++) {
    contactShadowRect(6.2 + i * 1.3, -1.6, 0.56, 11.9, 16, 0.60);
    contactShadowRect(13.6, 5.2 + i * 0.92, 1.3, 0.8, 12, 0.56);
  }
  for (let i = 0; i < 8; i++) {
    contactShadowRect(-5.2 + i * 1.12, -6.35, 0.72, 0.72, 10, 0.54);
    contactShadowDisc(-5.2 + i * 1.12, -5.50, 0.28, 0.52);
  }
  for (let i = 0; i < 5; i++) {
    contactShadowRect(-7.65, -4.0 + i * 1.08, 0.72, 0.72, 10, 0.54);
    contactShadowDisc(-6.80, -4.0 + i * 1.08, 0.28, 0.52);
    contactShadowDisc(-10.2, 5.2 + i * 0.84, 0.36, 0.58);
  }

  const normC = heightCanvasToNormalCanvas(bumpC, 3.6);
  return {
    map: makeCanvasTex(colC, true),
    roughnessMap: makeCanvasTex(roughC, false),
    normalMap: makeCanvasTex(normC, false),
  };
}

function makeSubstrateTextures() {
  const S = 1024;
  const worldS = 11;
  const toP = (v) => ((v + worldS / 2) / worldS) * S;

  const colC = document.createElement('canvas');
  colC.width = S; colC.height = S;
  const c = colC.getContext('2d');

  const roughC = document.createElement('canvas');
  roughC.width = S; roughC.height = S;
  const r = roughC.getContext('2d');

  const bumpC = document.createElement('canvas');
  bumpC.width = S; bumpC.height = S;
  const b = bumpC.getContext('2d');

  // Deep organic package green
  c.fillStyle = '#103923';
  c.fillRect(0, 0, S, S);
  r.fillStyle = '#a0a0a0';
  r.fillRect(0, 0, S, S);
  b.fillStyle = '#747474';
  b.fillRect(0, 0, S, S);

  // Subtle concentric copper ground planes
  c.strokeStyle = '#185234';
  c.lineWidth = 2;
  c.strokeRect(24, 24, S - 48, S - 48);
  c.strokeRect(54, 54, S - 108, S - 108);

  // Radial escape routing traces fanning from the central die out to the BGA pad matrix
  c.strokeStyle = '#24754a';
  c.lineWidth = 2.6;
  r.strokeStyle = '#565656';
  r.lineWidth = 2.6;
  b.strokeStyle = '#c4c4c4';
  b.lineWidth = 2.6;
  const dieHalf = 2.45;
  const outerHalf = 4.85;
  for (let i = -9; i <= 9; i++) {
    const inner = i * 0.24;
    const outer = i * 0.49;
    const mid = (dieHalf + outerHalf) * 0.46;
    const segs = [
      [[inner, -dieHalf], [inner, -mid], [outer, -outerHalf]],
      [[inner, dieHalf], [inner, mid], [outer, outerHalf]],
      [[-dieHalf, inner], [-mid, inner], [-outerHalf, outer]],
      [[dieHalf, inner], [mid, inner], [outerHalf, outer]],
    ];
    for (const pts of segs) {
      for (const ctx of [c, r, b]) {
        ctx.beginPath();
        ctx.moveTo(toP(pts[0][0]), toP(pts[0][1]));
        ctx.lineTo(toP(pts[1][0]), toP(pts[1][1]));
        ctx.lineTo(toP(pts[2][0]), toP(pts[2][1]));
        ctx.stroke();
      }
    }
  }

  // Micro-via grid around outer substrate frame
  for (let i = -5; i <= 5; i++) {
    for (let j = -5; j <= 5; j++) {
      if (Math.abs(i) <= 3 && Math.abs(j) <= 3) continue;
      const px = toP(i * 0.92), py = toP(j * 0.92);
      c.fillStyle = '#cfa844';
      c.beginPath(); c.arc(px, py, 3.4, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#081b10';
      c.beginPath(); c.arc(px, py, 1.4, 0, Math.PI * 2); c.fill();
      r.fillStyle = '#2e2e2e';
      r.beginPath(); r.arc(px, py, 3.4, 0, Math.PI * 2); r.fill();
      b.fillStyle = '#dcdcdc';
      b.beginPath(); b.arc(px, py, 3.4, 0, Math.PI * 2); b.fill();
    }
  }

  // Gold fiducials & Pin-1 triangle silkscreen
  c.fillStyle = '#d4b24c';
  c.beginPath();
  c.moveTo(toP(-5.05), toP(-5.05));
  c.lineTo(toP(-4.15), toP(-5.05));
  c.lineTo(toP(-5.05), toP(-4.15));
  c.closePath();
  c.fill();

  c.strokeStyle = 'rgba(205, 218, 210, 0.65)';
  c.lineWidth = 2;
  const df0 = toP(-2.55), dfW = toP(2.55) - df0;
  c.strokeRect(df0, df0, dfW, dfW);

  c.fillStyle = 'rgba(205, 218, 210, 0.72)';
  c.font = 'bold 16px monospace';
  c.fillText('FCBGA-180  SILICON ATLAS', toP(-4.7), toYSimple(4.95, worldS, S));

  // Baked Contact AO under die underfill & SMD capacitor rings
  c.save();
  c.shadowColor = 'rgba(0, 0, 0, 0.68)';
  c.shadowBlur = 24;
  c.fillStyle = 'rgba(0, 0, 0, 0.55)';
  const uf0 = toP(-2.52), ufW = toP(2.52) - uf0;
  c.fillRect(uf0, uf0, ufW, ufW);
  c.restore();

  const normC = heightCanvasToNormalCanvas(bumpC, 2.2);
  return {
    map: makeCanvasTex(colC, true),
    roughnessMap: makeCanvasTex(roughC, false),
    normalMap: makeCanvasTex(normC, false),
  };
}
function toYSimple(v, worldS, S) {
  return ((v + worldS / 2) / worldS) * S;
}

function makeDieSurfaceTexture() {
  const W = 1024, H = 768;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const ctx = c.getContext('2d');

  // Deep etched silicon metal-layer background
  ctx.fillStyle = '#1b2538';
  ctx.fillRect(0, 0, W, H);

  // Fine orthogonal M-layer power & clock routing grid
  ctx.strokeStyle = 'rgba(110, 150, 210, 0.14)';
  ctx.lineWidth = 1;
  for (let x = 0; x < W; x += 16) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke();
  }
  for (let y = 0; y < H; y += 16) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
  }
  // Heavier bus spines
  ctx.strokeStyle = 'rgba(130, 180, 235, 0.24)';
  ctx.lineWidth = 2;
  for (let x = 64; x < W; x += 64) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke();
  }
  for (let y = 64; y < H; y += 64) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
  }
  return makeCanvasTex(c, true);
}

function makeSramTexture(baseHex, stripeHex) {
  const S = 256;
  const c = document.createElement('canvas');
  c.width = S; c.height = S;
  const ctx = c.getContext('2d');
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, S, S);
  // Dense bitline/wordline SRAM subarray stripes
  ctx.fillStyle = stripeHex;
  for (let x = 6; x < S; x += 10) {
    ctx.fillRect(x, 8, 4, S - 16);
  }
  // Central sense-amp & row-decoder cross
  ctx.fillStyle = 'rgba(12, 22, 32, 0.55)';
  ctx.fillRect(S / 2 - 5, 0, 10, S);
  ctx.fillRect(0, S / 2 - 4, S, 8);
  return makeCanvasTex(c, true);
}

// ---------------------------------------------------------------------------
// Level builders - each returns { group, labels, clickables, update }
// ---------------------------------------------------------------------------

function buildBoard() {
  const g = new THREE.Group();
  const labels = [];
  const clickables = [];

  // Shared materials for realistic ATX hardware (varied metalness/roughness &
  // true Three.js r160 MeshPhysicalMaterial anisotropy on brushed metals)
  const darkAnodized = phys(0x202632, {
    metalness: 0.82, roughness: 0.38,
    anisotropy: 0.78, anisotropyRotation: 0,
    roughnessMap: BRUSHED_METAL.roughnessMap, normalMap: BRUSHED_METAL.normalMap,
    normalScale: new THREE.Vector2(0.28, 0.28),
  });
  const finAnodized = phys(0x323b4a, {
    metalness: 0.86, roughness: 0.34,
    anisotropy: 0.80, anisotropyRotation: Math.PI / 2,
    roughnessMap: BRUSHED_METAL.roughnessMap, normalMap: BRUSHED_METAL.normalMap,
    normalScale: new THREE.Vector2(0.28, 0.28),
  });
  const brushedSteel = phys(0xa8b3c0, {
    metalness: 0.94, roughness: 0.32,
    anisotropy: 0.84, anisotropyRotation: 0,
    roughnessMap: BRUSHED_METAL.roughnessMap, normalMap: BRUSHED_METAL.normalMap,
    normalScale: new THREE.Vector2(0.26, 0.26),
  });
  const mattePlastic = phys(0x13161d, { roughness: 0.56, metalness: 0.05, clearcoat: 0.12 });
  const slatePlastic = phys(0x262d3a, { roughness: 0.50, metalness: 0.08, clearcoat: 0.14 });
  const goldMat = phys(0xdfb84c, { metalness: 0.96, roughness: 0.18, clearcoat: 0.28 });
  const copperMat = phys(0xc47538, {
    metalness: 0.94, roughness: 0.24,
    anisotropy: 0.76, anisotropyRotation: Math.PI / 2,
    clearcoat: 0.25,
  });
  const icPkgMat = phys(0x15181f, { roughness: 0.62, metalness: 0.06, clearcoat: 0.08 });

  // 1. ATX PCB with clearcoat solder mask, Sobel normal-mapped copper traces & contact AO
  const pcbTex = makePcbTextures();
  const pcbSideMat = std(0x163824, { roughness: 0.76, metalness: 0.04 });
  const pcbBottomMat = std(0x072615, { roughness: 0.74, metalness: 0.05 });
  const pcbTopMat = phys(0xffffff, {
    map: pcbTex.map,
    roughnessMap: pcbTex.roughnessMap,
    normalMap: pcbTex.normalMap,
    normalScale: new THREE.Vector2(0.95, 0.95),
    roughness: 0.76,
    metalness: 0.14,
    clearcoat: 0.56,
    clearcoatRoughness: 0.14,
  });
  const pcb = bevelBox(
    30, 0.6, 20,
    [pcbSideMat, pcbSideMat, pcbTopMat, pcbBottomMat, pcbSideMat, pcbSideMat],
    0.06
  );
  pcb.position.y = -0.3; // top surface at y = 0
  g.add(pcb);

  // Subtle raised copper bus traces & animated signal paths along real ATX buses
  const traceMat = phys(0x1c7d4a, { roughness: 0.34, metalness: 0.56, clearcoat: 0.6 });
  const pulsePaths = [
    // CPU -> DDR5 RAM channel
    [new THREE.Vector3(2.8, 0.12, -2.5), new THREE.Vector3(4.2, 0.12, -2.5), new THREE.Vector3(5.0, 0.12, -3.5), new THREE.Vector3(6.0, 0.12, -3.5)],
    // DDR5 RAM -> CPU return
    [new THREE.Vector3(6.0, 0.12, 0.6), new THREE.Vector3(4.9, 0.12, 0.6), new THREE.Vector3(4.0, 0.12, -0.2), new THREE.Vector3(2.8, 0.12, -0.2)],
    // CPU -> Primary PCIe x16 GPU slot
    [new THREE.Vector3(-1.4, 0.12, 2.4), new THREE.Vector3(-1.4, 0.12, 3.2), new THREE.Vector3(-1.8, 0.12, 3.65), new THREE.Vector3(-1.8, 0.12, 5.2)],
    // CPU -> PCH Chipset DMI bus
    [new THREE.Vector3(2.8, 0.12, 1.4), new THREE.Vector3(4.2, 0.12, 1.4), new THREE.Vector3(5.6, 0.12, 5.8), new THREE.Vector3(6.0, 0.12, 5.8)],
    // Chipset -> SATA storage ports
    [new THREE.Vector3(9.8, 0.12, 6.8), new THREE.Vector3(12.9, 0.12, 6.8)],
  ];
  for (const path of pulsePaths) {
    for (let i = 0; i < path.length - 1; i++) {
      const a = path[i].clone().setY(0.015);
      const b = path[i + 1].clone().setY(0.015);
      const dir = new THREE.Vector3().subVectors(b, a);
      const seg = box(0.11, 0.022, dir.length(), traceMat);
      seg.position.copy(a).add(b).multiplyScalar(0.5);
      seg.rotation.y = Math.atan2(dir.x, dir.z);
      g.add(seg);
    }
  }

  // 2. LGA CPU Socket, Chrome ILM Retention Frame & Clickable Laser-Etched CPU
  const cpuX = -0.8, cpuZ = -1.2;
  const socket = bevelBox(7.0, 0.42, 7.0, mattePlastic, 0.05);
  socket.position.set(cpuX, 0.21, cpuZ);
  g.add(socket);

  // Chrome ILM frame + retention lever + 4 corner Torx screws
  const ilmN = bevelBox(6.8, 0.16, 0.45, brushedSteel, 0.03); ilmN.position.set(cpuX, 0.5, cpuZ - 3.05);
  const ilmS = bevelBox(6.8, 0.16, 0.45, brushedSteel, 0.03); ilmS.position.set(cpuX, 0.5, cpuZ + 3.05);
  const ilmW = bevelBox(0.42, 0.16, 6.5, brushedSteel, 0.03); ilmW.position.set(cpuX - 3.15, 0.5, cpuZ);
  const ilmE = bevelBox(0.42, 0.16, 6.5, brushedSteel, 0.03); ilmE.position.set(cpuX + 3.15, 0.5, cpuZ);
  const lever = cyl(0.07, 0.07, 6.2, brushedSteel, 12);
  lever.rotation.x = Math.PI / 2;
  lever.position.set(cpuX + 3.68, 0.36, cpuZ + 0.15);
  const leverHandle = cyl(0.07, 0.07, 0.65, brushedSteel, 10);
  leverHandle.rotation.z = Math.PI / 2;
  leverHandle.position.set(cpuX + 3.98, 0.36, cpuZ + 3.2);
  g.add(ilmN, ilmS, ilmW, ilmE, lever, leverHandle);
  for (const [sx, sz] of [[-3.1, -3.1], [3.1, -3.1], [-3.1, 3.1], [3.1, 3.1]]) {
    const screw = cyl(0.22, 0.22, 0.18, brushedSteel, 12);
    screw.position.set(cpuX + sx, 0.54, cpuZ + sz);
    g.add(screw);
  }

  // Green CPU package substrate peeking below the IHS lid
  const cpuPkg = bevelBox(5.6, 0.18, 5.6, phys(0x134a2c, { roughness: 0.4, clearcoat: 0.6 }), 0.03);
  cpuPkg.position.set(cpuX, 0.5, cpuZ);
  cpuPkg.userData.goTo = 'package';
  g.add(cpuPkg);
  clickables.push(cpuPkg);

  // Stepped brushed-nickel CPU IHS with laser-etched albedo, roughness & Sobel normal maps
  // (zero full-lid emissive wash so it reads genuinely as laser-etched anisotropic metal!)
  const ihsTex = makeCpuIhsTextures();
  const cpuSideMat = phys(0xa4aebc, {
    metalness: 0.94, roughness: 0.32,
    anisotropy: 0.80, anisotropyRotation: 0,
    roughnessMap: BRUSHED_METAL.roughnessMap,
  });
  const cpuTopMat = phys(0xffffff, {
    map: ihsTex.map,
    roughnessMap: ihsTex.roughnessMap,
    normalMap: ihsTex.normalMap,
    normalScale: new THREE.Vector2(0.65, 0.65),
    metalness: 0.90, roughness: 0.62,
    anisotropy: 0.86, anisotropyRotation: 0,
    clearcoat: 0.14, clearcoatRoughness: 0.26,
  });
  const cpu = bevelBox(
    4.9, 0.64, 5.1,
    [cpuSideMat, cpuSideMat, cpuTopMat, cpuSideMat, cpuSideMat, cpuSideMat],
    0.1
  );
  cpu.position.set(cpuX, 0.94, cpuZ);
  cpu.userData.goTo = 'package';
  g.add(cpu);
  clickables.push(cpu);

  // Subtle glowing cyan perimeter accent frame signaling the clickable CPU
  // (pulses cleanly around the IHS base without washing out the etched metal top)
  const cpuGlowMat = std(ACCENT, { emissive: ACCENT, emissiveIntensity: 0.9, roughness: 0.25 });
  const cgN = box(5.1, 0.05, 0.07, cpuGlowMat); cgN.position.set(cpuX, 0.62, cpuZ - 2.62);
  const cgS = box(5.1, 0.05, 0.07, cpuGlowMat); cgS.position.set(cpuX, 0.62, cpuZ + 2.62);
  const cgW = box(0.07, 0.05, 5.3, cpuGlowMat); cgW.position.set(cpuX - 2.52, 0.62, cpuZ);
  const cgE = box(0.07, 0.05, 5.3, cpuGlowMat); cgE.position.set(cpuX + 2.52, 0.62, cpuZ);
  for (const bar of [cgN, cgS, cgW, cgE]) {
    bar.userData.goTo = 'package';
    bar.userData.emissiveScale = 1.45;
    clickables.push(bar);
  }
  g.add(cgN, cgS, cgW, cgE);
  labels.push({ text: 'CPU \u2014 click to dive in', pos: new THREE.Vector3(cpuX, 2.75, cpuZ - 0.6) });

  // 3. Heavy L-Shaped VRM Heatsinks + Copper Heatpipe + 13-Phase Power Delivery
  // North VRM finned aluminum block with CNC brushed metallic top accent bar
  const vrmN = new THREE.Group();
  vrmN.add(bevelBox(10.2, 0.85, 1.55, darkAnodized, 0.06));
  for (let i = 0; i < 14; i++) {
    const fin = bevelBox(0.28, 0.72, 1.5, finAnodized, 0.025);
    fin.position.set(-4.65 + i * 0.715, 0.72, 0);
    vrmN.add(fin);
  }
  const vrmNStrip = bevelBox(9.8, 0.08, 0.34, brushedSteel, 0.02);
  vrmNStrip.position.set(0, 1.1, 0.52);
  vrmN.add(vrmNStrip);
  vrmN.position.set(-1.1, 0.44, -8.2);
  g.add(vrmN);

  // West VRM finned aluminum block with CNC metallic edge accent
  const vrmW = new THREE.Group();
  vrmW.add(bevelBox(1.65, 0.85, 6.2, darkAnodized, 0.06));
  for (let i = 0; i < 9; i++) {
    const fin = bevelBox(1.58, 0.72, 0.28, finAnodized, 0.025);
    fin.position.set(0, 0.72, -2.6 + i * 0.65);
    vrmW.add(fin);
  }
  const vrmWStrip = bevelBox(0.32, 0.08, 5.8, brushedSteel, 0.02);
  vrmWStrip.position.set(0.54, 1.1, 0);
  vrmW.add(vrmWStrip);
  vrmW.position.set(-9.6, 0.44, -2.5);
  g.add(vrmW);

  // Gleaming copper heatpipe seated cleanly INTO both VRM heatsink mount blocks
  // (buried inside each heatsink core with machined retaining clamp saddles —
  // zero floating or disconnected pipe ends).
  const hpCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-9.6, 0.62, -0.35),
    new THREE.Vector3(-9.6, 0.76, -5.25),
    new THREE.Vector3(-8.8, 0.82, -7.45),
    new THREE.Vector3(-6.0, 0.76, -8.2),
    new THREE.Vector3(3.15, 0.62, -8.2),
  ]);
  g.add(new THREE.Mesh(new THREE.TubeGeometry(hpCurve, 32, 0.16, 14, false), copperMat));
  // Machined heatpipe mounting collars anchoring both ends cleanly into the VRM blocks
  const hpClampW = bevelBox(0.76, 0.44, 0.56, darkAnodized, 0.04);
  hpClampW.position.set(-9.6, 0.64, -0.45);
  const hpClampN = bevelBox(0.56, 0.44, 0.76, darkAnodized, 0.04);
  hpClampN.position.set(3.05, 0.64, -8.2);
  g.add(hpClampW, hpClampN);

  // 13-Phase VRM Ferrite R22 Chokes + DrMOS Power Stages + Polymer Caps (North + West)
  const chokeTopTex = makeChokeTopTexture();
  const chokeSideMat = phys(0x262b36, { roughness: 0.44, metalness: 0.36, clearcoat: 0.2 });
  const chokeTopMat = phys(0xffffff, { map: chokeTopTex, roughness: 0.42, metalness: 0.34, clearcoat: 0.22 });
  const chokeMats = [chokeSideMat, chokeSideMat, chokeTopMat, chokeSideMat, chokeSideMat, chokeSideMat];
  const chokeGeo = createBevelBoxGeo(0.68, 0.52, 0.68, 0.06);
  const polyCanMat = phys(0xbcc6d2, {
    metalness: 0.94, roughness: 0.26,
    anisotropy: 0.72, anisotropyRotation: 0,
    roughnessMap: BRUSHED_METAL.roughnessMap,
  });
  const polyCapMark = phys(0x234078, { roughness: 0.38, metalness: 0.2 });
  const addVrmPhase = (cx, cz, capDx, capDz) => {
    const ch = new THREE.Mesh(chokeGeo, chokeMats);
    ch.position.set(cx, 0.26, cz);
    g.add(ch);
    const dr = bevelBox(0.48, 0.14, 0.48, icPkgMat, 0.02);
    dr.position.set(cx - capDx * 0.62, 0.07, cz - capDz * 0.62);
    g.add(dr);
    const pc = cyl(0.24, 0.24, 0.68, polyCanMat, 18);
    pc.position.set(cx + capDx, 0.34, cz + capDz);
    g.add(pc);
    const pm = cyl(0.225, 0.225, 0.05, polyCapMark, 18);
    pm.position.set(cx + capDx, 0.69, cz + capDz);
    g.add(pm);
  };
  for (let i = 0; i < 8; i++) addVrmPhase(-5.2 + i * 1.12, -6.35, 0, 0.85);
  for (let i = 0; i < 5; i++) addVrmPhase(-7.65, -4.0 + i * 1.08, 0.85, 0);

  // 4. 4x DDR5 RAM DIMM Slots (dual-channel dark/slate color coding, gold pins, articulated latches)
  for (let i = 0; i < 4; i++) {
    const sx = 6.2 + i * 1.3;
    const sMat = i % 2 === 0 ? mattePlastic : slatePlastic;
    const slot = bevelBox(0.52, 0.96, 11.8, sMat, 0.035);
    slot.position.set(sx, 0.48, -1.6);
    g.add(slot);
    // Recessed contact channel + key notch + dual gold pin strips inside
    const ch = box(0.18, 0.16, 11.1, std(0x050608, { roughness: 0.88 }));
    ch.position.set(sx, 0.92, -1.6);
    g.add(ch);
    const keyBridge = box(0.24, 0.26, 0.24, sMat);
    keyBridge.position.set(sx, 0.88, -1.15);
    g.add(keyBridge);
    const gL = box(0.03, 0.06, 10.6, goldMat); gL.position.set(sx - 0.055, 0.87, -1.6);
    const gR = box(0.03, 0.06, 10.6, goldMat); gR.position.set(sx + 0.055, 0.87, -1.6);
    g.add(gL, gR);
    // Articulated top & bottom ejector latches
    for (const cz of [-7.65, 4.45]) {
      const latch = bevelBox(0.58, 1.12, 0.36, slatePlastic, 0.035);
      latch.position.set(sx, 0.56, cz);
      const tab = bevelBox(0.52, 0.18, 0.38, brushedSteel, 0.02);
      tab.position.set(sx, 1.08, cz + (cz < 0 ? -0.14 : 0.14));
      g.add(latch, tab);
    }
  }
  labels.push({ text: 'RAM slots', pos: new THREE.Vector3(8.15, 1.9, -1.6) });

  // 5. Exposed M.2 NVMe SSD (2280 stick right below CPU socket, with controller, NAND, edge fingers & SMDs)
  const m2Grp = new THREE.Group();
  const m2Conn = bevelBox(0.65, 0.56, 1.75, mattePlastic, 0.03);
  m2Conn.position.set(2.3, 0.28, 0);
  m2Grp.add(m2Conn);
  const m2Pcb = bevelBox(6.1, 0.12, 1.55, phys(0x111720, { roughness: 0.38, clearcoat: 0.62 }), 0.02);
  m2Pcb.position.set(-0.95, 0.34, 0);
  m2Grp.add(m2Pcb);
  // Gold M-key contact strip at connector edge
  const m2Gold = box(0.24, 0.04, 1.38, goldMat);
  m2Gold.position.set(1.92, 0.4, 0);
  // M.2 NVMe controller (brushed silver) + DRAM cache + 2 NAND flash chips + standoff screw
  const m2Ctrl = bevelBox(0.95, 0.14, 0.95, brushedSteel, 0.025);
  m2Ctrl.position.set(1.1, 0.45, 0);
  const m2Dram = bevelBox(0.55, 0.12, 0.72, icPkgMat, 0.02);
  m2Dram.position.set(0.22, 0.44, 0.18);
  const nand1 = bevelBox(1.32, 0.15, 1.12, icPkgMat, 0.025); nand1.position.set(-0.92, 0.455, 0);
  const nand2 = bevelBox(1.32, 0.15, 1.12, icPkgMat, 0.025); nand2.position.set(-2.52, 0.455, 0);
  const standoff = cyl(0.2, 0.2, 0.36, goldMat, 14); standoff.position.set(-4.05, 0.18, 0);
  const m2Screw = cyl(0.24, 0.24, 0.1, brushedSteel, 14); m2Screw.position.set(-4.05, 0.42, 0);
  m2Grp.add(m2Gold, m2Ctrl, m2Dram, nand1, nand2, standoff, m2Screw);
  m2Grp.position.set(0, 0, 3.65);
  g.add(m2Grp);

  // 6. PCIe Expansion Slots (Armored Steel PCIe 5.0 x16 #1 with solder tabs, PCIe x1, PCIe x16 #2)
  function addPcieSlot(x, z, len, armored = false) {
    const slot = bevelBox(len, 0.84, 0.62, mattePlastic, 0.03);
    slot.position.set(x, 0.42, z);
    g.add(slot);
    if (armored) {
      const armorN = bevelBox(len + 0.08, 0.78, 0.09, brushedSteel, 0.02);
      armorN.position.set(x, 0.44, z - 0.32);
      const armorS = bevelBox(len + 0.08, 0.78, 0.09, brushedSteel, 0.02);
      armorS.position.set(x, 0.44, z + 0.32);
      g.add(armorN, armorS);
      // Soldered stainless anchor tabs along armor base
      for (let t = -3.8; t <= 3.8; t += 1.9) {
        const tabN = box(0.28, 0.08, 0.16, brushedSteel); tabN.position.set(x + t, 0.04, z - 0.42);
        const tabS = box(0.28, 0.08, 0.16, brushedSteel); tabS.position.set(x + t, 0.04, z + 0.42);
        g.add(tabN, tabS);
      }
    }
    const groove = box(len - 0.45, 0.16, 0.18, std(0x050608, { roughness: 0.9 }));
    groove.position.set(x, 0.8, z);
    const pinsN = box(len - 0.6, 0.05, 0.03, goldMat); pinsN.position.set(x, 0.75, z - 0.05);
    const pinsS = box(len - 0.6, 0.05, 0.03, goldMat); pinsS.position.set(x, 0.75, z + 0.05);
    g.add(groove, pinsN, pinsS);
    if (len > 4) {
      const latch = bevelBox(0.62, 0.58, 0.78, slatePlastic, 0.035);
      latch.position.set(x + len / 2 + 0.32, 0.42, z + 0.08);
      const leverWing = bevelBox(0.42, 0.14, 0.55, brushedSteel, 0.02);
      leverWing.position.set(x + len / 2 + 0.34, 0.72, z + 0.24);
      const key = box(0.22, 0.24, 0.22, mattePlastic);
      key.position.set(x - len / 2 + 1.65, 0.76, z);
      g.add(latch, leverWing, key);
    }
  }
  addPcieSlot(-2.8, 5.6, 9.2, true);   // Primary steel-armored PCIe 5.0 x16
  addPcieSlot(-5.9, 7.0, 2.8, false);  // PCIe x1
  addPcieSlot(-2.8, 8.3, 9.2, false);  // Secondary PCIe 4.0 x16
  labels.push({ text: 'PCIe & M.2', pos: new THREE.Vector3(-2.6, 1.55, 5.6) });

  // 7. CNC-Milled Brushed Anodized PCH Chipset Heatsink with Etched Nameplate & Screws
  const hs = new THREE.Group();
  const hsBody = bevelBox(4.6, 0.72, 4.0, darkAnodized, 0.08);
  hsBody.position.y = 0.36;
  hs.add(hsBody);
  for (let i = 0; i < 6; i++) {
    const rib = bevelBox(4.4, 0.22, 0.26, finAnodized, 0.025);
    rib.position.set(0, 0.8, -1.5 + i * 0.6);
    hs.add(rib);
  }
  // Recessed CNC brushed graphic armor plate over the lower-half of the PCH heatsink
  const pchPlateTex = makeBoardPlateTexture('Z890', 'SILICON ATLAS PRO-ATX', '#53e8d8');
  const pchPlateMat = phys(0xffffff, {
    map: pchPlateTex, metalness: 0.72, roughness: 0.36,
    roughnessMap: BRUSHED_METAL.roughnessMap, clearcoat: 0.3,
  });
  const pchPlate = bevelBox(4.2, 0.14, 2.05, [darkAnodized, darkAnodized, pchPlateMat, darkAnodized, darkAnodized, darkAnodized], 0.03);
  pchPlate.position.set(0, 0.89, 0.72);
  hs.add(pchPlate);
  // 4 recessed hex mounting screws on chipset heatsink corners
  for (const [sx, sz] of [[-1.85, -1.6], [1.85, -1.6], [-1.85, 1.55], [1.85, 1.55]]) {
    const sc = cyl(0.14, 0.14, 0.1, brushedSteel, 12);
    sc.position.set(sx, 0.96, sz);
    hs.add(sc);
  }
  const hsAccent = box(4.1, 0.05, 0.1, std(ACCENT, { emissive: ACCENT, emissiveIntensity: 0.85 }));
  hsAccent.position.set(0, 0.76, -1.78);
  hs.add(hsAccent);
  hs.position.set(7.6, 0, 6.8);
  g.add(hs);
  labels.push({ text: 'Chipset', pos: new THREE.Vector3(7.6, 2.05, 6.8) });

  // 8. Laser-Etched CR2032 CMOS Coin-Cell Battery with Chrome Retention Spring Clips
  const batHolder = cyl(0.94, 0.98, 0.38, mattePlastic, 28);
  batHolder.position.set(3.3, 0.19, 6.8);
  const coinTex = makeCoinBatteryTexture();
  const coinSideMat = phys(0xd8e0ea, { metalness: 0.96, roughness: 0.16 });
  const coinTopMat = phys(0xffffff, { map: coinTex, metalness: 0.85, roughness: 0.24, clearcoat: 0.35 });
  const batCoin = new THREE.Mesh(
    new THREE.CylinderGeometry(0.77, 0.77, 0.24, 32),
    [coinSideMat, coinTopMat, coinSideMat]
  );
  batCoin.position.set(3.3, 0.34, 6.8);
  const batClip = bevelBox(0.32, 0.14, 0.62, brushedSteel, 0.02);
  batClip.position.set(3.3, 0.48, 6.1);
  const batProng = bevelBox(0.24, 0.1, 0.34, brushedSteel, 0.02);
  batProng.position.set(3.3, 0.48, 7.52);
  g.add(batHolder, batCoin, batClip, batProng);

  // 9. Enthusiast 2-Digit 7-Segment POST Debug Display ("A0") + Start/Reset Buttons + Q-LEDs
  const postTex = makePostDisplayTexture();
  const postFaceMat = new THREE.MeshStandardMaterial({
    map: postTex, emissiveMap: postTex, emissive: new THREE.Color(0xff5230),
    emissiveIntensity: 1.55, roughness: 0.2, metalness: 0.1,
  });
  const postBody = bevelBox(1.42, 0.56, 0.92, [mattePlastic, mattePlastic, postFaceMat, mattePlastic, mattePlastic, mattePlastic], 0.03);
  postBody.position.set(12.2, 0.28, -7.8);
  g.add(postBody);
  // Onboard tactile Start & Reset micro-buttons beside POST code display
  for (const [bx, bz, ringCol] of [[13.45, -7.45, 0xe84838], [13.45, -8.2, 0x4cc9f0]]) {
    const bezel = bevelBox(0.52, 0.26, 0.52, mattePlastic, 0.03);
    bezel.position.set(bx, 0.13, bz);
    const btn = cyl(0.18, 0.18, 0.16, brushedSteel, 16);
    btn.position.set(bx, 0.28, bz);
    const glow = cyl(0.2, 0.2, 0.04, std(ringCol, { emissive: ringCol, emissiveIntensity: 1.4 }), 16);
    glow.position.set(bx, 0.27, bz);
    g.add(bezel, btn, glow);
  }
  // 4 Q-LED Diagnostic SMD LEDs near 24-pin ATX (BOOT lit emerald green)
  for (let i = 0; i < 4; i++) {
    const lit = i === 3;
    const ledMat = lit
      ? std(0x30ff88, { emissive: 0x30ff88, emissiveIntensity: 2.2 })
      : std(0x3a424d, { roughness: 0.3 });
    const led = box(0.14, 0.08, 0.22, ledMat);
    led.position.set(12.85, 0.05, 0.05 + i * 0.24);
    g.add(led);
  }

  // 10. Power & Storage Connectors (24-pin ATX w/ cell cavities + latch, 8-pin EPS, USB 3.0, 4x SATA)
  const atx24 = bevelBox(1.12, 1.05, 4.6, mattePlastic, 0.04);
  atx24.position.set(13.7, 0.525, -2.2);
  const atxLatch = bevelBox(0.16, 0.62, 0.95, slatePlastic, 0.02);
  atxLatch.position.set(14.3, 0.65, -2.2);
  g.add(atx24, atxLatch);
  const eps8 = bevelBox(1.7, 1.0, 1.05, mattePlastic, 0.04);
  eps8.position.set(-10.8, 0.5, -8.5);
  g.add(eps8);
  const usb3 = bevelBox(0.85, 0.92, 1.85, phys(0x133e7d, { roughness: 0.36, clearcoat: 0.38 }), 0.035);
  usb3.position.set(13.7, 0.46, 2.2);
  const usb3Hole = box(0.55, 0.14, 1.55, std(0x050c18, { roughness: 0.85 }));
  usb3Hole.position.set(13.7, 0.88, 2.2);
  g.add(usb3, usb3Hole);
  for (let i = 0; i < 4; i++) {
    const sata = bevelBox(1.25, 0.72, 0.76, mattePlastic, 0.03);
    sata.position.set(13.6, 0.36, 5.2 + i * 0.92);
    const sataSlot = box(0.2, 0.18, 0.56, std(0x040507, { roughness: 0.9 }));
    sataSlot.position.set(14.2, 0.36, 5.2 + i * 0.92);
    g.add(sata, sataSlot);
  }

  // 11. Realistic Rear I/O Port Towers + Brushed Engraved I/O Shroud + Gold Wi-Fi 7 SMA Jacks
  const ioPlateTex = makeIoShroudTexture();
  const ioTopMat = phys(0xffffff, {
    map: ioPlateTex, metalness: 0.76, roughness: 0.36,
    roughnessMap: BRUSHED_METAL.roughnessMap, clearcoat: 0.3,
  });
  const ioShroud = bevelBox(1.75, 1.75, 11.4, [darkAnodized, darkAnodized, ioTopMat, darkAnodized, darkAnodized, darkAnodized], 0.1);
  ioShroud.position.set(-13.25, 0.875, -2.2);
  g.add(ioShroud);
  const portTowers = [
    { z: -6.8, h: 1.5, d: 1.4, accent: 0x1a5cc8 }, // DisplayPort / HDMI
    { z: -4.9, h: 1.9, d: 1.6, accent: 0x1a5cc8 }, // USB 3.0 Blue stack
    { z: -2.9, h: 1.9, d: 1.6, accent: 0xb82828 }, // USB 3.2 Red + Type-C
    { z: -0.9, h: 1.8, d: 1.6, accent: 0xd4a438 }, // 2.5G Ethernet RJ45
    { z: 1.2,  h: 2.0, d: 1.8, accent: 0x269e5c }, // Audio 3.5mm tower
  ];
  for (const pt of portTowers) {
    const cage = bevelBox(1.15, pt.h, pt.d, brushedSteel, 0.04);
    cage.position.set(-14.25, pt.h / 2, pt.z);
    g.add(cage);
    const ins = box(0.18, pt.h * 0.55, pt.d * 0.65, std(pt.accent, { roughness: 0.45 }));
    ins.position.set(-14.8, pt.h * 0.52, pt.z);
    g.add(ins);
  }
  // Dual gleaming gold SMA Wi-Fi 7 antenna coax connectors protruding from Rear I/O
  for (const wz of [2.55, 3.15]) {
    const smaHex = cyl(0.24, 0.24, 0.35, goldMat, 6);
    smaHex.rotation.z = Math.PI / 2;
    smaHex.position.set(-14.55, 0.72, wz);
    const smaThread = cyl(0.17, 0.17, 0.55, goldMat, 14);
    smaThread.rotation.z = Math.PI / 2;
    smaThread.position.set(-14.92, 0.72, wz);
    g.add(smaHex, smaThread);
  }

  // 12. Dedicated Audio Subsystem (Bottom-Left: Shielded Codec + Gold Nichicon Audio Caps)
  const audioShield = bevelBox(1.3, 0.26, 1.3, brushedSteel, 0.035);
  audioShield.position.set(-11.8, 0.13, 6.2);
  g.add(audioShield);
  const goldCapMat = phys(0xcfa030, { metalness: 0.84, roughness: 0.22, clearcoat: 0.75 });
  for (let i = 0; i < 5; i++) {
    const ac = cyl(0.32, 0.32, 0.94, goldCapMat, 20);
    ac.position.set(-10.2, 0.47, 5.2 + i * 0.84);
    g.add(ac);
    const top = cyl(0.28, 0.28, 0.05, polyCanMat, 20);
    top.position.set(-10.2, 0.96, 5.2 + i * 0.84);
    g.add(top);
  }

  // Super I/O QFP Controller IC (with 48 instanced silver gull-wing leads) + BIOS + LAN + Crystal
  const sio = bevelBox(1.5, 0.22, 1.5, icPkgMat, 0.03);
  sio.position.set(-10.4, 0.11, 2.2);
  const bios = bevelBox(0.7, 0.18, 0.55, icPkgMat, 0.02);
  bios.position.set(-8.4, 0.09, 2.2);
  const lanIc = bevelBox(0.95, 0.16, 0.95, icPkgMat, 0.025);
  lanIc.position.set(-11.4, 0.08, -0.3);
  const clkIc = bevelBox(0.65, 0.14, 0.65, icPkgMat, 0.02);
  clkIc.position.set(4.1, 0.07, -6.2);
  const xtal = bevelBox(0.55, 0.16, 0.32, brushedSteel, 0.03);
  xtal.position.set(-8.4, 0.08, 1.3);
  g.add(sio, bios, lanIc, clkIc, xtal);

  // Shrouded 4-pin PWM Fan header alignment walls + Color-coded F_PANEL base
  for (const fx of [4.8, 11.4]) {
    const fanTab = box(1.12, 0.46, 0.1, mattePlastic);
    fanTab.position.set(fx + 0.39, 0.23, -9.32);
    g.add(fanTab);
  }
  for (const [fx, col] of [[-1.07, 0x269e5c], [-0.55, 0xd48a28], [0.0, 0x2a6cd4], [0.78, 0xb83030]]) {
    const fpBase = box(0.46, 0.08, 0.52, std(col, { roughness: 0.45 }));
    fpBase.position.set(fx, 0.04, 9.38);
    g.add(fpBase);
  }

  // 13. Instanced Hardware Micro-Details:
  // (a) Gold header pins (24-pin, 8-pin, Fan, Front-Panel)
  const pinCoords = [];
  for (let r = 0; r < 12; r++) {
    pinCoords.push([13.5, 0.98, -4.18 + r * 0.36]);
    pinCoords.push([13.9, 0.98, -4.18 + r * 0.36]);
  }
  for (let r = 0; r < 4; r++) {
    pinCoords.push([-11.35 + r * 0.36, 0.92, -8.68]);
    pinCoords.push([-11.35 + r * 0.36, 0.92, -8.32]);
  }
  for (let i = 0; i < 10; i++) {
    pinCoords.push([-1.2 + i * 0.26, 0.24, 9.25]);
    pinCoords.push([-1.2 + i * 0.26, 0.24, 9.5]);
  }
  for (let i = 0; i < 4; i++) {
    pinCoords.push([4.8 + i * 0.26, 0.26, -9.15]);
    pinCoords.push([11.4 + i * 0.26, 0.26, -9.15]);
  }
  const pinGeo = new THREE.BoxGeometry(0.08, 0.42, 0.08);
  const pinsInst = new THREE.InstancedMesh(pinGeo, goldMat, pinCoords.length);
  const dummy = new THREE.Object3D();
  pinCoords.forEach(([px, py, pz], idx) => {
    dummy.position.set(px, py, pz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    pinsInst.setMatrixAt(idx, dummy.matrix);
  });
  pinsInst.instanceMatrix.needsUpdate = true;
  g.add(pinsInst);

  // (b) Gull-wing silver IC leads around Super I/O QFP (48 pins) & BIOS SOIC (8 pins)
  const leadCoords = [];
  for (let i = 0; i < 12; i++) {
    const off = -0.62 + i * 0.112;
    leadCoords.push([-10.4 + off, 2.2 - 0.84, 0]);
    leadCoords.push([-10.4 + off, 2.2 + 0.84, 0]);
    leadCoords.push([-10.4 - 0.84, 2.2 + off, Math.PI / 2]);
    leadCoords.push([-10.4 + 0.84, 2.2 + off, Math.PI / 2]);
  }
  for (let i = 0; i < 4; i++) {
    const off = -0.24 + i * 0.16;
    leadCoords.push([-8.4 + off, 2.2 - 0.34, 0]);
    leadCoords.push([-8.4 + off, 2.2 + 0.34, 0]);
  }
  const leadGeo = new THREE.BoxGeometry(0.045, 0.06, 0.18);
  const leadsInst = new THREE.InstancedMesh(leadGeo, brushedSteel, leadCoords.length);
  leadCoords.forEach(([lx, lz, rot], idx) => {
    dummy.position.set(lx, 0.04, lz);
    dummy.rotation.set(0, rot, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    leadsInst.setMatrixAt(idx, dummy.matrix);
  });
  leadsInst.instanceMatrix.needsUpdate = true;
  g.add(leadsInst);

  // (c) 220+ Dual-Material SMD Ceramic Capacitors & Chip Resistors (with silver solder end-caps!)
  const smdList = [];
  // RAM power & termination banks
  for (let i = 0; i < 22; i++) smdList.push([11.55, -7.2 + i * 0.52, 0]);
  for (let i = 0; i < 20; i++) smdList.push([4.95, -6.8 + i * 0.54, 0]);
  for (let i = 0; i < 18; i++) smdList.push([12.15, -6.4 + i * 0.58, 0]);
  // PCIe Gen5 AC-coupling capacitor banks
  for (let i = 0; i < 24; i++) smdList.push([-7.1 + i * 0.38, 4.95, Math.PI / 2]);
  for (let i = 0; i < 20; i++) smdList.push([-6.9 + i * 0.44, 7.62, Math.PI / 2]);
  // CPU socket perimeter decoupling SMDs
  for (let i = 0; i < 16; i++) smdList.push([-4.2 + i * 0.45, 2.82, Math.PI / 2]);
  for (let i = 0; i < 12; i++) smdList.push([-5.25, -4.4 + i * 0.58, 0]);
  // Audio, Super I/O, Chipset & VRM SMDs
  for (let i = 0; i < 18; i++) smdList.push([-13.2 + (i % 6) * 0.44, 7.3 + Math.floor(i / 6) * 0.45, 0]);
  for (let i = 0; i < 16; i++) smdList.push([5.3 + (i % 8) * 0.58, 4.42 + Math.floor(i / 8) * 0.32, Math.PI / 2]);
  for (let i = 0; i < 12; i++) smdList.push([-11.6 + (i % 4) * 0.48, 0.5 + Math.floor(i / 4) * 0.4, 0]);
  // Tiny SMDs mounted directly on the M.2 NVMe SSD stick!
  for (let i = 0; i < 8; i++) smdList.push([-3.4 + i * 0.65, 3.05, Math.PI / 2, 0.42]);

  const smdBodyGeo = createBevelBoxGeo(0.16, 0.1, 0.28, 0.02);
  const smdEndGeo = new THREE.BoxGeometry(0.17, 0.105, 0.075);
  const smdCapMat = phys(0x9b7c4e, { roughness: 0.36, metalness: 0.14, clearcoat: 0.45 });
  const smdResMat = phys(0x161920, { roughness: 0.4, metalness: 0.15 });
  const smdSolderMat = phys(0xd6dde6, { metalness: 0.95, roughness: 0.18 });
  const smdCaps = new THREE.InstancedMesh(smdBodyGeo, smdCapMat, Math.ceil(smdList.length / 2));
  const smdRess = new THREE.InstancedMesh(smdBodyGeo, smdResMat, Math.floor(smdList.length / 2));
  const smdEnds = new THREE.InstancedMesh(smdEndGeo, smdSolderMat, smdList.length * 2);
  let ci = 0, ri = 0;
  smdList.forEach(([sx, sz, rot, sy], idx) => {
    const y = sy != null ? sy : 0.05;
    dummy.position.set(sx, y, sz);
    dummy.rotation.set(0, rot, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    if (idx % 2 === 0) smdCaps.setMatrixAt(ci++, dummy.matrix);
    else smdRess.setMatrixAt(ri++, dummy.matrix);

    const dx = Math.sin(rot) * 0.125;
    const dz = Math.cos(rot) * 0.125;
    dummy.position.set(sx + dx, y, sz + dz);
    dummy.updateMatrix();
    smdEnds.setMatrixAt(idx * 2, dummy.matrix);
    dummy.position.set(sx - dx, y, sz - dz);
    dummy.updateMatrix();
    smdEnds.setMatrixAt(idx * 2 + 1, dummy.matrix);
  });
  smdCaps.instanceMatrix.needsUpdate = true;
  smdRess.instanceMatrix.needsUpdate = true;
  smdEnds.instanceMatrix.needsUpdate = true;
  g.add(smdCaps, smdRess, smdEnds);

  // Data pulses crawling along the actual routed copper bus paths
  const pulseMat = std(0x9ffcf2, { emissive: ACCENT, emissiveIntensity: 1.8, roughness: 0.25 });
  const pulses = pulsePaths.map((pts, i) => {
    const segLens = [];
    let total = 0;
    for (let k = 0; k < pts.length - 1; k++) {
      const len = pts[k].distanceTo(pts[k + 1]);
      segLens.push(len);
      total += len;
    }
    const mesh = sphere(0.13, pulseMat, 10);
    g.add(mesh);
    return { mesh, pts, segLens, total, offset: i * 0.21, speed: 0.18 + 0.04 * (i % 3) };
  });

  const update = (t) => {
    for (const p of pulses) {
      let dist = ((t * p.speed + p.offset) % 1) * p.total;
      for (let k = 0; k < p.segLens.length; k++) {
        if (dist <= p.segLens[k] || k === p.segLens.length - 1) {
          const frac = Math.min(1, dist / Math.max(1e-4, p.segLens[k]));
          p.mesh.position.lerpVectors(p.pts[k], p.pts[k + 1], frac);
          break;
        }
        dist -= p.segLens[k];
      }
    }
  };

  return { group: g, labels, clickables, update };
}

function buildPackage() {
  const g = new THREE.Group();
  const labels = [];
  const clickables = [];

  // Multi-layer organic substrate with glossy clearcoat, radial escape normal map,
  // and painted copper-core strata along the side face (zero protruding overlay
  // geometry, eliminating stray perimeter edges from underside angles).
  const subTex = makeSubstrateTextures();
  const sideC = document.createElement('canvas');
  sideC.width = 16; sideC.height = 64;
  const sctx = sideC.getContext('2d');
  sctx.fillStyle = '#153b27';
  sctx.fillRect(0, 0, 16, 64);
  sctx.fillStyle = '#b48d3a';
  sctx.fillRect(0, 29, 16, 6);
  const subSideTex = makeCanvasTex(sideC, true);
  const subSideMat = phys(0xffffff, { map: subSideTex, roughness: 0.56, metalness: 0.24 });
  const subBottomMat = phys(0x0d2f1d, { roughness: 0.58, metalness: 0.16, clearcoat: 0.35 });
  const subTopMat = phys(0xffffff, {
    map: subTex.map,
    roughnessMap: subTex.roughnessMap,
    normalMap: subTex.normalMap,
    normalScale: new THREE.Vector2(0.48, 0.48),
    roughness: 0.82,
    metalness: 0.18,
    clearcoat: 0.72,
    clearcoatRoughness: 0.22,
  });
  const sub = bevelBox(
    11, 0.72, 11,
    [subSideMat, subSideMat, subTopMat, subBottomMat, subSideMat, subSideMat],
    0.06
  );
  sub.position.y = -0.36; // top at y = 0, bottom at y = -0.72
  g.add(sub);

  // Gold Pin-1 marker on top-back-left corner
  const pin1 = cyl(0.28, 0.28, 0.08, phys(0xe0bc54, { metalness: 0.95, roughness: 0.18, clearcoat: 0.3 }), 20);
  pin1.position.set(-4.65, 0.04, -4.65);
  g.add(pin1);

  // Semi-gloss dark epoxy underfill fillet hugging the silicon die perimeter
  const underfill = bevelBox(5.05, 0.18, 5.05, phys(0x141820, { roughness: 0.32, metalness: 0.1, clearcoat: 0.65, clearcoatRoughness: 0.2 }), 0.05);
  underfill.position.y = 0.09;
  g.add(underfill);

  // Exposed delidded Silicon Die — mirror-polished wafer with thin-film iridescence
  const dieTex = makeDieSurfaceTexture();
  const dieSideMat = phys(0x28344c, {
    metalness: 0.82, roughness: 0.2,
    iridescence: 0.5, iridescenceIOR: 1.8,
    emissive: 0x2255aa, emissiveIntensity: 0.16,
  });
  const dieTopMat = phys(0x3f547a, {
    map: dieTex,
    normalMap: SILICON_MICRO.normalMap,
    normalScale: new THREE.Vector2(0.18, 0.18),
    metalness: 0.78, roughness: 0.14,
    clearcoat: 0.95, clearcoatRoughness: 0.08,
    iridescence: 0.92, iridescenceIOR: 1.9, iridescenceThicknessRange: [180, 520],
    emissive: ACCENT, emissiveIntensity: 0.2,
  });
  const die = bevelBox(
    4.6, 0.48, 4.6,
    [dieSideMat, dieSideMat, dieTopMat, dieSideMat, dieSideMat, dieSideMat],
    0.045
  );
  die.position.y = 0.32;
  die.userData.goTo = 'die';
  die.userData.emissiveScale = 0.55;
  g.add(die);
  clickables.push(die);

  // Top-side SMD MLCC decoupling capacitors ringing the die (InstancedMesh)
  const capPositions = [];
  for (let i = -3; i <= 3; i++) {
    const p = i * 0.62;
    capPositions.push({ x: p, z: -3.25, rot: 0 });
    capPositions.push({ x: p, z: 3.25, rot: 0 });
    capPositions.push({ x: -3.25, z: p, rot: Math.PI / 2 });
    capPositions.push({ x: 3.25, z: p, rot: Math.PI / 2 });
  }
  const smdBodyGeo = createBevelBoxGeo(0.24, 0.16, 0.38, 0.025);
  const smdBodyMat = phys(0x9a7d52, { roughness: 0.38, metalness: 0.12, clearcoat: 0.45, clearcoatRoughness: 0.22 });
  const smdBodies = new THREE.InstancedMesh(smdBodyGeo, smdBodyMat, capPositions.length);
  const smdTermGeo = createBevelBoxGeo(0.26, 0.17, 0.1, 0.02);
  const smdTermMat = phys(0xd4dbe4, { metalness: 0.94, roughness: 0.18 });
  const smdTerms = new THREE.InstancedMesh(smdTermGeo, smdTermMat, capPositions.length * 2);

  const dummy = new THREE.Object3D();
  capPositions.forEach((cp, idx) => {
    dummy.position.set(cp.x, 0.08, cp.z);
    dummy.rotation.set(0, cp.rot, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    smdBodies.setMatrixAt(idx, dummy.matrix);

    const dx = Math.sin(cp.rot) * 0.15;
    const dz = Math.cos(cp.rot) * 0.15;
    dummy.position.set(cp.x + dx, 0.08, cp.z + dz);
    dummy.updateMatrix();
    smdTerms.setMatrixAt(idx * 2, dummy.matrix);
    dummy.position.set(cp.x - dx, 0.08, cp.z - dz);
    dummy.updateMatrix();
    smdTerms.setMatrixAt(idx * 2 + 1, dummy.matrix);
  });
  smdBodies.instanceMatrix.needsUpdate = true;
  smdTerms.instanceMatrix.needsUpdate = true;
  g.add(smdBodies, smdTerms);

  // Dense 14x14 Gold BGA Pin / Column Array under the substrate (central 4x4 cavity
  // depopulated for underside decoupling capacitors — just like real desktop CPUs)
  const bgaCoords = [];
  const gridN = 14;
  const pitch = 0.74;
  const halfSpan = ((gridN - 1) * pitch) / 2;
  for (let ix = 0; ix < gridN; ix++) {
    for (let iz = 0; iz < gridN; iz++) {
      const gx = ix - (gridN - 1) / 2;
      const gz = iz - (gridN - 1) / 2;
      if (Math.abs(gx) < 1.9 && Math.abs(gz) < 1.9) continue; // central cap cavity
      bgaCoords.push([ix * pitch - halfSpan, iz * pitch - halfSpan]);
    }
  }

  // Solid oblate/squashed-sphere gold BGA balls seated on flush circular UBM pads
  // (no hollow-looking cylinder shafts; balanced roughness + warm underside bounce
  // so every ball reads as solid 3D gold from both side and underside views).
  const goldPadMat = phys(0xcfa33a, { metalness: 0.86, roughness: 0.30 });
  const goldBallMat = phys(0xe8c258, {
    metalness: 0.84, roughness: 0.26,
    clearcoat: 0.28, clearcoatRoughness: 0.16,
  });
  const padGeo = new THREE.SphereGeometry(0.24, 16, 10);
  const ballGeo = new THREE.SphereGeometry(0.25, 18, 14);

  const pads = new THREE.InstancedMesh(padGeo, goldPadMat, bgaCoords.length);
  const balls = new THREE.InstancedMesh(ballGeo, goldBallMat, bgaCoords.length);

  bgaCoords.forEach(([bx, bz], i) => {
    dummy.rotation.set(0, 0, 0);
    // Flush squashed half-sphere solder-mask pad fillet against substrate bottom
    dummy.position.set(bx, -0.73, bz);
    dummy.scale.set(1.0, 0.24, 1.0);
    dummy.updateMatrix();
    pads.setMatrixAt(i, dummy.matrix);

    // Solid oblate gold BGA solder ball
    dummy.position.set(bx, -0.92, bz);
    dummy.scale.set(1.0, 0.82, 1.0);
    dummy.updateMatrix();
    balls.setMatrixAt(i, dummy.matrix);
  });
  pads.instanceMatrix.needsUpdate = true;
  balls.instanceMatrix.needsUpdate = true;
  g.add(pads, balls);

  // Subtle underside fill light local to the package so orbiting underneath
  // illuminates the 180-ball gold BGA matrix and central cavity capacitors evenly.
  const underFill = new THREE.DirectionalLight(0xffe9c6, 0.75);
  underFill.position.set(-4, -12, 5);
  g.add(underFill);

  // Underside central cavity MLCC capacitors (visible when orbiting below)
  const underCaps = [];
  for (let ix = -1; ix <= 1; ix++) {
    for (let iz = -1; iz <= 1; iz++) {
      underCaps.push([ix * 0.72, iz * 0.72]);
    }
  }
  const uCapInst = new THREE.InstancedMesh(smdBodyGeo, smdBodyMat, underCaps.length);
  underCaps.forEach(([ux, uz], i) => {
    dummy.position.set(ux, -0.82, uz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1.2, 1.2, 1.2);
    dummy.updateMatrix();
    uCapInst.setMatrixAt(i, dummy.matrix);
  });
  uCapInst.instanceMatrix.needsUpdate = true;
  g.add(uCapInst);

  labels.push({ text: 'Silicon die', pos: new THREE.Vector3(0, 1.3, 0) });
  labels.push({ text: 'Substrate', pos: new THREE.Vector3(4.2, 0.7, 3.6) });
  labels.push({ text: 'BGA pin array', pos: new THREE.Vector3(-2.4, -1.45, 5.1) });

  return { group: g, labels, clickables, update: null };
}

function buildDie() {
  const g = new THREE.Group();
  const labels = [];
  const clickables = [];

  // Silicon die base with iridescent etched wafer sheen & outer metallic seal ring
  const dieTex = makeDieSurfaceTexture();
  const dieSideMat = phys(0x212c42, { metalness: 0.72, roughness: 0.3, clearcoat: 0.4 });
  const dieTopMat = phys(0x2d3c59, {
    map: dieTex,
    normalMap: SILICON_MICRO.normalMap,
    normalScale: new THREE.Vector2(0.16, 0.16),
    metalness: 0.62, roughness: 0.26,
    clearcoat: 0.72, clearcoatRoughness: 0.18,
    iridescence: 0.6, iridescenceIOR: 1.8, iridescenceThicknessRange: [180, 440],
  });
  const base = bevelBox(
    17.6, 0.52, 12.6,
    [dieSideMat, dieSideMat, dieTopMat, dieSideMat, dieSideMat, dieSideMat],
    0.05
  );
  base.position.y = -0.26; // top at y = 0
  g.add(base);

  // Metallic die perimeter seal ring (guard band)
  const sealMat = phys(0x7c8fab, {
    metalness: 0.9, roughness: 0.32,
    roughnessMap: BRUSHED_METAL.roughnessMap,
  });
  const sealN = box(17.3, 0.08, 0.14, sealMat); sealN.position.set(0, 0.04, -6.15);
  const sealS = box(17.3, 0.08, 0.14, sealMat); sealS.position.set(0, 0.04, 6.15);
  const sealW = box(0.14, 0.08, 12.3, sealMat); sealW.position.set(-8.65, 0.04, 0);
  const sealE = box(0.14, 0.08, 12.3, sealMat); sealE.position.set(8.65, 0.04, 0);
  g.add(sealN, sealS, sealW, sealE);

  const sramGreenTex = makeSramTexture('#207855', '#2ca473');
  const sramTealTex = makeSramTexture('#1d6e7a', '#2b99a8');
  const logicBlueTex = makeSramTexture('#355ea3', '#4b7ed1');

  function block(x, z, w, d, h, matOrColor, opts, rad = 0.03) {
    const mat = matOrColor && matOrColor.isMaterial ? matOrColor : phys(matOrColor, Object.assign({ clearcoat: 0.32, clearcoatRoughness: 0.26 }, opts || {}));
    const m = rad > 0 ? bevelBox(w, h, d, mat, rad) : box(w, h, d, mat);
    m.position.set(x, h / 2, z);
    g.add(m);
    return m;
  }

  // Coherent Mesh / Ring Bus Interconnect (brushed metallic routing spines + routers)
  const busMat = phys(0x7c96b8, {
    metalness: 0.82, roughness: 0.36,
    roughnessMap: BRUSHED_METAL.roughnessMap,
  });
  const routerMat = phys(0x42b4c7, { metalness: 0.6, roughness: 0.28, clearcoat: 0.55 });
  // Horizontal central fabric spine separating top and bottom core rows
  block(-2.0, 0, 10.6, 0.34, 0.14, busMat, null, 0.02);
  // Vertical fabric columns connecting cores to North/South I/O rings
  const colsX = [-5.8, -3.2, -0.6, 2.0];
  for (const cx of colsX) {
    block(cx, 0, 0.22, 8.6, 0.12, busMat, null, 0.015);
    block(cx, 0, 0.44, 0.44, 0.22, routerMat, null, 0.03); // mesh crosspoint switch
  }
  // Vertical spine feeding L3 cache banks
  block(3.55, 0, 0.28, 8.6, 0.14, busMat, null, 0.02);
  for (const rz of [-3.0, -1.0, 1.0, 3.0]) {
    block(3.55, rz, 0.44, 0.44, 0.22, routerMat, null, 0.03);
  }

  // 8 Detailed Compute Core Tiles (4 columns x 2 rows)
  // Each core tile has distinct micro-architectural sub-blocks:
  // private L2 SRAM bank, L1I/L1D banks, Front-End, Execution (ALU/FPU), Load/Store.
  const rowsZ = [-2.25, 2.25];
  let coreNum = 0;
  for (const rz of rowsZ) {
    const towardSpine = rz < 0 ? 1 : -1; // L2 cache sits closest to central mesh spine
    for (const cx of colsX) {
      coreNum++;
      const isTarget = coreNum === 6;

      // Core tile plinth
      const plinthMat = phys(isTarget ? 0x4b7ec9 : 0x263f6b, {
        metalness: 0.48,
        roughness: 0.34,
        clearcoat: 0.45,
        clearcoatRoughness: 0.22,
        emissive: isTarget ? ACCENT : 0x000000,
        emissiveIntensity: isTarget ? 0.25 : 0,
      });
      const plinth = block(cx, rz, 2.24, 3.25, isTarget ? 0.22 : 0.16, plinthMat, null, 0.035);

      // Sub-blocks inside the core tile
      const yBase = isTarget ? 0.22 : 0.16;
      const subH = isTarget ? 0.42 : 0.32;
      const em = isTarget ? ACCENT : 0x000000;
      const emI = isTarget ? 0.22 : 0;

      const makeSub = (dx, dz, w, d, color, tex = null, hMul = 1.0) => {
        const mat = phys(color, {
          map: tex || null,
          metalness: 0.44,
          roughness: 0.34,
          clearcoat: 0.48,
          clearcoatRoughness: 0.2,
          iridescence: 0.28,
          iridescenceIOR: 1.7,
          emissive: em,
          emissiveIntensity: emI,
        });
        const h = subH * hMul;
        const m = bevelBox(w, h, d, mat, 0.032);
        m.position.set(cx + dx, yBase + h / 2, rz + dz);
        g.add(m);
        if (isTarget) {
          m.userData.goTo = 'core';
          m.userData.emissiveScale = 0.34;
          clickables.push(m);
        }
        return m;
      };

      // Private L2 cache twin SRAM banks (closest to central mesh)
      makeSub(-0.52, towardSpine * 1.02, 0.96, 0.92, isTarget ? 0x3da8b5 : 0x2f8f9e, sramTealTex, 1.05);
      makeSub(0.52, towardSpine * 1.02, 0.96, 0.92, isTarget ? 0x3da8b5 : 0x2f8f9e, sramTealTex, 1.05);

      // Execution Engine (ALU/FPU + Register File) — center-left
      makeSub(-0.46, -towardSpine * 0.12, 1.08, 1.15, isTarget ? 0x5c96e6 : 0x487bd1, logicBlueTex, 1.15);
      // Load/Store + L1D cache — center-right
      makeSub(0.56, -towardSpine * 0.12, 0.86, 1.15, isTarget ? 0x4d84d4 : 0x3b6cb8, null, 0.95);

      // Front-End (Fetch / Decode / Branch Predictor) + L1I — outer edge
      makeSub(-0.34, -towardSpine * 1.12, 1.32, 0.68, isTarget ? 0x588fd9 : 0x4f74b5, null, 0.85);
      makeSub(0.68, -towardSpine * 1.12, 0.64, 0.68, isTarget ? 0x42b59b : 0x2d9c82, sramGreenTex, 0.9);

      if (isTarget) {
        plinth.userData.goTo = 'core';
        plinth.userData.emissiveScale = 0.42;
        clickables.push(plinth);
        // Subtle glowing cyan selection border framing the clickable core tile
        const frameMat = std(ACCENT, { emissive: ACCENT, emissiveIntensity: 1.05, roughness: 0.25 });
        const fN = box(2.36, 0.08, 0.07, frameMat); fN.position.set(cx, 0.24, rz - 1.66);
        const fS = box(2.36, 0.08, 0.07, frameMat); fS.position.set(cx, 0.24, rz + 1.66);
        const fW = box(0.07, 0.08, 3.38, frameMat); fW.position.set(cx - 1.16, 0.24, rz);
        const fE = box(0.07, 0.08, 3.38, frameMat); fE.position.set(cx + 1.16, 0.24, rz);
        g.add(fN, fS, fW, fE);
      }
    }
  }

  // Shared L3 Cache Banks (East side: 2 x 4 grid of discrete SRAM macro slices
  // with decoder spines — reads immediately like real cache macro arrays)
  const l3BaseMat = phys(0x164c37, { metalness: 0.42, roughness: 0.4, clearcoat: 0.35 });
  block(6.1, 0, 4.4, 8.2, 0.14, l3BaseMat, null, 0.03);
  const l3Cols = [5.05, 7.15];
  const l3Rows = [-3.0, -1.0, 1.0, 3.0];
  const l3Mat = phys(0x2ea372, {
    map: sramGreenTex, metalness: 0.4, roughness: 0.34,
    clearcoat: 0.48, clearcoatRoughness: 0.2, iridescence: 0.3, iridescenceIOR: 1.7,
  });
  const l3TagMat = phys(0x1d684d, { metalness: 0.5, roughness: 0.35 });
  const l3SubGeo = createBevelBoxGeo(1.86, 0.46, 0.74, 0.032);
  for (const lx of l3Cols) {
    for (const lz of l3Rows) {
      const subA = new THREE.Mesh(l3SubGeo, l3Mat);
      subA.position.set(lx, 0.37, lz - 0.44);
      const subB = new THREE.Mesh(l3SubGeo, l3Mat);
      subB.position.set(lx, 0.37, lz + 0.44);
      const tag = box(1.86, 0.32, 0.12, l3TagMat);
      tag.position.set(lx, 0.3, lz);
      g.add(subA, subB, tag);
    }
  }

  // West Perimeter: System Agent, Power Management Unit (PMU) & Clock PLLs
  block(-7.75, 0, 1.1, 8.2, 0.14, std(0x243147, { roughness: 0.48 }), null, 0.025);
  const saColors = [0x4c6282, 0x5c6e8c, 0x3d7080, 0x556480, 0x615585];
  for (let i = 0; i < 5; i++) {
    const sz = -3.2 + i * 1.6;
    block(-7.75, sz, 0.92, 1.32, 0.34, saColors[i], { metalness: 0.48, roughness: 0.35 }, 0.035);
  }

  // North Perimeter (z = -5.15): PCIe / High-Speed I/O & SerDes PHY Ring
  block(0, -5.12, 16.4, 1.48, 0.14, std(0x362752, { roughness: 0.48 }), null, 0.025);
  const phyMatA = phys(0x835cc2, { metalness: 0.48, roughness: 0.32, clearcoat: 0.45, iridescence: 0.25 });
  const phyMatB = phys(0x6947a3, { metalness: 0.5, roughness: 0.34, clearcoat: 0.45, iridescence: 0.25 });
  const phyGeo = createBevelBoxGeo(1.38, 0.38, 1.14, 0.038);
  for (let i = 0; i < 10; i++) {
    const px = -7.2 + i * 1.6;
    const m = new THREE.Mesh(phyGeo, i % 2 ? phyMatA : phyMatB);
    m.position.set(px, 0.33, -5.12);
    g.add(m);
  }

  // South Perimeter (z = +5.15): Dual-Channel DDR Memory Controller & PHY Ring
  block(0, 5.12, 16.4, 1.48, 0.14, std(0x21364c, { roughness: 0.48 }), null, 0.025);
  const mcMat = phys(0x4a739c, { metalness: 0.48, roughness: 0.32, clearcoat: 0.45 });
  const ddrPhyMat = phys(0x385a7d, { metalness: 0.52, roughness: 0.34, clearcoat: 0.42 });
  // Two Memory Controllers centered, flanked by DDR PHY lanes
  block(-2.2, 5.12, 3.4, 1.18, 0.42, mcMat, null, 0.04);
  block(2.2, 5.12, 3.4, 1.18, 0.42, mcMat, null, 0.04);
  const ddrPhyGeo = createBevelBoxGeo(1.05, 0.34, 1.14, 0.035);
  for (const px of [-7.2, -5.6, -4.4, 4.4, 5.6, 7.2]) {
    const m = new THREE.Mesh(ddrPhyGeo, ddrPhyMat);
    m.position.set(px, 0.31, 5.12);
    g.add(m);
  }

  // Perimeter I/O Bond-Pad Ring (InstancedMesh — gleaming gold contact pads along N/S edges)
  const padCoords = [];
  for (let x = -8.0; x <= 8.01; x += 0.5) {
    padCoords.push([x, -5.94]);
    padCoords.push([x, 5.94]);
  }
  const bPadGeo = createBevelBoxGeo(0.24, 0.08, 0.18, 0.015);
  const bPadMat = phys(0xe0bc54, { metalness: 0.95, roughness: 0.18, clearcoat: 0.3 });
  const bPads = new THREE.InstancedMesh(bPadGeo, bPadMat, padCoords.length);
  const dummy = new THREE.Object3D();
  padCoords.forEach(([px, pz], i) => {
    dummy.position.set(px, 0.06, pz);
    dummy.updateMatrix();
    bPads.setMatrixAt(i, dummy.matrix);
  });
  bPads.instanceMatrix.needsUpdate = true;
  g.add(bPads);

  labels.push({ text: 'CPU cores', pos: new THREE.Vector3(-2.6, 1.45, -0.2) });
  labels.push({ text: 'L3 cache banks', pos: new THREE.Vector3(6.1, 1.45, 0) });
  labels.push({ text: 'I/O & PHY ring', pos: new THREE.Vector3(2.8, 1.25, -5.12) });
  labels.push({ text: 'Memory I/O', pos: new THREE.Vector3(-1.8, 1.25, 5.12) });

  return { group: g, labels, clickables, update: null };
}

function buildCore() {
  const g = new THREE.Group();
  const labels = [];
  const clickables = [];

  const base = bevelBox(16, 0.4, 5, phys(0x182133, {
    roughness: 0.48, metalness: 0.35, clearcoat: 0.4,
    normalMap: SILICON_MICRO.normalMap, normalScale: new THREE.Vector2(0.12, 0.12),
  }), 0.05);
  base.position.y = -0.2;
  g.add(base);

  const units = [
    { name: 'Fetch / Decode', color: 0x4cc9f0 },
    { name: 'Scheduler', color: 0xf4a261 },
    { name: 'ALU', color: 0xe76f51 },
    { name: 'FPU', color: 0x9d4edd },
    { name: 'Load / Store', color: 0x2a9d8f },
    { name: 'Retire', color: 0xe9c46a },
  ];
  const xs = [-6.5, -3.9, -1.3, 1.3, 3.9, 6.5];
  units.forEach((u, i) => {
    const isDive = u.name === 'Load / Store';
    const m = bevelBox(2.0, 1.4, 2.2, phys(u.color, {
      metalness: 0.38, roughness: 0.32, clearcoat: 0.55, clearcoatRoughness: 0.18,
      emissive: isDive ? u.color : 0x000000, emissiveIntensity: isDive ? 0.18 : 0,
    }), 0.08);
    m.position.set(xs[i], 0.7, 0);
    if (isDive) {
      m.userData.goTo = 'cache';
      m.userData.emissiveScale = 0.35;
      clickables.push(m);
    }
    g.add(m);
    labels.push({ text: u.name, pos: new THREE.Vector3(xs[i], 2.1, 0) });
  });

  const wireMat = std(ACCENT, { emissive: ACCENT, emissiveIntensity: 0.6, roughness: 0.3 });
  for (let i = 0; i < xs.length - 1; i++) {
    const w = cylBetween(
      new THREE.Vector3(xs[i] + 1.0, 0.7, 0),
      new THREE.Vector3(xs[i + 1] - 1.0, 0.7, 0),
      0.06, wireMat
    );
    g.add(w);
  }

  const packetMat = std(0xffffff, { emissive: 0x99eeff, emissiveIntensity: 1.2 });
  const packets = [];
  for (let i = 0; i < 4; i++) {
    const p = sphere(0.16, packetMat);
    g.add(p);
    packets.push({ mesh: p, offset: i * 0.25, speed: 0.35 });
  }

  const update = (t) => {
    for (const pk of packets) {
      const prog = (t * pk.speed + pk.offset) % 1;
      pk.mesh.position.set(-6.5 + prog * 13, 0.7, 0);
    }
  };
  return { group: g, labels, clickables, update };
}

function buildCache() {
  const g = new THREE.Group();
  const labels = [];
  const clickables = [];

  function shell(size, color, opacity) {
    const grp = new THREE.Group();
    const geo = new THREE.BoxGeometry(size, size, size);
    const mesh = new THREE.Mesh(
      geo,
      new THREE.MeshPhysicalMaterial({
        color, transparent: true, opacity,
        roughness: 0.08, metalness: 0.05,
        clearcoat: 1.0, clearcoatRoughness: 0.06,
        ior: 1.5, reflectivity: 0.9,
        depthWrite: false,
      })
    );
    grp.add(mesh);
    const edges = new THREE.LineSegments(
      new THREE.EdgesGeometry(geo),
      new THREE.LineBasicMaterial({ color, transparent: true, opacity: Math.min(1, opacity + 0.48) })
    );
    grp.add(edges);
    return grp;
  }

  const core = bevelBox(1.4, 1.4, 1.4, phys(0xe9c46a, {
    metalness: 0.85, roughness: 0.28,
    roughnessMap: BRUSHED_METAL.roughnessMap,
    clearcoat: 0.5, emissive: 0xe9c46a, emissiveIntensity: 0.22,
  }), 0.08);
  core.userData.goTo = 'gates';
  core.userData.emissiveScale = 0.45;
  g.add(core);
  clickables.push(core);
  labels.push({ text: 'Core', pos: new THREE.Vector3(0, 1.2, 0) });

  const l1 = shell(3.2, ACCENT, 0.10);
  const l2 = shell(5.6, 0x4cc9f0, 0.07);
  const l3 = shell(8.6, 0x9d4edd, 0.05);
  [l1, l2, l3].forEach((s) => (s.rotation.y = Math.PI / 6));
  g.add(l1, l2, l3);

  labels.push({ text: 'L1 cache \u2014 smallest, fastest', pos: new THREE.Vector3(0, 2.0, 0) });
  labels.push({ text: 'L2 cache', pos: new THREE.Vector3(0, 3.2, 0) });
  labels.push({ text: 'L3 cache \u2014 largest, shared', pos: new THREE.Vector3(0, 4.8, 0) });

  return { group: g, labels, clickables, update: null };
}

function buildGates() {
  const g = new THREE.Group();
  const labels = [];
  const clickables = [];

  const base = bevelBox(14, 0.3, 7, phys(0x182133, {
    roughness: 0.48, metalness: 0.35, clearcoat: 0.4,
    normalMap: SILICON_MICRO.normalMap, normalScale: new THREE.Vector2(0.12, 0.12),
  }), 0.045);
  base.position.y = -0.15;
  g.add(base);

  function node(x, z, label, color) {
    const m = bevelBox(1.8, 1.0, 1.8, phys(color, {
      metalness: 0.38, roughness: 0.32, clearcoat: 0.55, clearcoatRoughness: 0.18,
    }), 0.08);
    m.position.set(x, 0.5, z);
    g.add(m);
    labels.push({ text: label, pos: new THREE.Vector3(x, 1.7, z) });
    return m;
  }

  const A = node(-5, -1.6, 'A', 0x4cc9f0);
  const B = node(-5, 1.6, 'B', 0x4cc9f0);
  const XOR = node(0, -1.6, 'XOR', 0xe76f51);
  const AND = node(0, 1.6, 'AND', 0x9d4edd);
  for (const gateNode of [XOR, AND]) {
    gateNode.userData.goTo = 'transistor';
    gateNode.userData.emissiveScale = 0.28;
    gateNode.material.emissive = new THREE.Color(gateNode === XOR ? 0xe76f51 : 0x9d4edd);
    gateNode.material.emissiveIntensity = 0.16;
    clickables.push(gateNode);
  }
  const Sum = node(5, -1.6, 'Sum', 0x2a9d8f);
  const Carry = node(5, 1.6, 'Carry', 0xf4a261);

  const wireMat = std(ACCENT, { emissive: ACCENT, emissiveIntensity: 0.5, roughness: 0.3 });
  const wires = [];
  function wire(from, to) {
    const a = new THREE.Vector3(from.position.x, 0.5, from.position.z);
    const b = new THREE.Vector3(to.position.x, 0.5, to.position.z);
    g.add(cylBetween(a, b, 0.05, wireMat));
    wires.push({ a, b });
  }
  wire(A, XOR); wire(B, XOR); wire(A, AND); wire(B, AND);
  wire(XOR, Sum); wire(AND, Carry);

  const dotMat = std(0xffffff, { emissive: 0xffffff, emissiveIntensity: 1.5 });
  const dots = [];
  wires.forEach((w, i) => {
    const d = sphere(0.12, dotMat);
    g.add(d);
    dots.push({ mesh: d, wire: w, offset: i * 0.17, speed: 0.4 });
  });

  const update = (t) => {
    for (const d of dots) {
      const prog = (t * d.speed + d.offset) % 1;
      d.mesh.position.lerpVectors(d.wire.a, d.wire.b, prog);
      d.mesh.position.y = 0.5;
    }
  };
  return { group: g, labels, clickables, update };
}

function buildTransistor() {
  const g = new THREE.Group();
  const labels = [];
  const clickables = [];

  // Bulk crystalline silicon wafer substrate (y: -1.75 .. 0.0) with true deep
  // recessed Source (z: -3.65..-1.35) & Drain (z: +1.35..+3.65) trenches carved
  // cleanly into the top surface (recessed down to y = -0.68).
  const subMat = phys(0x445468, {
    roughness: 0.46, metalness: 0.30,
    clearcoat: 0.25, clearcoatRoughness: 0.30,
    normalMap: SILICON_MICRO.normalMap, normalScale: new THREE.Vector2(0.16, 0.16),
  });
  const subBottom = box(14.0, 1.07, 9.0, subMat);
  subBottom.position.set(0, -1.215, 0); // y: -1.75 .. -0.68
  g.add(subBottom);

  function subDeck(x, z, w, d) {
    const m = box(w, 0.68, d, subMat);
    m.position.set(x, -0.34, z); // y: -0.68 .. 0.0
    g.add(m);
  }
  // Left & right full-length substrate shoulders outside x = +/-2.55
  subDeck(-4.775, 0, 4.45, 9.0);
  subDeck(4.775, 0, 4.45, 9.0);
  // Central channel body between the Source & Drain recessed trenches
  subDeck(0, 0, 5.10, 2.70); // z: -1.35 .. +1.35
  // Outer rear & front substrate rims beyond z = +/-3.65
  subDeck(0, -4.075, 5.10, 0.85);
  subDeck(0, 4.075, 5.10, 0.85);

  // Shallow Trench Isolation (STI) oxide bed flush on the central channel deck
  const stiMat = phys(0x283e56, { roughness: 0.34, metalness: 0.14, clearcoat: 0.55, clearcoatRoughness: 0.20 });
  const sti = box(5.10, 0.04, 2.70, stiMat);
  sti.position.set(0, 0.02, 0); // y: 0.0 .. 0.04
  g.add(sti);
  labels.push({ text: 'Substrate', pos: new THREE.Vector3(5.0, 0.35, 3.2) });

  // Recessed epitaxial Source & Drain doped pockets seated INSIDE the carved
  // substrate trenches (top recessed to y = -0.16 so all 4 vertical substrate
  // trench walls stay deeply visible — zero raised bumps!).
  const srcMat = phys(0x1b968a, {
    metalness: 0.24, roughness: 0.50, clearcoat: 0.32, clearcoatRoughness: 0.28,
    normalMap: SILICON_MICRO.normalMap, normalScale: new THREE.Vector2(0.14, 0.14),
  });
  const drnMat = phys(0xc95438, {
    metalness: 0.24, roughness: 0.50, clearcoat: 0.32, clearcoatRoughness: 0.28,
    normalMap: SILICON_MICRO.normalMap, normalScale: new THREE.Vector2(0.14, 0.14),
  });
  const srcPocket = box(5.08, 0.52, 2.28, srcMat);
  srcPocket.position.set(0, -0.42, -2.50); // y: -0.68 .. -0.16
  g.add(srcPocket);
  const drnPocket = box(5.08, 0.52, 2.28, drnMat);
  drnPocket.position.set(0, -0.42, 2.50);  // y: -0.68 .. -0.16
  g.add(drnPocket);

  // Three thin, high-aspect-ratio (12:1) crystalline silicon fins built as an
  // exact stepped YZ profile so each fin meets the central STI deck (y = 0.04)
  // and drops cleanly down onto the recessed S/D pockets (y = -0.16) with ZERO
  // gap and ZERO substrate interpenetration.
  const finXs = [-1.65, 0, 1.65];
  const finW = 0.20;
  const finHalf = finW / 2;
  const finTop = 2.38;
  const finEndZ = 3.20;
  const trenchZ = 1.35;

  const finProfile = new THREE.Shape();
  // Drawn in YZ plane (shape X = world Z, shape Y = world Y), then rotated +90 deg Y
  finProfile.moveTo(-finEndZ, -0.16);
  finProfile.lineTo(-trenchZ, -0.16);
  finProfile.lineTo(-trenchZ, 0.04);
  finProfile.lineTo(trenchZ, 0.04);
  finProfile.lineTo(trenchZ, -0.16);
  finProfile.lineTo(finEndZ, -0.16);
  finProfile.lineTo(finEndZ, finTop);
  finProfile.lineTo(-finEndZ, finTop);
  finProfile.closePath();

  const finGeo = new THREE.ExtrudeGeometry(finProfile, { depth: finW, bevelEnabled: false });
  finGeo.translate(0, 0, -finHalf);
  finGeo.rotateY(-Math.PI / 2); // maps shape-X -> +world Z, extrude-Z -> +world X
  const finMat = phys(0x98aec4, {
    metalness: 0.62, roughness: 0.24,
    clearcoat: 0.58, clearcoatRoughness: 0.14,
    iridescence: 0.40, iridescenceIOR: 1.85, iridescenceThicknessRange: [180, 420],
  });
  for (const fx of finXs) {
    const fin = new THREE.Mesh(finGeo, finMat);
    fin.position.set(fx, 0, 0);
    fin.userData.goTo = 'atoms';
    g.add(fin);
    clickables.push(fin);
  }
  labels.push({ text: 'Fin (channel)', pos: new THREE.Vector3(-1.65, 2.85, 2.25) });

  // Subtle recessed epitaxial merge collars seated cleanly INSIDE the recessed
  // S/D trench (y = -0.16 .. -0.02, completely below the y = 0 wafer rim!)
  const epiGeo = createBevelBoxGeo(0.46, 0.14, 1.82, 0.03);
  for (const fx of finXs) {
    const epiS = new THREE.Mesh(epiGeo, srcMat);
    epiS.position.set(fx, -0.09, -2.30);
    g.add(epiS);
    const epiD = new THREE.Mesh(epiGeo, drnMat);
    epiD.position.set(fx, -0.09, 2.30);
    g.add(epiD);
  }
  labels.push({ text: 'Source', pos: new THREE.Vector3(3.15, 0.35, -2.50) });
  labels.push({ text: 'Drain', pos: new THREE.Vector3(3.15, 0.35, 2.50) });

  // Conformal High-k Gate Dielectric (HfO2 liner) wrapping all THREE exposed
  // faces (left, top, right) of every silicon fin and bridging the STI valleys.
  // Extends 0.24 units beyond the metal gate on both +Z and -Z faces so the
  // 3-sided conformal U-sheath around every fin is immediately unmistakable.
  const stiTop = 0.04;
  const oxT = 0.085;
  const eps = 0.005;
  const oxInHalf = finHalf + eps;
  const oxInTop = finTop + eps;
  const oxOutHalf = oxInHalf + oxT;
  const oxOutTop = oxInTop + oxT;
  const oxFloorTop = stiTop + oxT;

  const oxShape = new THREE.Shape();
  oxShape.moveTo(-2.45, stiTop);
  for (const fx of finXs) {
    oxShape.lineTo(fx - oxInHalf, stiTop);
    oxShape.lineTo(fx - oxInHalf, oxInTop);
    oxShape.lineTo(fx + oxInHalf, oxInTop);
    oxShape.lineTo(fx + oxInHalf, stiTop);
  }
  oxShape.lineTo(2.45, stiTop);
  oxShape.lineTo(2.45, oxFloorTop);
  for (let i = finXs.length - 1; i >= 0; i--) {
    const fx = finXs[i];
    oxShape.lineTo(fx + oxOutHalf, oxFloorTop);
    oxShape.lineTo(fx + oxOutHalf, oxOutTop);
    oxShape.lineTo(fx - oxOutHalf, oxOutTop);
    oxShape.lineTo(fx - oxOutHalf, oxFloorTop);
  }
  oxShape.lineTo(-2.45, oxFloorTop);
  oxShape.closePath();

  const oxLen = 2.04;
  const oxGeo = new THREE.ExtrudeGeometry(oxShape, { depth: oxLen, bevelEnabled: false });
  oxGeo.translate(0, 0, -oxLen / 2);
  const oxMat = new THREE.MeshPhysicalMaterial({
    color: 0x4cc8ff,
    transparent: true,
    opacity: 0.58,
    roughness: 0.14,
    metalness: 0.05,
    clearcoat: 0.8,
    clearcoatRoughness: 0.08,
    ior: 2.0,
    reflectivity: 0.85,
    depthWrite: false,
  });
  g.add(new THREE.Mesh(oxGeo, oxMat));
  const oxEdges = new THREE.LineSegments(
    new THREE.EdgesGeometry(oxGeo, 35),
    new THREE.LineBasicMaterial({ color: 0x9ae8ff, transparent: true, opacity: 0.65 })
  );
  g.add(oxEdges);
  labels.push({ text: 'Gate oxide', pos: new THREE.Vector3(2.25, 1.95, 1.12) });

  // True Conformal Replacement Metal Gate (RMG): sleek 0.17-thick brushed
  // tungsten/TiN shell tightly wrapping left, top, and right of all three fins
  // and bridging across the valleys cleanly so the tri-gate wrap reads
  // unmistakably from every angle without chunky towers or white blowout.
  const gFloor = oxFloorTop + eps;
  const gInHalf = oxOutHalf + eps;
  const gInTop = oxOutTop + eps;
  const rmgT = 0.17;
  const gOutHalf = gInHalf + rmgT;
  const gOutTop = gInTop + rmgT;
  const gValleyTop = gFloor + rmgT;

  const gateShape = new THREE.Shape();
  gateShape.moveTo(-2.50, gFloor);
  for (const fx of finXs) {
    gateShape.lineTo(fx - gInHalf, gFloor);
    gateShape.lineTo(fx - gInHalf, gInTop);
    gateShape.lineTo(fx + gInHalf, gInTop);
    gateShape.lineTo(fx + gInHalf, gFloor);
  }
  gateShape.lineTo(2.50, gFloor);
  gateShape.lineTo(2.50, gValleyTop);
  for (let i = finXs.length - 1; i >= 0; i--) {
    const fx = finXs[i];
    gateShape.lineTo(fx + gOutHalf, gValleyTop);
    gateShape.lineTo(fx + gOutHalf, gOutTop);
    gateShape.lineTo(fx - gOutHalf, gOutTop);
    gateShape.lineTo(fx - gOutHalf, gValleyTop);
  }
  gateShape.lineTo(-2.50, gValleyTop);
  gateShape.closePath();

  const gateLen = 1.56;
  const gateGeo = new THREE.ExtrudeGeometry(gateShape, { depth: gateLen, bevelEnabled: false });
  gateGeo.translate(0, 0, -gateLen / 2);
  const gateMat = phys(0x7c8a9e, {
    metalness: 0.84, roughness: 0.48,
    anisotropy: 0.72, anisotropyRotation: 0,
    roughnessMap: BRUSHED_METAL.roughnessMap, normalMap: BRUSHED_METAL.normalMap,
    normalScale: new THREE.Vector2(0.26, 0.26),
    emissive: ACCENT, emissiveIntensity: 0.04,
  });
  g.add(new THREE.Mesh(gateGeo, gateMat));
  // Subtle crisp rim edges on the conformal RMG shell so all 3 fin wraps pop cleanly
  const gateEdges = new THREE.LineSegments(
    new THREE.EdgesGeometry(gateGeo, 35),
    new THREE.LineBasicMaterial({ color: 0xb8c8dc, transparent: true, opacity: 0.32 })
  );
  g.add(gateEdges);

  // Sleek Gate Contact Via on the far-right landing flange (x = +2.36) kept low
  // so it never occludes the conformal oxide/gate profile of Fin 3.
  const gateViaMat = phys(0x8896aa, {
    metalness: 0.86, roughness: 0.42, anisotropy: 0.6,
    roughnessMap: BRUSHED_METAL.roughnessMap,
  });
  const gateVia = cyl(0.14, 0.14, 0.78, gateViaMat, 18);
  gateVia.position.set(2.34, gValleyTop + 0.39, -0.35);
  const gatePad = bevelBox(0.38, 0.10, 0.38, gateViaMat, 0.02);
  gatePad.position.set(2.34, gValleyTop + 0.80, -0.35);
  g.add(gateVia, gatePad);
  labels.push({ text: 'Gate', pos: new THREE.Vector3(0, 3.25, 0) });

  // Brushed Copper M0 local trench contacts seated cleanly inside the recessed
  // S/D pockets flush against the outer fin tips (z = +/-3.36) — tuned metallic
  // roughness so there is zero white specular blowout on the horizontal bar.
  const cuMat = phys(0x9e5826, {
    metalness: 0.80, roughness: 0.52,
    anisotropy: 0.68, anisotropyRotation: Math.PI / 2,
    roughnessMap: BRUSHED_METAL.roughnessMap, normalMap: BRUSHED_METAL.normalMap,
    normalScale: new THREE.Vector2(0.24, 0.24),
  });
  for (const cz of [-3.36, 3.36]) {
    const bar = bevelBox(4.30, 0.32, 0.30, cuMat, 0.03);
    bar.position.set(0, 0.0, cz); // y: -0.16 .. +0.16
    g.add(bar);
    const via = cyl(0.17, 0.17, 1.22, cuMat, 20);
    via.position.set(2.00, 0.77, cz);
    g.add(via);
    const pad = bevelBox(0.50, 0.12, 0.50, cuMat, 0.025);
    pad.position.set(2.00, 1.42, cz);
    g.add(pad);
  }
  labels.push({ text: 'Contact', pos: new THREE.Vector3(2.45, 1.90, -3.36) });

  // Stylized charge carriers streaming along the 3 fin channels.
  const electronMat = std(0x8df6ff, { emissive: ACCENT, emissiveIntensity: 2.1, roughness: 0.25 });
  const electrons = [];
  for (const fx of finXs) {
    for (let i = 0; i < 4; i++) {
      const e = sphere(0.085, electronMat, 10);
      e.position.set(fx, finTop + 0.14, 0);
      g.add(e);
      electrons.push({ mesh: e, offset: i * 0.25 + (fx + 1.65) * 0.08 });
    }
  }

  const update = (t) => {
    gateMat.emissiveIntensity = 0.04 + 0.05 * Math.sin(t * 2.5);
    for (const e of electrons) {
      const prog = (t * 0.34 + e.offset) % 1;
      const z = -3.15 + prog * 6.30;
      e.mesh.position.z = z;
      const gateArch = Math.abs(z) < 1.22 ? Math.pow(Math.cos((z / 1.22) * (Math.PI / 2)), 1.6) : 0;
      e.mesh.position.y = (finTop + 0.14) + gateArch * 0.34;
    }
  };
  return { group: g, labels, clickables, update };
}

function buildAtoms() {
  const g = new THREE.Group();
  const labels = [];
  const clickables = [];

  const N = 4;
  const spacing = 2.4;
  const R = 0.55;
  const off = ((N - 1) * spacing) / 2;

  const atomGeo = new THREE.SphereGeometry(R, 28, 28);
  const atomMat = phys(0xa8b8cc, {
    metalness: 0.72, roughness: 0.18,
    clearcoat: 0.95, clearcoatRoughness: 0.08,
    iridescence: 0.25, iridescenceIOR: 1.7,
  });
  const dopantMat = phys(0xf4a261, {
    metalness: 0.45, roughness: 0.22, clearcoat: 0.9,
    emissive: 0xf4a261, emissiveIntensity: 1.5,
  });
  const bondMat = phys(0x74859c, { metalness: 0.65, roughness: 0.32 });

  const idx = (i, j, k) => i * N * N + j * N + k;
  const pos = [];
  for (let i = 0; i < N; i++)
    for (let j = 0; j < N; j++)
      for (let k = 0; k < N; k++)
        pos.push(new THREE.Vector3(i * spacing - off, j * spacing - off, k * spacing - off));

  const atomMeshes = [];
  for (let i = 0; i < N; i++)
    for (let j = 0; j < N; j++)
      for (let k = 0; k < N; k++) {
        const isDopant = i === 1 && j === 1 && k === 1;
        const m = new THREE.Mesh(atomGeo, isDopant ? dopantMat : atomMat);
        m.position.copy(pos[idx(i, j, k)]);
        g.add(m);
        atomMeshes.push({ mesh: m, base: pos[idx(i, j, k)].clone(), phase: (i * 7 + j * 13 + k * 29) * 0.61 });
      }

  for (let i = 0; i < N; i++)
    for (let j = 0; j < N; j++)
      for (let k = 0; k < N; k++) {
        if (i < N - 1) g.add(cylBetween(pos[idx(i, j, k)], pos[idx(i + 1, j, k)], 0.09, bondMat));
        if (j < N - 1) g.add(cylBetween(pos[idx(i, j, k)], pos[idx(i, j + 1, k)], 0.09, bondMat));
        if (k < N - 1) g.add(cylBetween(pos[idx(i, j, k)], pos[idx(i, j, k + 1)], 0.09, bondMat));
      }

  labels.push({ text: 'Silicon atom', pos: new THREE.Vector3(-off, off + 1.4, -off) });
  labels.push({ text: 'Dopant atom', pos: new THREE.Vector3(spacing - off, spacing - off + 1.4, spacing - off) });

  // Thermal vibration — atoms never sit still above absolute zero.
  const update = (t) => {
    for (const a of atomMeshes) {
      a.mesh.position.set(
        a.base.x + Math.sin(t * 2.1 + a.phase) * 0.045,
        a.base.y + Math.sin(t * 1.7 + a.phase * 1.3) * 0.045,
        a.base.z + Math.sin(t * 2.6 + a.phase * 0.7) * 0.045
      );
    }
  };
  return { group: g, labels, clickables, update };
}

// ---------------------------------------------------------------------------
// Level definitions (order matters - it is the dive sequence)
// ---------------------------------------------------------------------------
const LEVEL_DEFS = [
  {
    id: 'board', name: 'The Motherboard', build: buildBoard, shadowExtent: 18,
    cam: { pos: [-1.4, 21.8, 31.8], target: [-1.4, 0, 0.2] },
    diveTarget: [-0.8, 1.0, -1.2], diveInDist: 12.0, diveOutDist: null, minDist: 8.5, maxDist: 65,
  },
  {
    id: 'package', name: 'The CPU Package', build: buildPackage, shadowExtent: 9,
    cam: { pos: [0, 9.8, 14.8], target: [0, -0.25, 0] },
    diveTarget: [0, 0.35, 0], diveInDist: 6.2, diveOutDist: 28.5, minDist: 4.2, maxDist: 34,
  },
  {
    id: 'die', name: 'The Silicon Die', build: buildDie, shadowExtent: 12,
    cam: { pos: [0, 11.4, 16.5], target: [0, 0, 0] },
    diveTarget: [-3.2, 0.4, 2.25], diveInDist: 6.8, diveOutDist: 31.5, minDist: 4.8, maxDist: 38,
  },
  {
    id: 'core', name: 'Inside a Core', build: buildCore, shadowExtent: 10,
    cam: { pos: [0, 10.6, 15.5], target: [0, 0.7, 0] },
    diveTarget: [3.9, 0.7, 0], diveInDist: 6.4, diveOutDist: 29.0, minDist: 4.4, maxDist: 35,
  },
  {
    id: 'cache', name: 'The Cache Hierarchy', build: buildCache, shadowExtent: 8,
    cam: { pos: [0, 9.6, 14.2], target: [0, 1.0, 0] },
    diveTarget: [0, 0, 0], diveInDist: 5.8, diveOutDist: 27.5, minDist: 4.0, maxDist: 33,
  },
  {
    id: 'gates', name: 'Logic Gates', build: buildGates, shadowExtent: 9,
    cam: { pos: [0, 9.0, 13.2], target: [0, 0.5, 0] },
    diveTarget: [0, 0.5, -1.6], diveInDist: 5.6, diveOutDist: 26.0, minDist: 3.8, maxDist: 31,
  },
  {
    id: 'transistor', name: 'A Single Transistor', build: buildTransistor, shadowExtent: 8.5,
    cam: { pos: [8.2, 5.8, 10.2], target: [0, 1.1, 0] },
    diveTarget: [0, 1.4, 0], diveInDist: 4.8, diveOutDist: 23.0, minDist: 3.2, maxDist: 28,
  },
  {
    id: 'atoms', name: 'The Silicon Lattice', build: buildAtoms, shadowExtent: 8,
    cam: { pos: [9, 7, 11], target: [0, 0, 0] },
    diveTarget: [0, 0, 0], diveInDist: null, diveOutDist: 26.0, minDist: 3.2, maxDist: 32,
  },
];

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------
let currentIndex = -1;
let currentLevel = null;
let depth = 'simple';
let camTween = null;
let transitioning = false;
let scaleTransition = null;
let touring = false;
let tourTimer = null;
let lastWheelDir = 0;
let lastWheelTime = 0;
let zoomDiveCooldownUntil = 0;
let zoomHintActive = false;
const typeTimers = new Set();

// ---------------------------------------------------------------------------
// Labels (3D -> 2D projection)
// ---------------------------------------------------------------------------
const activeLabels = [];
function clearLabels() {
  for (const l of activeLabels) l.el.remove();
  activeLabels.length = 0;
}
function addLabel(text, pos) {
  const el = document.createElement('div');
  el.className = 'label3d';
  el.textContent = text;
  labelContainer.appendChild(el);
  activeLabels.push({ el, pos });
}
const _fwd = new THREE.Vector3();
const _to = new THREE.Vector3();
function updateLabels() {
  camera.getWorldDirection(_fwd);
  const w = window.innerWidth;
  const h = window.innerHeight;
  for (const l of activeLabels) {
    _to.copy(l.pos).sub(camera.position);
    if (_to.dot(_fwd) <= 0) { l.el.style.opacity = '0'; continue; }
    const v = l.pos.clone().project(camera);
    l.el.style.opacity = '1';
    l.el.style.left = ((v.x * 0.5 + 0.5) * w) + 'px';
    l.el.style.top = ((-v.y * 0.5 + 0.5) * h) + 'px';
  }
}

// ---------------------------------------------------------------------------
// Level navigation
// ---------------------------------------------------------------------------
function disposeGroup(group) {
  const geos = new Set();
  const mats = new Set();
  const texs = new Set();
  group.traverse((o) => {
    if (o.geometry) geos.add(o.geometry);
    if (o.material) {
      const list = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of list) {
        if (!m) continue;
        mats.add(m);
        for (const k of ['map', 'roughnessMap', 'metalnessMap', 'bumpMap', 'normalMap', 'aoMap', 'emissiveMap']) {
          if (m[k] && !(m[k].userData && m[k].userData.shared)) texs.add(m[k]);
        }
      }
    }
  });
  texs.forEach((t) => t.dispose());
  mats.forEach((m) => m.dispose());
  geos.forEach((g) => g.dispose());
}

function setCameraForLevel(def, dir = 'in', preservedViewDir = null) {
  const defaultPos = new THREE.Vector3(...def.cam.pos);
  const toTarget = new THREE.Vector3(...def.cam.target);
  const defaultOffset = defaultPos.clone().sub(toTarget);
  const baseDist = defaultOffset.length();

  // Preserve the exact viewing angle (plane tilt & azimuth) across scale dives
  // so zooming from Board -> Package -> Die -> ... keeps the horizontal plane
  // completely continuous with zero jarring camera angle snap.
  let viewDir;
  if (preservedViewDir) {
    viewDir = preservedViewDir.clone().normalize();
    // Only prevent spawning underneath the substrate floor when diving into top-down scenes
    if (def.id !== 'atoms' && def.id !== 'cache' && viewDir.y < 0.22) {
      viewDir.y = 0.34;
      viewDir.normalize();
    }
  } else {
    viewDir = defaultOffset.clone().normalize();
  }

  const toPos = toTarget.clone().addScaledVector(viewDir, baseDist);
  let fromPos;
  let fromTarget;
  if (dir === 'out') {
    fromTarget = new THREE.Vector3(...(def.diveTarget || def.cam.target));
    fromPos = fromTarget.clone().addScaledVector(viewDir, baseDist * 0.46);
  } else {
    fromTarget = toTarget.clone();
    fromPos = toTarget.clone().addScaledVector(viewDir, baseDist * 1.56);
  }

  camera.position.copy(fromPos);
  controls.target.copy(fromTarget);
  controls.minDistance = def.minDist || 2;
  controls.maxDistance = def.maxDist || 90;
  camTween = {
    fromPos: fromPos.clone(),
    toPos,
    fromTarget: fromTarget.clone(),
    toTarget,
    t0: performance.now(),
    dur: 680,
    ease: 'out',
  };
  controls.autoRotate = def.id === 'atoms';
}

function updateLevelUI() {
  levelNameEl.textContent = LEVEL_DEFS[currentIndex].name;
  [...levelDotsEl.children].forEach((d, i) => d.classList.toggle('active', i === currentIndex));
  btnPrev.disabled = currentIndex === 0;
  btnNext.disabled = currentIndex === LEVEL_DEFS.length - 1;
}

function mountLevel(index, dir, preservedViewDir) {
  const def = LEVEL_DEFS[index];
  if (currentLevel) {
    scene.remove(currentLevel.group);
    disposeGroup(currentLevel.group);
  }
  clearLabels();
  clearTypeTimers();
  guideLog.innerHTML = '';

  const built = def.build();
  const ext = def.shadowExtent || 18;
  key.shadow.camera.left = -ext;
  key.shadow.camera.right = ext;
  key.shadow.camera.top = ext;
  key.shadow.camera.bottom = -ext;
  key.shadow.camera.updateProjectionMatrix();

  // Enable shadows on opaque meshes only — transparent shells (cache,
  // gate oxide) would cast solid-looking shadows.
  built.group.traverse((o) => {
    if (!o.isMesh) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    const transparent = mats.some((m) => m && m.transparent);
    o.castShadow = !transparent;
    o.receiveShadow = !transparent;
  });
  scene.add(built.group);
  currentLevel = built;
  currentIndex = index;
  (built.labels || []).forEach((l) => addLabel(l.text, l.pos));
  setCameraForLevel(def, dir, preservedViewDir);
  updateLevelUI();

  narrateCurrent();
  if (touring) scheduleTour();
}

function goToLevel(index, dir = null) {
  index = Math.max(0, Math.min(LEVEL_DEFS.length - 1, index));
  if (transitioning) return;

  // Initial boot (no outgoing scene yet): mount immediately with smooth glide-in
  if (!currentLevel || currentIndex < 0) {
    mountLevel(index, 'in', null);
    return;
  }

  const prevIndex = currentIndex;
  const prevDef = LEVEL_DEFS[prevIndex];
  if (!dir) {
    dir = index > prevIndex ? 'in' : index < prevIndex ? 'out' : 'jump';
  }
  const isAdjacent = Math.abs(index - prevIndex) === 1;

  transitioning = true;
  zoomDiveCooldownUntil = performance.now() + 920;

  if (zoomHintActive) {
    hintEl.classList.add('hidden');
    hintEl.classList.remove('dive-prompt');
    zoomHintActive = false;
  }

  // Capture the user's exact viewing ray (plane angle) so the incoming scene
  // matches the exact same plane tilt & azimuth during seamless zoom dives.
  const viewDir = camera.position.clone().sub(controls.target).normalize();
  const startPos = camera.position.clone();
  const startTarget = controls.target.clone();
  const divePt = new THREE.Vector3(...(prevDef.diveTarget || prevDef.cam.target));

  // Pre-swap optical rush along the SAME viewing ray (zero angle jump!)
  if (dir === 'in') {
    const startDist = startPos.distanceTo(startTarget);
    const endDist = Math.max(2.0, startDist * 0.44);
    const endPos = divePt.clone().addScaledVector(viewDir, endDist);
    camTween = { fromPos: startPos, toPos: endPos, fromTarget: startTarget, toTarget: divePt, t0: performance.now(), dur: 210, ease: 'in' };
  } else {
    const startDist = startPos.distanceTo(startTarget);
    const endPos = startTarget.clone().addScaledVector(viewDir, startDist * 1.42);
    camTween = { fromPos: startPos, toPos: endPos, fromTarget: startTarget, toTarget: startTarget.clone(), t0: performance.now(), dur: 210, ease: 'in' };
  }

  // Drive the optical cross-zoom inside animate() — zero black blackout curtain!
  scaleTransition = {
    phase: 'rush',
    t0: performance.now(),
    rushDur: 210,
    dissolveDur: 400,
    targetIndex: index,
    dir,
    divePt,
    // Keep exact viewing angle for adjacent dives & scroll transitions;
    // reset to default angle only when hitting Board Reset from deep inside
    preservedViewDir: isAdjacent ? viewDir : null,
  };
}

// ---------------------------------------------------------------------------
// AI guide (narration + Q&A) via the local backend
// ---------------------------------------------------------------------------
function clearTypeTimers() {
  typeTimers.forEach(clearInterval);
  typeTimers.clear();
}
function typewriter(txtEl, text) {
  txtEl.textContent = '';
  let i = 0;
  const id = setInterval(() => {
    i += 2;
    txtEl.textContent = text.slice(0, i);
    guideLog.scrollTop = guideLog.scrollHeight;
    if (i >= text.length) { clearInterval(id); typeTimers.delete(id); }
  }, 14);
  typeTimers.add(id);
}
function addMsg(cls, who) {
  const d = document.createElement('div');
  d.className = 'msg ' + cls;
  if (who) {
    const w = document.createElement('span');
    w.className = 'who';
    w.textContent = who;
    d.appendChild(w);
  }
  const txt = document.createElement('span');
  txt.className = 'txt';
  d.appendChild(txt);
  guideLog.appendChild(d);
  guideLog.scrollTop = guideLog.scrollHeight;
  return { root: d, txt };
}

// Built-in offline educator scripts (used seamlessly if the local LLM or
// FastAPI backend is unavailable, e.g. static hosting / GitHub Pages).
const OFFLINE_NARRATIONS = {
  board: {
    simple:
      'Think of this motherboard as the city grid of your computer. The silver square at the center is the CPU—the city hall where decisions happen—connected by copper highways to the tall RAM slots on the right, the graphics and storage slots below, and the power regulators surrounding it. Scroll deeply into the CPU or click it to lift the lid and go inside.',
    deep:
      'This ATX PCB integrates the LGA CPU socket, a 13-phase VRM with ferrite chokes and heatpipe-linked heatsinks, four dual-channel DDR5 DIMM slots with length-matched serpentine routing, PCIe 5.0 x16 and M.2 NVMe lanes directly off the CPU, and a DMI-linked PCH chipset handling SATA and peripheral I/O. Controlled-impedance copper differential pairs and ground pours keep multi-gigahertz signals clean across the board.',
  },
  package: {
    simple:
      'We have lifted off the metal heat spreader to reveal the bare CPU package. That dark, mirror-like square in the center is the actual silicon chip where all the thinking happens; the green multi-layer board underneath fans out hundreds of microscopic connections to the gleaming gold contact balls below so the tiny chip can plug into the motherboard.',
    deep:
      'This delidded flip-chip BGA package bonds the monolithic silicon die face-down via C4 micro-bumps and epoxy underfill onto a high-density organic build-up substrate. Radial escape routing fans power and high-speed I/O down to the 180-ball gold BGA array underneath, while perimeter and underside cavity MLCC decoupling capacitors suppress high-frequency di/dt rail droop.',
  },
  die: {
    simple:
      'Seen up close, the silicon die looks like a dense metropolis carved into a fingernail-sized crystal. The glowing blue neighborhoods on the left are individual CPU cores that run programs in parallel, the emerald blocks on the right are huge pools of shared high-speed memory, and the outer ring handles traffic to RAM and external devices.',
    deep:
      'This multi-core floorplan partitions the die into eight compute tiles—each containing front-end, out-of-order execution, load/store, and private L1/L2 SRAM macros—linked by a coherent mesh fabric with crosspoint routers. Eight banked L3 SRAM slices occupy the eastern region, while PCIe/SerDes PHYs, dual-channel DDR memory controllers, and a perimeter bond-pad ring line the die edges inside the guard seal ring.',
  },
  core: {
    simple:
      'Inside a single CPU core, instructions move through an assembly line billions of times every second. Fetch and Decode read each command, the Scheduler lines up work that can run immediately, the ALU and FPU crunch whole numbers and decimals, Load/Store fetches data from memory, and Retire commits the finished result in order.',
    deep:
      'A modern superscalar out-of-order core pipelines front-end instruction fetch and micro-op decode into a rename and issue scheduler that dispatches independent micro-ops across integer ALU, vector/floating-point FPU, and load/store execution ports simultaneously. Speculative results buffer in the reorder buffer until the retire stage commits architectural state cleanly in program order.',
  },
  cache: {
    simple:
      'Fetching data from main RAM feels like walking across town for a book, so the processor keeps tiny, ultra-fast desks right beside the core. L1 cache is the smallest and quickest—checked in a few clock ticks—followed by a roomier L2, and finally a huge L3 shared across all cores so they rarely have to wait on main memory.',
    deep:
      'The cache hierarchy bridges the processor-memory latency gap through spatial and temporal locality: private low-latency L1 instruction and data SRAM sit cycles away from execution units, backed by a larger unified L2 per core and a multi-megabyte shared L3 slice array. Hardware prefetchers and MESI-family coherence protocols keep cached lines consistent across cores.',
  },
  gates: {
    simple:
      'Every video game, spreadsheet, and AI model ultimately boils down to tiny yes-or-no switches called logic gates. Here two binary inputs, A and B, flow into an XOR gate and an AND gate to form a half-adder—producing a Sum and a Carry bit. Wire millions of these simple truth tables together and you can add, multiply, and compute anything.',
    deep:
      'Combinational logic gates synthesize Boolean algebra directly in CMOS circuits. This half-adder computes Sum = A XOR B and Carry = A AND B; cascading full-adders with carry-lookahead trees yields 64-bit integer ALUs, while combining combinational logic with clocked flip-flops creates the sequential state machines that govern the entire processor.',
  },
  transistor: {
    simple:
      'This is a single FinFET transistor—one microscopic valve out of billions on the chip. A razor-thin fin of silicon rises from the wafer while a metal gate wraps over all three sides like a clamp, separated by a hair-thin glass-like insulating oxide. Applying a tiny voltage to the gate lets electrons surge from Source to Drain—turning a 0 into a 1.',
    deep:
      'In a tri-gate FinFET, wrapping the replacement metal gate and conformal high-k gate dielectric around three sides of a high-aspect-ratio silicon fin maximizes electrostatic channel control and suppresses short-channel drain-induced barrier lowering. Epitaxial doped source and drain pockets recessed into the bulk substrate minimize contact resistance beneath the M0 copper interconnects.',
  },
  atoms: {
    simple:
      'Zooming in to the atomic scale reveals why silicon runs the modern world. Pure silicon atoms lock into an orderly crystal lattice sharing electrons evenly, which makes pure silicon a mediocre conductor—until engineers swap in carefully chosen impurity atoms (dopants) that add extra mobile electrons or electron-gaps, letting a tiny gate voltage flip the crystal between insulator and conductor.',
    deep:
      'Monocrystalline silicon forms a covalent diamond-cubic lattice with a 1.12 eV indirect bandgap at room temperature. Substitutional n-type (phosphorus/arsenic) or p-type (boron) dopant atoms introduce shallow donor or acceptor energy states near the band edges, enabling precise control of carrier concentration, Fermi level, and p-n junction behavior across the transistor channel.',
  },
};

const OFFLINE_QA_HINTS = [
  [/finfet|fin|gate|oxide|transistor|switch|source|drain/i,
    'A FinFET stands the silicon channel upright as a thin fin so the metal gate can wrap around three sides (separated by an ultra-thin high-k gate oxide). That tri-gate wrap gives much tighter electrostatic control over current flowing from source to drain than older flat planar transistors, slashing leakage power at nanometer scales.'],
  [/bga|ball|pin|gold|package|delid|substrate/i,
    'Those gleaming gold spheres under the green substrate form a Ball Grid Array (BGA). The multi-layer organic substrate fans microscopic contacts on the silicon die out to hundreds of sturdy solder/gold balls below, carrying power and high-speed signals to the motherboard socket.'],
  [/cache|l1|l2|l3|sram/i,
    'CPU caches are built from fast 6-transistor SRAM cells right on the silicon die. L1 is smallest and fastest (typically ~1 ns), L2 is larger and private to each core, and L3 is a big shared pool across all cores that prevents costly trips out to main DDR5 RAM.'],
  [/vrm|choke|r22|heatpipe|power|capacitor/i,
    'The VRM (Voltage Regulator Module) around the CPU socket steps 12 V from your power supply down to ~1 V at over a hundred amps. The ferrite R22 chokes, DrMOS power stages, and solid polymer capacitors filter that current cleanly, while the finned aluminum heatsinks and copper heatpipe dissipate the heat.'],
  [/pcie|m\.2|nvme|ram|ddr|sata|cmos|cr2032|a0|post/i,
    'Modern ATX boards wire high-bandwidth devices—DDR5 memory channels, the primary steel-armored PCIe 5.0 x16 GPU slot, and the top M.2 NVMe SSD—directly to the CPU for minimum latency, while the PCH chipset handles SATA, USB, audio, and expansion lanes. The CR2032 battery preserves BIOS/clock settings, and the A0 POST code indicates a healthy handoff to the OS.'],
  [/dopant|doping|atom|lattice|crystal|silicon/i,
    'Pure crystalline silicon has four valence electrons per atom locked in covalent bonds, making it a poor conductor on its own. Doping substitutes trace amounts of group-V (n-type, extra electron) or group-III (p-type, electron hole) atoms into the lattice, tuning conductivity by orders of magnitude so transistors can switch cleanly.'],
];

function offlineAnswer(levelId, question, currentDepth) {
  for (const [pattern, reply] of OFFLINE_QA_HINTS) {
    if (pattern.test(question)) {
      return reply + ' (Built-in offline guide — start a local LLM on :8080 for open-ended AI Q&A.)';
    }
  }
  const fallback = (OFFLINE_NARRATIONS[levelId] && OFFLINE_NARRATIONS[levelId][currentDepth === 'deep' ? 'deep' : 'simple']) || '';
  return fallback + ' (Built-in offline guide — start a local LLM on :8080 for open-ended AI Q&A.)';
}

let narrateSeq = 0;
async function narrateCurrent() {
  const def = LEVEL_DEFS[currentIndex];
  const seq = ++narrateSeq;
  const think = addMsg('guide thinking', 'Guide');
  think.txt.textContent = 'thinking\u2026';
  try {
    const res = await fetch('/api/narrate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ level_id: def.id, depth }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.detail || ('HTTP ' + res.status));
    if (seq !== narrateSeq) return;
    think.root.remove();
    const m = addMsg('guide', 'Guide');
    typewriter(m.txt, data.text || '');
  } catch {
    if (seq !== narrateSeq) return;
    think.root.remove();
    const m = addMsg('guide', 'Guide \u00b7 offline');
    const text = (OFFLINE_NARRATIONS[def.id] && OFFLINE_NARRATIONS[def.id][depth]) || '';
    typewriter(m.txt, text);
  }
}

async function askQuestion(q) {
  const def = LEVEL_DEFS[currentIndex];
  const um = addMsg('user', 'You');
  um.txt.textContent = q;
  const think = addMsg('guide thinking', 'Guide');
  think.txt.textContent = 'thinking\u2026';
  try {
    const res = await fetch('/api/ask', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ level_id: def.id, question: q, depth }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.detail || ('HTTP ' + res.status));
    think.root.remove();
    const m = addMsg('guide', 'Guide');
    typewriter(m.txt, data.answer || '');
  } catch {
    think.root.remove();
    const m = addMsg('guide', 'Guide \u00b7 offline');
    typewriter(m.txt, offlineAnswer(def.id, q, depth));
  }
}

async function checkHealth() {
  try {
    const res = await fetch('/api/health');
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const d = await res.json();
    if (d.ok && d.model_present) {
      healthEl.classList.add('ok'); healthEl.classList.remove('err');
      healthText.textContent = 'local model ready';
    } else if (d.ok) {
      healthEl.classList.add('ok'); healthEl.classList.remove('err');
      healthText.textContent = 'connected';
    } else {
      healthEl.classList.add('err'); healthEl.classList.remove('ok');
      healthText.textContent = 'offline guide mode';
    }
  } catch {
    healthEl.classList.add('err'); healthEl.classList.remove('ok');
    healthText.textContent = 'offline guide mode';
  }
}

// ---------------------------------------------------------------------------
// Tour
// ---------------------------------------------------------------------------
function scheduleTour() {
  clearTimeout(tourTimer);
  tourTimer = setTimeout(() => {
    if (currentIndex < LEVEL_DEFS.length - 1) goToLevel(currentIndex + 1);
    else stopTour();
  }, 10000);
}
function stopTour() {
  touring = false;
  clearTimeout(tourTimer);
  btnTour.classList.remove('active');
  btnTour.innerHTML = '\u25b6 Tour';
}
function toggleTour() {
  touring = !touring;
  btnTour.classList.toggle('active', touring);
  btnTour.innerHTML = touring ? '\u23f8 Tour' : '\u25b6 Tour';
  if (touring) {
    if (currentIndex >= LEVEL_DEFS.length - 1) goToLevel(0);
    scheduleTour();
  } else {
    clearTimeout(tourTimer);
  }
}

// ---------------------------------------------------------------------------
// UI wiring
// ---------------------------------------------------------------------------
function buildLevelDots() {
  LEVEL_DEFS.forEach((l, i) => {
    const d = document.createElement('div');
    d.className = 'dotnav';
    d.title = l.name;
    d.addEventListener('click', () => goToLevel(i));
    levelDotsEl.appendChild(d);
  });
}
function setDepth(d) {
  depth = d;
  depthSimple.classList.toggle('active', d === 'simple');
  depthDeep.classList.toggle('active', d === 'deep');
  if (currentIndex >= 0) narrateCurrent();
}

btnPrev.addEventListener('click', () => goToLevel(currentIndex - 1, 'out'));
btnNext.addEventListener('click', () => goToLevel(currentIndex + 1, 'in'));
btnReset.addEventListener('click', () => goToLevel(0, 'out'));
btnTour.addEventListener('click', toggleTour);
depthSimple.addEventListener('click', () => setDepth('simple'));
depthDeep.addEventListener('click', () => setDepth('deep'));
askForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const q = askInput.value.trim();
  if (!q) return;
  askInput.value = '';
  askQuestion(q);
});

// ---------------------------------------------------------------------------
// Picking (click the glowing chip / core to dive deeper)
// ---------------------------------------------------------------------------
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
let downX = 0, downY = 0;
function hideHint() { hintEl.classList.add('hidden'); }

renderer.domElement.addEventListener('pointerdown', (e) => {
  downX = e.clientX; downY = e.clientY;
  if (!transitioning) camTween = null;
  hideHint();
});
renderer.domElement.addEventListener('wheel', (e) => {
  if (Math.abs(e.deltaY) < 0.5) return;
  lastWheelDir = e.deltaY < 0 ? -1 : 1;
  lastWheelTime = performance.now();
  // Let the user immediately take over from any arrival ease-in tween
  if (!transitioning && camTween && camTween.ease === 'out') camTween = null;
}, { passive: true });
renderer.domElement.addEventListener('click', (e) => {
  const dx = e.clientX - downX, dy = e.clientY - downY;
  if (dx * dx + dy * dy > 25) return; // it was a drag, not a click
  if (!currentLevel || !currentLevel.clickables || !currentLevel.clickables.length) return;
  pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
  pointer.y = -(e.clientY / window.innerHeight) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);
  const hits = raycaster.intersectObjects(currentLevel.clickables, true);
  if (hits.length) {
    const go = hits[0].object.userData.goTo;
    if (go) {
      const idx = LEVEL_DEFS.findIndex((l) => l.id === go);
      if (idx >= 0) goToLevel(idx, 'in');
    }
  }
});
renderer.domElement.addEventListener('pointermove', (e) => {
  if (!currentLevel || !currentLevel.clickables || !currentLevel.clickables.length) {
    renderer.domElement.style.cursor = '';
    return;
  }
  pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
  pointer.y = -(e.clientY / window.innerHeight) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);
  const hits = raycaster.intersectObjects(currentLevel.clickables, true);
  renderer.domElement.style.cursor = hits.length ? 'pointer' : '';
});

// ---------------------------------------------------------------------------
// Resize + animation loop
// ---------------------------------------------------------------------------
// The AI Guide panel floats over the right edge of the screen. Shift the 3D
// projection left so the model stays centred in the visible area instead of
// hiding behind the panel. setViewOffset is a projection-level shift, so it
// survives orbiting and zooming.
const RIGHT_PANEL_RESERVED = 372; // guide panel width + margins
function applyViewOffset() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  if (w <= 720) {
    // Narrow layout: the guide docks to the bottom, so no horizontal shift.
    camera.aspect = w / h;
    camera.clearViewOffset();
    camera.updateProjectionMatrix();
    return;
  }
  const fullWidth = w + RIGHT_PANEL_RESERVED;
  camera.aspect = fullWidth / h;
  camera.setViewOffset(fullWidth, h, RIGHT_PANEL_RESERVED, 0, w, h);
}
applyViewOffset();

// Post-processing chain: 4x MSAA render -> restrained bloom -> ACES output ->
// subtle macro-lens optics (vignette, micro-contrast, subtle sensor dither grain).
const composerRT = new THREE.WebGLRenderTarget(
  window.innerWidth,
  window.innerHeight,
  { type: THREE.HalfFloatType, samples: 4 }
);
const composer = new EffectComposer(renderer, composerRT);
composer.setPixelRatio(renderer.getPixelRatio());
composer.setSize(window.innerWidth, window.innerHeight);
composer.addPass(new RenderPass(scene, camera));
const bloomPass = new UnrealBloomPass(
  new THREE.Vector2(window.innerWidth, window.innerHeight),
  0.38, // restrained bloom strength — glows cleanly without washing metal
  0.42, // tight radius
  0.76  // threshold — only true emissives and peak specular catchlights bloom
);
composer.addPass(bloomPass);
const outputPass = new OutputPass();
composer.addPass(outputPass);

// Offscreen snapshot buffer for seamless optical scale-matched cross-zoom transitions
const snapRT = new THREE.WebGLRenderTarget(
  Math.floor(window.innerWidth * renderer.getPixelRatio()),
  Math.floor(window.innerHeight * renderer.getPixelRatio()),
  { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }
);
const snapCopyScene = new THREE.Scene();
const snapCopyCam = new THREE.OrthographicCamera(-1, 1, 1, -1, -1, 1);
const snapCopyMat = new THREE.ShaderMaterial({
  uniforms: { tSrc: { value: null } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
  fragmentShader: 'uniform sampler2D tSrc; varying vec2 vUv; void main(){ gl_FragColor = texture2D(tSrc, vUv); }',
  depthTest: false, depthWrite: false, toneMapped: false,
});
const snapCopyMesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), snapCopyMat);
snapCopyMesh.frustumCulled = false;
snapCopyScene.add(snapCopyMesh);

function captureComposerToSnap() {
  const prevRTS = composer.renderToScreen;
  composer.renderToScreen = false;
  opticsPass.enabled = false;
  composer.render();
  snapCopyMat.uniforms.tSrc.value = composer.readBuffer.texture;
  const prevTarget = renderer.getRenderTarget();
  renderer.setRenderTarget(snapRT);
  renderer.render(snapCopyScene, snapCopyCam);
  renderer.setRenderTarget(prevTarget);
  opticsPass.enabled = true;
  composer.renderToScreen = prevRTS;
}

const MacroOpticsShader = {
  uniforms: {
    tDiffuse: { value: null },
    tSnap: { value: snapRT.texture },
    uSnapMix: { value: 0.0 },
    uSnapScale: { value: 1.0 },
    uZoomBlur: { value: 0.0 },
    uZoomCenter: { value: new THREE.Vector2(0.5, 0.5) },
  },
  vertexShader: /* glsl */`
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse;
    uniform sampler2D tSnap;
    uniform float uSnapMix;
    uniform float uSnapScale;
    uniform float uZoomBlur;
    uniform vec2 uZoomCenter;
    varying vec2 vUv;
    void main() {
      vec2 d = vUv - vec2(0.5);
      float r2 = dot(d, d);
      // Ultra-subtle radial lens chromatic dispersion at extreme edges only
      vec2 ca = d * r2 * 0.0022;
      vec3 col = vec3(
        texture2D(tDiffuse, vUv + ca).r,
        texture2D(tDiffuse, vUv).g,
        texture2D(tDiffuse, vUv - ca).b
      );

      // Subtle optical radial zoom blur during high-speed cross-scale dives
      if (uZoomBlur > 0.001) {
        vec2 zd = (vUv - uZoomCenter) * uZoomBlur * 0.055;
        vec3 acc = col * 0.34;
        acc += texture2D(tDiffuse, clamp(vUv - zd * 0.4, 0.0, 1.0)).rgb * 0.24;
        acc += texture2D(tDiffuse, clamp(vUv - zd * 0.85, 0.0, 1.0)).rgb * 0.22;
        acc += texture2D(tDiffuse, clamp(vUv - zd * 1.35, 0.0, 1.0)).rgb * 0.20;
        col = acc;
      }

      // Scale-matched seamless cross-dissolve from outgoing scene snapshot
      if (uSnapMix > 0.001) {
        vec2 sUv = uZoomCenter + (vUv - uZoomCenter) / max(0.25, uSnapScale);
        float inBounds = smoothstep(0.0, 0.05, sUv.x) * smoothstep(1.0, 0.95, sUv.x)
                       * smoothstep(0.0, 0.05, sUv.y) * smoothstep(1.0, 0.95, sUv.y);
        if (inBounds > 0.001) {
          vec3 sCol = texture2D(tSnap, clamp(sUv, 0.0, 1.0)).rgb;
          col = mix(col, sCol, uSnapMix * inBounds);
        }
      }

      // Gentle S-curve micro-contrast for rich photographic blacks & highlights
      col = mix(col, col * col * (3.0 - 2.0 * col), 0.12);
      // Soft macro-lens corner vignette
      col *= smoothstep(1.18, 0.24, r2);
      // Fine deterministic sensor dither grain (prevents dark sky/bloom banding)
      float grain = fract(sin(dot(vUv * 1200.0, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
      col += grain * 0.008;
      gl_FragColor = vec4(max(col, 0.0), 1.0);
    }
  `,
};
const opticsPass = new ShaderPass(MacroOpticsShader);
composer.addPass(opticsPass);

window.addEventListener('resize', () => {
  applyViewOffset();
  const pr = renderer.getPixelRatio();
  renderer.setSize(window.innerWidth, window.innerHeight);
  composer.setPixelRatio(pr);
  composer.setSize(window.innerWidth, window.innerHeight);
  snapRT.setSize(Math.floor(window.innerWidth * pr), Math.floor(window.innerHeight * pr));
});

const clock = new THREE.Clock();
function animate() {
  const dt = clock.getDelta();
  const t = clock.elapsedTime;
  const now = performance.now();

  if (camTween) {
    const k = Math.min(1, (now - camTween.t0) / camTween.dur);
    const e = camTween.ease === 'in' ? k * k * k : 1 - Math.pow(1 - k, 3);
    camera.position.lerpVectors(camTween.fromPos, camTween.toPos, e);
    if (camTween.fromTarget && camTween.toTarget) {
      controls.target.lerpVectors(camTween.fromTarget, camTween.toTarget, e);
    }
    if (k >= 1) camTween = null;
  }
  controls.update();

  // Seamless optical cross-zoom state machine (plane-angle-matched, no blackout)
  if (scaleTransition) {
    const st = scaleTransition;
    if (st.phase === 'rush') {
      const k = Math.min(1, (now - st.t0) / st.rushDur);
      const proj = st.divePt.clone().project(camera);
      opticsPass.uniforms.uZoomCenter.value.set(
        Math.max(0.1, Math.min(0.9, proj.x * 0.5 + 0.5)),
        Math.max(0.1, Math.min(0.9, proj.y * 0.5 + 0.5))
      );
      opticsPass.uniforms.uZoomBlur.value = k * k * 0.42;
      labelContainer.style.opacity = String(1 - k);

      if (k >= 1) {
        // Snapshot the exact outgoing frame before swapping in the nested scene
        captureComposerToSnap();
        mountLevel(st.targetIndex, st.dir, st.preservedViewDir);
        st.phase = 'dissolve';
        st.t0 = now;
        opticsPass.uniforms.uSnapMix.value = 1.0;
        opticsPass.uniforms.uSnapScale.value = 1.0;
      }
    } else if (st.phase === 'dissolve') {
      const k = Math.min(1, (now - st.t0) / st.dissolveDur);
      const easeOut = 1 - Math.pow(1 - k, 2.5);
      opticsPass.uniforms.uSnapMix.value = 1 - easeOut;
      opticsPass.uniforms.uSnapScale.value = st.dir === 'in'
        ? 1.0 + easeOut * 1.45
        : 1.0 - easeOut * 0.52;
      opticsPass.uniforms.uZoomBlur.value = (1 - easeOut) * 0.42;
      labelContainer.style.opacity = String(Math.max(0, (k - 0.35) / 0.65));

      if (k >= 1) {
        opticsPass.uniforms.uSnapMix.value = 0.0;
        opticsPass.uniforms.uSnapScale.value = 1.0;
        opticsPass.uniforms.uZoomBlur.value = 0.0;
        labelContainer.style.opacity = '1';
        scaleTransition = null;
        transitioning = false;
      }
    }
  }

  // Continuous Powers-of-Ten scroll-to-dive & scroll-to-emerge across all 8 levels
  if (!transitioning && currentIndex >= 0) {
    const def = LEVEL_DEFS[currentIndex];
    const dist = camera.position.distanceTo(controls.target);
    const scrollingNow = (now - lastWheelTime) < 260;

    if (scrollingNow && now > zoomDiveCooldownUntil) {
      if (lastWheelDir < 0 && def.diveInDist && dist <= def.diveInDist && currentIndex < LEVEL_DEFS.length - 1) {
        goToLevel(currentIndex + 1, 'in');
      } else if (lastWheelDir > 0 && def.diveOutDist && dist >= def.diveOutDist && currentIndex > 0) {
        goToLevel(currentIndex - 1, 'out');
      }
    }

    // Subtle proximity prompt right before crossing a scale boundary
    if (!transitioning && !camTween && now > zoomDiveCooldownUntil) {
      if (def.diveInDist && dist < def.diveInDist * 1.42 && currentIndex < LEVEL_DEFS.length - 1) {
        hintEl.textContent = 'Keep scrolling in to dive into ' + LEVEL_DEFS[currentIndex + 1].name + ' \u2193';
        hintEl.classList.remove('hidden');
        hintEl.classList.add('dive-prompt');
        zoomHintActive = true;
      } else if (def.diveOutDist && dist > def.diveOutDist * 0.80 && currentIndex > 0) {
        hintEl.textContent = 'Keep scrolling out to return to ' + LEVEL_DEFS[currentIndex - 1].name + ' \u2191';
        hintEl.classList.remove('hidden');
        hintEl.classList.add('dive-prompt');
        zoomHintActive = true;
      } else if (zoomHintActive) {
        hintEl.classList.add('hidden');
        hintEl.classList.remove('dive-prompt');
        zoomHintActive = false;
      }
    }
  }

  if (currentLevel && currentLevel.update) currentLevel.update(t, dt);

  if (currentLevel && currentLevel.clickables) {
    const p = 0.45 + 0.35 * Math.sin(t * 3);
    for (const m of currentLevel.clickables) {
      const scale = m.userData.emissiveScale != null ? m.userData.emissiveScale : 1;
      const list = Array.isArray(m.material) ? m.material : [m.material];
      for (const mat of list) {
        if (mat && 'emissiveIntensity' in mat && mat.emissive && mat.emissive.getHex() !== 0) {
          mat.emissiveIntensity = p * scale;
        }
      }
    }
  }

  updateLabels();
  composer.render();
}
renderer.setAnimationLoop(animate);

// ---------------------------------------------------------------------------
// Boot
// ---------------------------------------------------------------------------
// Optional automation/testing hook — enable with ?debug=1 in the URL.
if (new URLSearchParams(location.search).has('debug')) {
  window.__atlas = {
    goToLevel,
    next: () => goToLevel(currentIndex + 1),
    prev: () => goToLevel(currentIndex - 1),
    get camera() { return camera; },
    get scene() { return scene; },
    get controls() { return controls; },
    get clickables() { return currentLevel ? currentLevel.clickables : []; },
    get current() { return LEVEL_DEFS[currentIndex].id; },
  };
}

hintEl.textContent = 'drag to rotate \u00b7 scroll in deeply to dive all the way to a transistor \u00b7 scroll out to climb back';
buildLevelDots();
goToLevel(0, 'in');
checkHealth();
setInterval(checkHealth, 30000);
setTimeout(() => { if (!zoomHintActive) hideHint(); }, 9000);