import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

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
renderer.toneMappingExposure = 1.12;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
sceneEl.appendChild(renderer.domElement);

const scene = new THREE.Scene();
// Opaque backdrop + faint fog: the bloom pass composites against the frame
// buffer, and the fog adds depth across the wide board scene.
scene.background = new THREE.Color(0x060a12);
scene.fog = new THREE.FogExp2(0x060a12, 0.006);

// Image-based lighting: every metal surface (CPU lid, copper contacts, gold
// pins) picks up real reflections from a neutral studio environment.
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(renderer), 0.04).texture;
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

// IBL now carries the ambient load, so direct lights are rebalanced: a strong
// key for form + shadows, a cool rim for edge definition.
scene.add(new THREE.AmbientLight(0x8899bb, 0.22));
scene.add(new THREE.HemisphereLight(0xbfd4ff, 0x0a0f1a, 0.28));
const key = new THREE.DirectionalLight(0xffffff, 1.9);
key.position.set(8, 14, 10);
key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);
key.shadow.camera.left = -22;
key.shadow.camera.right = 22;
key.shadow.camera.top = 22;
key.shadow.camera.bottom = -22;
key.shadow.camera.near = 0.5;
key.shadow.camera.far = 80;
key.shadow.bias = -0.0004;
key.shadow.normalBias = 0.02;
scene.add(key);
const rim = new THREE.DirectionalLight(ACCENT, 0.6);
rim.position.set(-10, 6, -8);
scene.add(rim);

// ---------------------------------------------------------------------------
// Small geometry helpers
// ---------------------------------------------------------------------------
function std(color, opts = {}) {
  return new THREE.MeshStandardMaterial(
    Object.assign({ color, roughness: 0.55, metalness: 0.15 }, opts)
  );
}
function box(w, h, d, material) {
  return new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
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

// ---------------------------------------------------------------------------
// Level builders - each returns { group, labels, clickables, update }
// ---------------------------------------------------------------------------

function buildBoard() {
  const g = new THREE.Group();
  const labels = [];
  const clickables = [];

  const pcb = box(30, 0.6, 20, std(0x0e5c33, { roughness: 0.7, metalness: 0.05 }));
  pcb.position.y = -0.3; // top surface at y = 0
  g.add(pcb);

  const traceMat = std(0x0a4526, { roughness: 0.8 });
  for (let i = 0; i < 6; i++) {
    const t = box(0.25, 0.02, 18, traceMat);
    t.position.set(-12 + i * 1.2, 0.02, 0);
    g.add(t);
  }

  const socket = box(7, 0.5, 7, std(0x1c1c22, { roughness: 0.6 }));
  socket.position.set(0, 0.25, 0);
  g.add(socket);

  // The CPU - the clickable entry point into the chip.
  const cpuMat = std(0xb9c2cc, {
    metalness: 0.85, roughness: 0.3, emissive: ACCENT, emissiveIntensity: 0.4,
  });
  const cpu = box(5.4, 1.0, 5.4, cpuMat);
  cpu.position.set(0, 1.0, 0);
  cpu.userData.goTo = 'package';
  g.add(cpu);
  clickables.push(cpu);

  const mark = box(1.2, 0.06, 1.2, std(0x8892a0, { metalness: 0.6 }));
  mark.position.set(-1.6, 1.53, -1.6);
  g.add(mark);
  labels.push({ text: 'CPU \u2014 click to dive in', pos: new THREE.Vector3(0, 2.3, 0) });

  const slotMat = std(0x14141a, { roughness: 0.5 });
  for (let i = 0; i < 4; i++) {
    const s = box(0.5, 1.0, 13, slotMat);
    s.position.set(9 + i * 1.3, 0.5, 0);
    g.add(s);
  }
  labels.push({ text: 'RAM slots', pos: new THREE.Vector3(11, 1.7, 0) });

  const hs = new THREE.Group();
  const hsBase = box(4.5, 0.6, 4.5, std(0x2a2f3a, { metalness: 0.5 }));
  hsBase.position.y = 0.3;
  hs.add(hsBase);
  for (let i = 0; i < 6; i++) {
    const fin = box(4.5, 1.2, 0.25, std(0x39404d, { metalness: 0.6 }));
    fin.position.set(0, 1.2, -1.9 + i * 0.76);
    hs.add(fin);
  }
  hs.position.set(-9, 0, 4);
  g.add(hs);
  labels.push({ text: 'Chipset', pos: new THREE.Vector3(-9, 2.5, 4) });

  const capMat = std(0x27364a, { metalness: 0.4, roughness: 0.4 });
  for (const [x, z] of [[-4, -6], [3, -7], [6, 6], [-6, 7], [12, -6], [-13, -3]]) {
    const c = cyl(0.35, 0.35, 1.2, capMat);
    c.position.set(x, 0.6, z);
    g.add(c);
  }

  const io = box(1.2, 2.2, 12, std(0x9aa4b0, { metalness: 0.7 }));
  io.position.set(-14.5, 1.1, 0);
  g.add(io);

  // Data pulses crawling along the PCB traces.
  const pulseMat = std(0x9ffcf2, { emissive: ACCENT, emissiveIntensity: 1.7, roughness: 0.3 });
  const pulses = [];
  [-12, -9.6, -8.4, -6.0].forEach((x, i) => {
    const p = sphere(0.14, pulseMat, 10);
    p.position.set(x, 0.15, 0);
    g.add(p);
    pulses.push({ mesh: p, x, dir: i % 2 ? -1 : 1, offset: i * 0.23, speed: 0.1 + 0.04 * (i % 3) });
  });
  const update = (t) => {
    for (const p of pulses) {
      let prog = (t * p.speed + p.offset) % 1;
      if (p.dir < 0) prog = 1 - prog;
      p.mesh.position.z = -9 + prog * 18;
    }
  };

  return { group: g, labels, clickables, update };
}

function buildPackage() {
  const g = new THREE.Group();
  const labels = [];
  const clickables = [];

  const sub = box(11, 0.7, 11, std(0x1f4d33, { roughness: 0.65 }));
  sub.position.y = -0.35; // top at y = 0
  g.add(sub);

  const pin1 = cyl(0.3, 0.3, 0.12, std(0xd9b44a, { metalness: 0.6 }));
  pin1.position.set(-4.6, 0.06, -4.6);
  g.add(pin1);

  const dieMat = std(0x33415e, {
    metalness: 0.55, roughness: 0.35, emissive: 0x2244aa, emissiveIntensity: 0.15,
  });
  const die = box(4.6, 0.5, 4.6, dieMat);
  die.position.y = 0.25;
  die.userData.goTo = 'die';
  g.add(die);
  clickables.push(die);

  labels.push({ text: 'Silicon die', pos: new THREE.Vector3(0, 1.3, 0) });
  labels.push({ text: 'Substrate', pos: new THREE.Vector3(4, 0.7, 4) });

  const ballMat = std(0xc9ccd2, { metalness: 0.8, roughness: 0.3 });
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const b = sphere(0.25, ballMat);
    b.position.set(Math.cos(a) * 4.6, -0.7, Math.sin(a) * 4.6);
    g.add(b);
  }

  return { group: g, labels, clickables, update: null };
}

function buildDie() {
  const g = new THREE.Group();
  const labels = [];
  const clickables = [];

  const base = box(17, 0.5, 12, std(0x2c3a55, { metalness: 0.5, roughness: 0.4 }));
  base.position.y = -0.25; // top at y = 0
  g.add(base);

  function block(x, z, w, d, h, color, opts) {
    const m = box(w, h, d, std(color, opts || {}));
    m.position.set(x, h / 2, z);
    g.add(m);
    return m;
  }

  // CPU cores: a 4 x 2 grid. One core is the clickable entry point.
  const colsX = [-6.2, -3.6, -1.0, 1.6];
  const rowsZ = [-2.7, 2.7];
  let n = 0;
  for (const z of rowsZ) {
    for (const x of colsX) {
      n++;
      const isTarget = n === 6;
      const m = block(
        x, z, 2.3, 2.3, isTarget ? 0.7 : 0.5,
        isTarget ? 0x7fb2ff : 0x4c7fd0,
        {
          metalness: 0.4, roughness: 0.4,
          emissive: isTarget ? ACCENT : 0x000000,
          emissiveIntensity: isTarget ? 0.5 : 0,
        }
      );
      if (isTarget) {
        m.userData.goTo = 'core';
        clickables.push(m);
      }
    }
  }

  // Cache + I/O + misc blocks to make it read like a real floorplan.
  block(5.4, 0, 4.6, 8.5, 0.6, 0x2f9e6e, { metalness: 0.35, roughness: 0.45 });
  block(-6.2, -4.9, 2.3, 1.2, 0.4, 0x55627a, {});
  block(1.6, -4.9, 2.3, 1.2, 0.4, 0x55627a, {});
  block(5.4, -4.9, 4.6, 1.2, 0.4, 0x8a5fc7, {});

  labels.push({ text: 'CPU cores', pos: new THREE.Vector3(-3.4, 1.6, 0) });
  labels.push({ text: 'Cache', pos: new THREE.Vector3(5.4, 1.6, 0) });
  labels.push({ text: 'I/O', pos: new THREE.Vector3(5.4, 1.4, -4.9) });

  return { group: g, labels, clickables, update: null };
}

function buildCore() {
  const g = new THREE.Group();
  const labels = [];
  const clickables = [];

  const base = box(16, 0.4, 5, std(0x1a2233, { roughness: 0.6 }));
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
    const m = box(2.0, 1.4, 2.2, std(u.color, { metalness: 0.3, roughness: 0.4 }));
    m.position.set(xs[i], 0.7, 0);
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
      new THREE.MeshStandardMaterial({
        color, transparent: true, opacity, roughness: 0.3, metalness:0.1, depthWrite: false,
      })
    );
    grp.add(mesh);
    const edges = new THREE.LineSegments(
      new THREE.EdgesGeometry(geo),
      new THREE.LineBasicMaterial({ color, transparent: true, opacity: Math.min(1, opacity + 0.4) })
    );
    grp.add(edges);
    return grp;
  }

  const core = box(1.4, 1.4, 1.4, std(0xe9c46a, {
    metalness: 0.4, roughness: 0.35, emissive: 0xe9c46a, emissiveIntensity: 0.25,
  }));
  g.add(core);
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

  const base = box(14, 0.3, 7, std(0x1a2233, { roughness: 0.6 }));
  base.position.y = -0.15;
  g.add(base);

  function node(x, z, label, color) {
    const m = box(1.8, 1.0, 1.8, std(color, { metalness: 0.3, roughness: 0.4 }));
    m.position.set(x, 0.5, z);
    g.add(m);
    labels.push({ text: label, pos: new THREE.Vector3(x, 1.7, z) });
    return m;
  }

  const A = node(-5, -1.6, 'A', 0x4cc9f0);
  const B = node(-5, 1.6, 'B', 0x4cc9f0);
  const XOR = node(0, -1.6, 'XOR', 0xe76f51);
  const AND = node(0, 1.6, 'AND', 0x9d4edd);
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

  // Substrate
  const sub = box(14, 1.6, 9, std(0x5a6b7d, { roughness: 0.6, metalness: 0.2 }));
  sub.position.y = -0.8; // top at y = 0
  g.add(sub);
  labels.push({ text: 'Substrate', pos: new THREE.Vector3(-5, 0.5, -3.4) });

  // Fins (the "channel" standing up off the substrate)
  const finMat = std(0x9fb0c0, { metalness: 0.5, roughness: 0.35 });
  for (const x of [-1.4, 0, 1.4]) {
    const fin = box(0.5, 3.0, 5.6, finMat);
    fin.position.set(x, 1.5, 0);
    g.add(fin);
  }
  labels.push({ text: 'Fin (channel)', pos: new THREE.Vector3(0, 3.5, 2.3) });

  // Metal gate wrapping the fins
  const gateMat = std(0xc8ccd4, {
    metalness: 0.9, roughness: 0.22, emissive: ACCENT, emissiveIntensity: 0.12,
  });
  const gate = box(4.0, 1.6, 1.9, gateMat);
  gate.position.set(0, 2.1, 0);
  g.add(gate);
  labels.push({ text: 'Gate', pos: new THREE.Vector3(0, 3.3, -0.3) });

  // Gate oxide (thin dielectric between gate and channel)
  const ox = box(3.6, 0.25, 1.6, new THREE.MeshStandardMaterial({
    color: 0x9ad7ff, transparent: true, opacity: 0.5, roughness: 0.2,
  }));
  ox.position.set(0, 1.25, 0);
  g.add(ox);
  labels.push({ text: 'Gate oxide', pos: new THREE.Vector3(2.7, 1.3, 1.0) });

  // Source & drain doped regions flanking the gate
  const src = box(4.2, 1.0, 2.2, std(0x2ec4b6, { metalness: 0.3, roughness: 0.4 }));
  src.position.set(0, 0.5, -2.4);
  g.add(src);
  const drn = box(4.2, 1.0, 2.2, std(0xe76f51, { metalness: 0.3, roughness: 0.4 }));
  drn.position.set(0, 0.5, 2.4);
  g.add(drn);
  labels.push({ text: 'Source', pos: new THREE.Vector3(-2.9, 1.3, -2.4) });
  labels.push({ text: 'Drain', pos: new THREE.Vector3(2.9, 1.3, 2.4) });

  // Metal contacts (copper) on top of source/drain
  const cu = std(0xb87333, { metalness: 0.9, roughness: 0.3 });
  const c1 = box(1.4, 0.5, 1.4, cu);
  c1.position.set(0, 1.25, -2.4);
  g.add(c1);
  const c2 = box(1.4, 0.5, 1.4, cu);
  c2.position.set(0, 1.25, 2.4);
  g.add(c2);
  labels.push({ text: 'Contact', pos: new THREE.Vector3(0, 2.0, 2.4) });

  // Charge carriers streaming along the fins — the current this device
  // switches. Stylised: they ride just above the fin surface so the flow
  // stays visible even where the opaque gate wraps the channel.
  const electronMat = std(0x8df6ff, { emissive: ACCENT, emissiveIntensity: 2.4, roughness: 0.25 });
  const electrons = [];
  for (const x of [-1.4, 0, 1.4]) {
    for (let i = 0; i < 4; i++) {
      const e = sphere(0.1, electronMat, 10);
      e.position.set(x, 3.12, 0);
      g.add(e);
      electrons.push({ mesh: e, offset: i * 0.25 + (x + 1.4) * 0.09 });
    }
  }

  const update = (t) => {
    gateMat.emissiveIntensity = 0.12 + 0.10 * Math.sin(t * 2.5);
    for (const e of electrons) {
      const prog = (t * 0.35 + e.offset) % 1;
      e.mesh.position.z = -3.3 + prog * 6.6;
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

  const atomGeo = new THREE.SphereGeometry(R, 20, 20);
  const atomMat = std(0xa8b6c8, { metalness: 0.5, roughness: 0.35 });
  const dopantMat = std(0xf4a261, {
    metalness: 0.4, roughness: 0.35, emissive: 0xf4a261, emissiveIntensity: 1.5,
  });
  const bondMat = std(0x6b7a8f, { metalness: 0.3, roughness: 0.5 });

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
  { id: 'board', name: 'The Motherboard', build: buildBoard, cam: { pos: [0, 17, 24], target: [0, 0, 0] } },
  { id: 'package', name: 'The CPU Package', build: buildPackage, cam: { pos: [0, 9, 14], target: [0, 0, 0] } },
  { id: 'die', name: 'The Silicon Die', build: buildDie, cam: { pos: [0, 13, 11], target: [0, 0, 0] } },
  { id: 'core', name: 'Inside a Core', build: buildCore, cam: { pos: [0, 7, 14], target: [0, 1, 0] } },
  { id: 'cache', name: 'The Cache Hierarchy', build: buildCache, cam: { pos: [0, 7, 16], target: [0, 1.5, 0] } },
  { id: 'gates', name: 'Logic Gates', build: buildGates, cam: { pos: [0, 8, 14], target: [0, 0.5, 0] } },
  { id: 'transistor', name: 'A Single Transistor', build: buildTransistor, cam: { pos: [8, 6, 10], target: [0, 1.2, 0] } },
  { id: 'atoms', name: 'The Silicon Lattice', build: buildAtoms, cam: { pos: [9, 7, 11], target: [0, 0, 0] } },
];

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------
let currentIndex = -1;
let currentLevel = null;
let depth = 'simple';
let camTween = null;
let transitioning = false;
let touring = false;
let tourTimer = null;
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
  group.traverse((o) => {
    if (o.geometry) o.geometry.dispose();
    if (o.material) {
      if (Array.isArray(o.material)) o.material.forEach((m) => m.dispose());
      else o.material.dispose();
    }
  });
}

function setCameraForLevel(def) {
  const toPos = new THREE.Vector3(...def.cam.pos);
  const toTarget = new THREE.Vector3(...def.cam.target);
  const fromPos = toTarget.clone().add(toPos.clone().sub(toTarget).multiplyScalar(1.5));
  camera.position.copy(fromPos);
  controls.target.copy(toTarget);
  camTween = { fromPos: camera.position.clone(), toPos, t0: performance.now(), dur: 900 };
  controls.autoRotate = def.id === 'atoms';
}

function updateLevelUI() {
  levelNameEl.textContent = LEVEL_DEFS[currentIndex].name;
  [...levelDotsEl.children].forEach((d, i) => d.classList.toggle('active', i === currentIndex));
  btnPrev.disabled = currentIndex === 0;
  btnNext.disabled = currentIndex === LEVEL_DEFS.length - 1;
}

function goToLevel(index) {
  index = Math.max(0, Math.min(LEVEL_DEFS.length - 1, index));
  if (transitioning) return;
  transitioning = true;
  currentIndex = index;
  const def = LEVEL_DEFS[index];

  transitionEl.classList.add('show');
  setTimeout(() => {
    if (currentLevel) {
      scene.remove(currentLevel.group);
      disposeGroup(currentLevel.group);
    }
    clearLabels();
    clearTypeTimers();
    guideLog.innerHTML = '';

    const built = def.build();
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
    (built.labels || []).forEach((l) => addLabel(l.text, l.pos));
    setCameraForLevel(def);
    updateLevelUI();

    transitionEl.classList.remove('show');
    transitioning = false;

    narrateCurrent();
    if (touring) scheduleTour();
  }, 280);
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

async function narrateCurrent() {
  const def = LEVEL_DEFS[currentIndex];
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
    think.root.remove();
    const m = addMsg('guide', 'Guide');
    typewriter(m.txt, data.text || '');
  } catch (err) {
    think.root.remove();
    const m = addMsg('guide', 'Guide');
    m.txt.textContent = '\u26a0\ufe0f ' + err.message + ' \u2014 is the local model running?';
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
  } catch (err) {
    think.root.remove();
    const m = addMsg('guide', 'Guide');
    m.txt.textContent = '\u26a0\ufe0f ' + err.message;
  }
}

async function checkHealth() {
  try {
    const res = await fetch('/api/health');
    const d = await res.json();
    if (d.ok && d.model_present) {
      healthEl.classList.add('ok'); healthEl.classList.remove('err');
      healthText.textContent = 'local model ready';
    } else if (d.ok) {
      healthEl.classList.add('ok'); healthEl.classList.remove('err');
      healthText.textContent = 'connected';
    } else {
      healthEl.classList.add('err'); healthEl.classList.remove('ok');
      healthText.textContent = 'model offline';
    }
  } catch {
    healthEl.classList.add('err');
    healthText.textContent = 'backend offline';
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

btnPrev.addEventListener('click', () => goToLevel(currentIndex - 1));
btnNext.addEventListener('click', () => goToLevel(currentIndex + 1));
btnReset.addEventListener('click', () => goToLevel(0));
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
  downX = e.clientX; downY = e.clientY; hideHint();
});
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
      if (idx >= 0) goToLevel(idx);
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

// Post-processing chain: render -> bloom -> tone-mapped output. Bloom makes
// emissive elements (chip glows, signal pulses, charge carriers) radiate
// light instead of looking flat-painted. OutputPass applies ACES tone
// mapping + sRGB conversion at the end of the chain.
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloomPass = new UnrealBloomPass(
  new THREE.Vector2(window.innerWidth, window.innerHeight),
  0.55, // strength
  0.5,  // radius
  0.6   // threshold — only genuinely bright pixels bloom
);
composer.addPass(bloomPass);
composer.addPass(new OutputPass());

window.addEventListener('resize', () => {
  applyViewOffset();
  renderer.setSize(window.innerWidth, window.innerHeight);
  composer.setSize(window.innerWidth, window.innerHeight);
});

const clock = new THREE.Clock();
function animate() {
  const dt = clock.getDelta();
  const t = clock.elapsedTime;

  if (camTween) {
    const k = Math.min(1, (performance.now() - camTween.t0) / camTween.dur);
    const e = 1 - Math.pow(1 - k, 3);
    camera.position.lerpVectors(camTween.fromPos, camTween.toPos, e);
    if (k >= 1) camTween = null;
  }
  controls.update();

  if (currentLevel && currentLevel.update) currentLevel.update(t, dt);

  if (currentLevel && currentLevel.clickables) {
    const p = 0.45 + 0.35 * Math.sin(t * 3);
    for (const m of currentLevel.clickables) {
      if (m.material && 'emissiveIntensity' in m.material) m.material.emissiveIntensity = p;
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

buildLevelDots();
goToLevel(0);
checkHealth();
setInterval(checkHealth, 30000);
setTimeout(hideHint, 9000);