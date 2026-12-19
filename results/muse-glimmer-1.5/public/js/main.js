import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

/* ============================================================
   Kyōtei Garden — a detailed 3D Japanese garden (1 unit = 1 m)
   Release a 10-metre Godzilla and watch it destroy everything.
   ============================================================ */

// ---------- deterministic RNG (same garden every load) ----------
let _seed = 20261219;
function rand() { _seed |= 0; _seed = (_seed + 0x6D2B79F5) | 0; let t = Math.imul(_seed ^ (_seed >>> 15), 1 | _seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
const rr = (a, b) => a + rand() * (b - a);
const pick = arr => arr[Math.floor(rand() * arr.length)];

// ---------- renderer / scene / camera ----------
const canvas = document.getElementById('scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x9fc7e8);
scene.fog = new THREE.Fog(0x9fc7e8, 70, 160);

const camera = new THREE.PerspectiveCamera(52, innerWidth / innerHeight, 0.1, 400);
camera.position.set(30, 24, 36);

const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 2, 0);
controls.enableDamping = true;
controls.dampingFactor = 0.06;
controls.maxPolarAngle = Math.PI * 0.495;
controls.minDistance = 4;
controls.maxDistance = 90;
controls.update();

// ---------- lights ----------
const sun = new THREE.DirectionalLight(0xfff2d8, 2.6);
sun.position.set(30, 42, 18);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -45; sun.shadow.camera.right = 45;
sun.shadow.camera.top = 45; sun.shadow.camera.bottom = -45;
sun.shadow.camera.far = 130; sun.shadow.bias = -0.0004;
scene.add(sun);
const hemi = new THREE.HemisphereLight(0xbfd9ff, 0x4a5a38, 0.75);
scene.add(hemi);
scene.add(new THREE.AmbientLight(0xffffff, 0.15));
const breathLight = new THREE.PointLight(0x66ccff, 0, 30); scene.add(breathLight);

// ---------- procedural canvas textures ----------
function canvasTex(w, h, draw, repeat = [1, 1]) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
const grassTex = canvasTex(512, 512, (g, w, h) => {
  g.fillStyle = '#5d8446'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 9000; i++) {
    g.fillStyle = pick(['#547c3f', '#6b944f', '#4e7339', '#75995a', '#618544']);
    g.fillRect(rand() * w, rand() * h, 2, 3 + rand() * 5);
  }
}, [14, 14]);
const gravelTex = canvasTex(256, 256, (g, w, h) => {
  g.fillStyle = '#c9bfa4'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 2200; i++) {
    g.fillStyle = pick(['#b8ab8c', '#d8cdb2', '#a99a7c', '#e2d9c2', '#8f846c']);
    g.beginPath(); g.arc(rand() * w, rand() * h, 1 + rand() * 3, 0, 7); g.fill();
  }
}, [4, 4]);
const sandTex = canvasTex(256, 256, (g, w, h) => {
  g.fillStyle = '#d9c69a'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 1600; i++) { g.fillStyle = pick(['#cbb586', '#e6d6ae', '#bfab7d']); g.fillRect(rand() * w, rand() * h, 2, 2); }
}, [1, 6]);
const woodTex = canvasTex(256, 256, (g, w, h) => {
  g.fillStyle = '#8a6b44'; g.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y += 4) { g.fillStyle = `rgba(60,40,20,${0.08 + rand() * 0.12})`; g.fillRect(0, y, w, 1); }
  for (let i = 0; i < 12; i++) { g.strokeStyle = 'rgba(70,48,24,.5)'; g.beginPath(); g.moveTo(rand() * w, 0); g.lineTo(rand() * w, h); g.stroke(); }
}, [1, 1]);
const roofTex = canvasTex(256, 128, (g, w, h) => {
  g.fillStyle = '#3c4d57'; g.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y += 16) for (let x = 0; x < w; x += 14) {
    g.fillStyle = pick(['#465862', '#35464f', '#4d606b']); g.beginPath(); g.arc(x + 7, y + 8, 7, 0, 7); g.fill();
    g.strokeStyle = 'rgba(0,0,0,.35)'; g.stroke();
  }
}, [3, 2]);
const shojiTex = canvasTex(256, 256, (g, w, h) => {
  g.fillStyle = '#f3ead2'; g.fillRect(0, 0, w, h);
  g.strokeStyle = '#5a4632'; g.lineWidth = 5;
  for (let x = 0; x <= w; x += 32) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
  for (let y = 0; y <= h; y += 32) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
  g.fillStyle = 'rgba(200,150,60,.25)'; g.fillRect(0, 0, w, h);
});
const scaleTex = canvasTex(256, 256, (g, w, h) => {
  g.fillStyle = '#72806d'; g.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y += 22) for (let x = 0; x < w; x += 22) {
    const gx = x + (y % 44 === 0 ? 11 : 0);
    g.fillStyle = pick(['#82927c', '#64755f', '#8fa086', '#57684f']);
    g.beginPath(); g.ellipse(gx, y + 11, 12, 10, 0, 0, 7); g.fill();
    g.strokeStyle = 'rgba(0,0,0,.4)'; g.stroke();
  }
}, [3, 3]);
const signTex = canvasTex(256, 160, (g, w, h) => {
  g.fillStyle = '#6b4f2e'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#f3ead2'; g.font = 'bold 64px serif'; g.textAlign = 'center';
  g.fillText('庭園', w / 2, 82);
  g.font = '22px serif'; g.fillText('KYŌTEI GARDEN', w / 2, 128);
});
const fallTex = canvasTex(64, 256, (g, w, h) => {
  g.clearRect(0, 0, w, h);
  for (let y = 0; y < h; y += 8) { g.fillStyle = `rgba(220,245,255,${0.35 + rand() * 0.5})`; g.fillRect(8 + rand() * 8, y, 6, 5); g.fillRect(34 + rand() * 8, y + 4, 6, 5); }
}, [1, 1]);

// ---------- shared materials ----------
const M = {
  grass: new THREE.MeshStandardMaterial({ map: grassTex, roughness: 1 }),
  gravel: new THREE.MeshStandardMaterial({ map: gravelTex, roughness: 1 }),
  sand: new THREE.MeshStandardMaterial({ map: sandTex, roughness: 1 }),
  wood: new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.85 }),
  woodDark: new THREE.MeshStandardMaterial({ color: 0x5d4630, roughness: 0.9 }),
  roof: new THREE.MeshStandardMaterial({ map: roofTex, roughness: 0.8 }),
  stone: new THREE.MeshStandardMaterial({ color: 0x9a9a94, roughness: 0.95, flatShading: true }),
  stoneSmooth: new THREE.MeshStandardMaterial({ color: 0xa8a8a0, roughness: 0.9 }),
  white: new THREE.MeshStandardMaterial({ color: 0xf2ecdc, roughness: 0.9 }),
  red: new THREE.MeshStandardMaterial({ color: 0xc0392b, roughness: 0.6 }),
  vermillion: new THREE.MeshStandardMaterial({ color: 0xd84a2a, roughness: 0.55 }),
  black: new THREE.MeshStandardMaterial({ color: 0x232323, roughness: 0.8 }),
  gold: new THREE.MeshStandardMaterial({ color: 0xd4af37, roughness: 0.35, metalness: 0.7 }),
  trunk: new THREE.MeshStandardMaterial({ color: 0x6b4a30, roughness: 1 }),
  shoji: new THREE.MeshStandardMaterial({ map: shojiTex, roughness: 0.9 }),
  water: new THREE.MeshPhysicalMaterial({ color: 0x2e7d8a, transparent: true, opacity: 0.82, roughness: 0.12, metalness: 0.05 }),
  leaf: new THREE.MeshStandardMaterial({ color: 0x3e7a34, roughness: 1, side: THREE.DoubleSide }),
  pineLeaf: new THREE.MeshStandardMaterial({ color: 0x2e5d2a, roughness: 1, flatShading: true }),
  cherry: new THREE.MeshStandardMaterial({ color: 0xf2a9c4, roughness: 1, flatShading: true }),
  cherry2: new THREE.MeshStandardMaterial({ color: 0xf7c9da, roughness: 1, flatShading: true }),
  maple: new THREE.MeshStandardMaterial({ color: 0xb8432a, roughness: 1, flatShading: true }),
  maple2: new THREE.MeshStandardMaterial({ color: 0xd97a2e, roughness: 1, flatShading: true }),
  shrub: new THREE.MeshStandardMaterial({ color: 0x4a7d3a, roughness: 1, flatShading: true }),
  bamboo: new THREE.MeshStandardMaterial({ color: 0x5fa843, roughness: 0.7 }),
  bambooDark: new THREE.MeshStandardMaterial({ color: 0x3e7d2e, roughness: 0.8 }),
  lily: new THREE.MeshStandardMaterial({ color: 0x3f8f3a, roughness: 0.8, side: THREE.DoubleSide }),
  skin: new THREE.MeshStandardMaterial({ map: scaleTex, color: 0xe8f0e4, roughness: 0.9 }),
  skinDark: new THREE.MeshStandardMaterial({ color: 0x55644f, roughness: 0.9 }),
  belly: new THREE.MeshStandardMaterial({ color: 0xb8bfa8, roughness: 0.9 }),
  claw: new THREE.MeshStandardMaterial({ color: 0xe8e2d0, roughness: 0.4 }),
  eye: new THREE.MeshStandardMaterial({ color: 0xffe28a, emissive: 0xffcc33, emissiveIntensity: 2.2 }),
  lanternGlow: new THREE.MeshStandardMaterial({ color: 0xffc978, emissive: 0xffa63d, emissiveIntensity: 0.4 }),
  cloud: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, transparent: true, opacity: 0.92 }),
  mountain: new THREE.MeshStandardMaterial({ color: 0x5d7263, roughness: 1, flatShading: true }),
  snow: new THREE.MeshStandardMaterial({ color: 0xf4f7f7, roughness: 0.9, flatShading: true }),
};
const GEO = {
  box: new THREE.BoxGeometry(1, 1, 1),
  sph: new THREE.SphereGeometry(1, 12, 10),
  ico: new THREE.IcosahedronGeometry(1, 0),
  dodeca: new THREE.DodecahedronGeometry(1, 1),
  cone: new THREE.ConeGeometry(1, 1, 10),
  cyl: new THREE.CylinderGeometry(1, 1, 1, 10),
};
Object.values(GEO).forEach(g => g.userData.shared = true);

// ---------- mesh helpers ----------
function mesh(geo, mat, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z); m.scale.set(sx, sy, sz);
  m.castShadow = true; m.receiveShadow = true;
  return m;
}
const box = (mat, x, y, z, sx, sy, sz) => mesh(GEO.box, mat, x, y, z, sx, sy, sz);
const sph = (mat, x, y, z, r, sy = 1, sz = 1) => mesh(GEO.sph, mat, x, y, z, r, r * sy, r * sz);
const cyl = (mat, x, y, z, rTop, rBot, h, seg = 10) => {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, h, seg), mat);
  m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; return m;
};
const cone = (mat, x, y, z, r, h, seg = 10) => {
  const m = new THREE.Mesh(new THREE.ConeGeometry(r, h, seg), mat);
  m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; return m;
};
function roof4(radius, height, mat = M.roof) {
  // 4-sided flared roof (pagoda / tea-house style)
  const g = new THREE.Group();
  const main = cone(mat, 0, height / 2, 0, radius, height, 4);
  main.rotation.y = Math.PI / 4; main.scale.z = 0.82; g.add(main);
  const skirt = cone(mat, 0, 0.12, 0, radius * 1.18, 0.28, 4);
  skirt.rotation.y = Math.PI / 4; skirt.scale.z = 0.82; g.add(skirt);
  return g;
}

// ---------- world state (rebuilt on reset) ----------
let gardenGroup = null;
let destructibles = [], dying = [], debrisArr = [], particles = [], shockwaves = [];
let kois = [], ripples = [], butterflies = [], petalPoints = null;
let clouds = [];
let godzilla = null, gParts = null, gState = null, beamMesh = null, beamGlow = null;
let shake = 0, followCam = false, soundOn = true, isDusk = false;
let glowLevel = 0.4;
let breathCooldown = 0, autoBreathTimer = 6;

// day / dusk targets (lerped each frame)
const skyCur = { bg: new THREE.Color(0x9fc7e8), sun: new THREE.Color(0xfff2d8), sunI: 2.6, hemiI: 0.75, glow: 0.4 };
const skyTgt = { bg: new THREE.Color(0x9fc7e8), sun: new THREE.Color(0xfff2d8), sunI: 2.6, hemiI: 0.75, glow: 0.4, sunPos: new THREE.Vector3(30, 42, 18) };

// ---------- audio (all synthesized, no assets) ----------
let actx = null, masterGain = null;
function initAudio() {
  if (actx || !soundOn) return;
  try {
    actx = new (window.AudioContext || window.webkitAudioContext)();
    masterGain = actx.createGain(); masterGain.gain.value = 0.5; masterGain.connect(actx.destination);
  } catch { /* audio unavailable */ }
}
function noiseBuffer(dur) {
  const b = actx.createBuffer(1, actx.sampleRate * dur, actx.sampleRate);
  const d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return b;
}
function sfxNoise(dur, { type = 'lowpass', freq = 400, gain = 0.6, sweepTo } = {}) {
  if (!actx || !soundOn) return;
  const src = actx.createBufferSource(); src.buffer = noiseBuffer(dur);
  const f = actx.createBiquadFilter(); f.type = type; f.frequency.value = freq;
  if (sweepTo) f.frequency.exponentialRampToValueAtTime(sweepTo, actx.currentTime + dur);
  const g = actx.createGain(); g.gain.setValueAtTime(gain, actx.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, actx.currentTime + dur);
  src.connect(f).connect(g).connect(masterGain); src.start();
}
function sfxTone(f0, f1, dur, type = 'sine', gain = 0.5) {
  if (!actx || !soundOn) return;
  const o = actx.createOscillator(); o.type = type;
  o.frequency.setValueAtTime(f0, actx.currentTime);
  o.frequency.exponentialRampToValueAtTime(Math.max(f1, 1), actx.currentTime + dur);
  const g = actx.createGain(); g.gain.setValueAtTime(gain, actx.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, actx.currentTime + dur);
  o.connect(g).connect(masterGain); o.start(); o.stop(actx.currentTime + dur);
}
const sfxRoar = () => { sfxTone(90, 38, 1.6, 'sawtooth', 0.7); sfxTone(60, 30, 1.8, 'square', 0.35); sfxNoise(1.5, { freq: 500, sweepTo: 120, gain: 0.5 }); };
const sfxThud = () => { sfxTone(70, 28, 0.35, 'sine', 0.9); sfxNoise(0.25, { freq: 180, gain: 0.5 }); };
const sfxCrash = () => { sfxNoise(0.7, { type: 'bandpass', freq: 900, sweepTo: 200, gain: 0.8 }); sfxTone(120, 40, 0.5, 'triangle', 0.4); };
const sfxBreath = () => { sfxNoise(1.2, { type: 'highpass', freq: 800, gain: 0.5 }); sfxTone(220, 90, 1.1, 'sawtooth', 0.25); };
const sfxSplash = () => sfxNoise(0.6, { type: 'bandpass', freq: 1200, sweepTo: 500, gain: 0.4 });

// ---------- UI ----------
const $ = id => document.getElementById(id);
let toastTimer = null;
function toast(msg) {
  const t = $('toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 2600);
}
function banner(jp, title, sub, ms = 2800) {
  $('bannerJp').textContent = jp; $('bannerTitle').textContent = title; $('bannerSub').textContent = sub;
  $('banner').classList.add('show');
  setTimeout(() => $('banner').classList.remove('show'), ms);
}
function updateStats() {
  const dead = destructibles.filter(d => d.destroyed).length;
  const pct = destructibles.length ? Math.round(dead / destructibles.length * 100) : 0;
  $('pctBar').style.width = pct + '%';
  $('pctLabel').textContent = pct + '%';
  $('countLabel').textContent = `${dead} / ${destructibles.length} objects destroyed`;
}

// ---------- effects ----------
function spawnBurst(pos, { count = 16, colors = [0xcbb98a], speed = 3, up = 2.5, size = 0.14, life = 1.1, gravity = -4, grow = 1.6 } = {}) {
  for (let i = 0; i < count; i++) {
    const mat = new THREE.MeshBasicMaterial({ color: pick(colors), transparent: true, opacity: 0.9 });
    const m = new THREE.Mesh(GEO.sph, mat);
    m.position.copy(pos).add(new THREE.Vector3(rr(-0.3, 0.3), rr(0, 0.3), rr(-0.3, 0.3)));
    m.scale.setScalar(size * rr(0.6, 1.5));
    scene.add(m);
    particles.push({
      mesh: m, life: 0, maxLife: life * rr(0.6, 1.3),
      vel: new THREE.Vector3(rr(-1, 1) * speed, rr(0.3, 1) * up, rr(-1, 1) * speed),
      gravity, grow, baseScale: m.scale.x,
    });
  }
}
function spawnDebris(pos, { count = 22, palette = [0x8a6b44, 0x9a9a94, 0x3c4d57, 0xc0392b], size = 0.5, speed = 5 } = {}) {
  for (let i = 0; i < count; i++) {
    const mat = new THREE.MeshStandardMaterial({ color: pick(palette), roughness: 0.9, flatShading: true });
    const m = new THREE.Mesh(pick([GEO.box, GEO.ico]), mat);
    m.position.copy(pos).add(new THREE.Vector3(rr(-1, 1), rr(-0.5, 1.5), rr(-1, 1)));
    m.scale.setScalar(size * rr(0.5, 1.6));
    m.rotation.set(rand() * 3, rand() * 3, rand() * 3);
    m.castShadow = true; scene.add(m);
    debrisArr.push({ mesh: m, vel: new THREE.Vector3(rr(-1, 1) * speed, rr(2, 6.5), rr(-1, 1) * speed), ang: new THREE.Vector3(rr(-6, 6), rr(-6, 6), rr(-6, 6)), life: 0 });
  }
}
function spawnShockwave(pos, radius = 6, color = 0xd8c9a0) {
  const m = new THREE.Mesh(new THREE.RingGeometry(0.85, 1, 40),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.position.set(pos.x, 0.18, pos.z); m.scale.setScalar(0.5);
  scene.add(m);
  shockwaves.push({ mesh: m, life: 0, maxLife: 0.75, radius });
}
function spawnRubble(pos, kind) {
  const g = new THREE.Group(); g.position.copy(pos);
  const palette = kind === 'pagoda' ? [M.stone, M.white, M.red, M.roof] : kind === 'house' ? [M.wood, M.white, M.roof] : [M.wood, M.stone];
  for (let i = 0; i < 7; i++) {
    const p = box(pick(palette), rr(-2, 2), rr(0.1, 0.4), rr(-2, 2), rr(0.8, 2.2), rr(0.25, 0.6), rr(0.8, 2));
    p.rotation.y = rand() * 3; g.add(p);
  }
  for (let i = 0; i < 4; i++) g.add(mesh(GEO.ico, M.stone, rr(-2, 2), 0.25, rr(-2, 2), rr(0.4, 0.8), rr(0.25, 0.45), rr(0.4, 0.8)));
  scene.add(g);
  return g;
}
function clearEffects() {
  [...debrisArr, ...particles, ...shockwaves].forEach(e => { scene.remove(e.mesh); if (e.mesh.material?.dispose) e.mesh.material.dispose(); });
  debrisArr = []; particles = []; shockwaves = []; dying = [];
}

// ---------- destructible registry ----------
function register(group, name, radius, kind = 'tip') {
  const d = { group, name, radius, kind, destroyed: false, pos: group.position.clone() };
  destructibles.push(d);
  return d;
}
function destroyDestructible(d, cause = 'stomp') {
  if (d.destroyed) return;
  d.destroyed = true;
  const p = d.pos.clone(); p.y += 0.6;
  sfxCrash();
  shake = Math.min(shake + (d.kind === 'collapse' ? 0.55 : 0.22), 1);
  if (d.kind === 'collapse') {
    spawnDebris(p, { count: 34, size: 0.65, speed: 6.5, palette: d.name.includes('Pagoda') ? [0x9a9a94, 0xf2ecdc, 0xc0392b, 0x3c4d57, 0xd4af37] : [0x8a6b44, 0xf2ecdc, 0x3c4d57, 0x9a9a94] });
    spawnBurst(p, { count: 26, colors: [0x9a8a70, 0x6b5d49, 0x4a4438], speed: 4, up: 4, size: 0.3, life: 1.6, gravity: -1.2, grow: 2.2 });
    spawnShockwave(p, 8);
    spawnRubble(d.pos, d.name.includes('Pagoda') ? 'pagoda' : d.name.includes('Tea') ? 'house' : 'deck');
    d.group.visible = false;
    toast(`💥 ${d.name} destroyed!`);
  } else if (d.kind === 'rock') {
    spawnDebris(p, { count: 6, size: 0.7, speed: 4, palette: [0x9a9a94, 0x7d7d76, 0xaaaaa2] });
    d.group.visible = false;
    toast(`🪨 ${d.name} smashed`);
  } else { // tip over
    dying.push({ obj: d.group, axis: new THREE.Vector3(rr(-1, 1), 0, rr(-1, 1)).normalize(), angle: 0, target: rr(1.25, 1.5), speed: rr(1.8, 2.6) });
    if (d.name.includes('tree') || d.name.includes('Cherry') || d.name.includes('Pine') || d.name.includes('Maple')) {
      spawnBurst(p, { count: 20, colors: d.name.includes('Cherry') ? [0xf2a9c4, 0xf7c9da] : d.name.includes('Maple') ? [0xb8432a, 0xd97a2e] : [0x3e7a34, 0x2e5d2a], speed: 2.5, up: 2, size: 0.16, life: 1.4, gravity: -2 });
    }
    spawnBurst(p, { count: 10, colors: [0xcbb98a, 0xa8976e], speed: 2, up: 1.5, size: 0.2, life: 0.9 });
    toast(`💥 ${d.name} destroyed`);
  }
  updateStats();
  if (destructibles.every(x => x.destroyed)) {
    setTimeout(() => {
      banner('破壊', 'Garden Destroyed', 'Every last lantern, tree and roof — gone.', 4200);
      roar();
    }, 900);
  }
}

// ---------- garden builders ----------
function makePath(points, width = 2.2) {
  const pos = [], idx = [];
  points.forEach((p, i) => {
    const next = points[Math.min(i + 1, points.length - 1)], prev = points[Math.max(i - 1, 0)];
    const dir = new THREE.Vector2(next[0] - prev[0], next[1] - prev[1]).normalize();
    const perp = new THREE.Vector2(-dir.y, dir.x).multiplyScalar(width / 2);
    pos.push(p[0] - perp.x, 0.035, p[1] - perp.y, p[0] + perp.x, 0.035, p[1] + perp.y);
    if (i > 0) { const a = (i - 1) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.Mesh(g, M.sand); m.receiveShadow = true; return m;
}
function steppingStones(points, count) {
  const g = new THREE.Group();
  for (let i = 0; i < count; i++) {
    const t = i / (count - 1);
    const seg = Math.min(Math.floor(t * (points.length - 1)), points.length - 2);
    const f = t * (points.length - 1) - seg;
    const x = points[seg][0] + (points[seg + 1][0] - points[seg][0]) * f + (i % 2 ? 0.45 : -0.45);
    const z = points[seg][1] + (points[seg + 1][1] - points[seg][1]) * f;
    g.add(cyl(M.stoneSmooth, x, 0.05, z, 0.55, 0.6, 0.1, 12));
  }
  return g;
}
function gravelPatch(x, z, rx, rz) {
  const m = new THREE.Mesh(new THREE.CircleGeometry(1, 28), M.gravel);
  m.rotation.x = -Math.PI / 2; m.position.set(x, 0.025, z); m.scale.set(rx, rz, 1);
  m.receiveShadow = true; return m;
}
function makePagoda() {
  const g = new THREE.Group();
  g.add(box(M.stoneSmooth, 0, 0.25, 0, 7.4, 0.5, 7.4));
  let y = 0.5;
  for (let i = 0; i < 5; i++) {
    const w = 5.4 - i * 0.6;
    g.add(box(M.white, 0, y + 0.95, 0, w, 1.9, w));
    for (const sx of [-1, 1]) for (const sz of [-1, 1])
      g.add(box(M.red, sx * (w / 2 - 0.12), y + 0.95, sz * (w / 2 - 0.12), 0.28, 1.9, 0.28));
    g.add(box(M.black, 0, y + 1.1, w / 2 + 0.02, w * 0.55, 0.9, 0.06));
    g.add(box(M.black, 0, y + 1.1, -w / 2 - 0.02, w * 0.55, 0.9, 0.06));
    const roof = roof4(w * 0.82, 0.85); roof.position.y = y + 1.9; g.add(roof);
    g.add(sph(M.gold, 0, y + 2.75, 0, 0.16));
    y += 2.75;
  }
  g.add(cyl(M.gold, 0, y + 0.5, 0, 0.07, 0.07, 1.1));
  g.add(sph(M.gold, 0, y + 1.15, 0, 0.28));
  for (let i = 0; i < 3; i++) g.add(box(M.stoneSmooth, 0, 0.12 + i * 0.12, 4.1 + i * 0.5, 1.6, 0.12, 0.6));
  return g;
}
function makeTeaHouse() {
  const g = new THREE.Group();
  g.add(box(M.woodDark, 0, 0.2, 0, 6.4, 0.4, 5.2));
  g.add(box(M.shoji, 0, 1.55, 0, 5.4, 2.7, 4.4));
  for (const sx of [-1, 1]) for (const sz of [-1, 1])
    g.add(box(M.woodDark, sx * 2.6, 1.55, sz * 2.1, 0.3, 2.7, 0.3));
  g.add(box(M.woodDark, 0, 2.95, 0, 6.2, 0.25, 5.0));
  const roof = roof4(4.6, 1.5); roof.position.y = 3.1; g.add(roof);
  g.add(box(M.woodDark, 0, 4.75, 0, 1.4, 0.22, 0.5));
  g.add(box(M.black, 0, 1.1, 2.22, 1.6, 1.7, 0.06));
  g.add(box(M.stoneSmooth, 0, 0.1, 3.1, 1.2, 0.2, 0.6));
  return g;
}
function makeTorii() {
  const g = new THREE.Group();
  for (const sx of [-1, 1]) {
    g.add(cyl(M.vermillion, sx * 2.3, 2.5, 0, 0.3, 0.34, 5, 12));
    const cap = box(M.black, sx * 2.3, 5.15, 0, 0.7, 0.18, 0.7); g.add(cap);
  }
  const top = box(M.vermillion, 0, 5.35, 0, 6.6, 0.42, 0.65); g.add(top);
  g.add(box(M.vermillion, -3.25, 5.25, 0, 0.5, 0.18, 0.6)).rotation.z = 0.22;
  g.add(box(M.vermillion, 3.25, 5.25, 0, 0.5, 0.18, 0.6)).rotation.z = -0.22;
  g.add(box(M.vermillion, 0, 4.0, 0, 5.0, 0.32, 0.4));
  g.add(box(M.black, 0, 4.62, 0, 0.5, 0.55, 0.08));
  return g;
}
function makeLantern() {
  const g = new THREE.Group();
  g.add(box(M.stone, 0, 0.2, 0, 0.65, 0.4, 0.65));
  g.add(cyl(M.stone, 0, 0.75, 0, 0.14, 0.18, 0.7, 8));
  g.add(box(M.lanternGlow, 0, 1.25, 0, 0.45, 0.42, 0.45));
  const cap = cone(M.stone, 0, 1.68, 0, 0.5, 0.35, 4); cap.rotation.y = Math.PI / 4; g.add(cap);
  g.add(sph(M.stone, 0, 1.95, 0, 0.12));
  return g;
}
function makePine() {
  const g = new THREE.Group();
  let x = 0, y = 0, lean = 0.14;
  for (let i = 0; i < 3; i++) {
    const seg = cyl(M.trunk, x, y + 0.9, 0, 0.22 - i * 0.04, 0.3 - i * 0.04, 1.8, 8);
    seg.rotation.z = lean * (i % 2 ? -1 : 1); g.add(seg);
    x += lean * 1.4 * (i % 2 ? -1 : 1); y += 1.7;
  }
  [[0, 3.4, 2.1, 0.5], [0.5, 4.4, 1.6, 0.45], [-0.4, 5.3, 1.2, 0.4]].forEach(([fx, fy, fr, flat]) =>
    g.add(mesh(GEO.dodeca, M.pineLeaf, fx, fy, 0, fr, fr * flat, fr * 0.9)));
  return g;
}
function makeCherry() {
  const g = new THREE.Group();
  g.add(cyl(M.trunk, 0, 1.4, 0, 0.22, 0.38, 2.8, 8));
  for (let i = 0; i < 3; i++) {
    const b = cyl(M.trunk, Math.cos(i * 2.1) * 0.8, 3.1, Math.sin(i * 2.1) * 0.8, 0.09, 0.14, 1.6, 6);
    b.rotation.set(Math.sin(i * 2.1) * 0.5, 0, Math.cos(i * 2.1) * 0.5); g.add(b);
  }
  const blobs = [[0, 4.2, 0, 1.7], [1.1, 3.6, 0.4, 1.2], [-1.1, 3.8, -0.3, 1.25], [0.3, 3.4, -1.0, 1.1], [-0.4, 3.3, 1.0, 1.05], [0.6, 5.0, -0.2, 1.1]];
  blobs.forEach(([x, y, z, r]) => g.add(mesh(GEO.dodeca, pick([M.cherry, M.cherry2]), x, y, z, r, r * 0.85, r * 0.85)));
  return g;
}
function makeMaple() {
  const g = new THREE.Group();
  g.add(cyl(M.trunk, 0, 1.2, 0, 0.2, 0.34, 2.4, 8));
  [[0, 3.2, 0, 1.5], [0.9, 2.7, 0.3, 1.05], [-0.9, 2.8, -0.2, 1.1], [0, 2.6, 0.9, 0.95]].forEach(([x, y, z, r]) =>
    g.add(mesh(GEO.dodeca, pick([M.maple, M.maple2]), x, y, z, r, r * 0.8, r * 0.8)));
  return g;
}
function makeShrub(flower) {
  const g = new THREE.Group();
  g.add(mesh(GEO.dodeca, M.shrub, 0, 0.55, 0, 0.85, 0.6, 0.85));
  g.add(mesh(GEO.dodeca, M.shrub, 0.6, 0.4, 0.3, 0.55, 0.4, 0.55));
  if (flower) for (let i = 0; i < 9; i++) {
    const a = rand() * Math.PI * 2, r = rr(0.3, 0.8);
    g.add(sph(pick([M.cherry, M.maple, M.cherry2]), Math.cos(a) * r, rr(0.55, 0.95), Math.sin(a) * r, 0.11));
  }
  return g;
}
function makeBambooGrove() {
  const g = new THREE.Group();
  for (let i = 0; i < 18; i++) {
    const x = rr(-3, 3), z = rr(-2.5, 2.5), h = rr(4.5, 7.5);
    const stalk = cyl(M.bamboo, x, h / 2, z, 0.08, 0.1, h, 8); stalk.rotation.z = rr(-0.04, 0.04); g.add(stalk);
    for (let ny = 1.1; ny < h; ny += 1.1) {
      const node = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.025, 6, 10), M.bambooDark);
      node.rotation.x = Math.PI / 2; node.position.set(x, ny, z); g.add(node);
    }
    for (let l = 0; l < 3; l++) {
      const leaf = mesh(GEO.box, M.leaf, x + rr(-0.3, 0.3), h - rr(0, 0.8), z + rr(-0.3, 0.3), 1.1, 0.03, 0.28);
      leaf.rotation.set(rr(-0.6, 0.6), rand() * Math.PI, rr(-0.6, 0.6)); g.add(leaf);
    }
  }
  return g;
}
function makeRock(size = 1) {
  const g = new THREE.Group();
  const r = mesh(GEO.ico, M.stone, 0, size * 0.45, 0, size, size * 0.75, size * rr(0.7, 1));
  r.rotation.set(rand() * 3, rand() * 3, rand() * 3); g.add(r);
  if (rand() > 0.5) g.add(mesh(GEO.dodeca, M.shrub, size * 0.3, size * 0.9, 0, size * 0.4, size * 0.25, size * 0.4));
  return g;
}
function makeFenceSegment(len = 6) {
  const g = new THREE.Group();
  const n = Math.max(2, Math.round(len / 2));
  for (let i = 0; i <= n; i++) g.add(box(M.wood, -len / 2 + (len / n) * i, 0.55, 0, 0.16, 1.1, 0.16));
  g.add(box(M.wood, 0, 0.85, 0, len, 0.14, 0.1));
  g.add(box(M.wood, 0, 0.4, 0, len, 0.14, 0.1));
  return g;
}
function makeHedge(len = 4) {
  const g = new THREE.Group();
  g.add(box(M.shrub, 0, 0.55, 0, len, 1.1, 0.8));
  for (let i = 0; i < Math.round(len); i++) g.add(sph(M.shrub, -len / 2 + i + 0.5, 1.15, 0, 0.42, 0.7));
  return g;
}
function makeBench() {
  const g = new THREE.Group();
  for (const sx of [-1, 1]) g.add(box(M.woodDark, sx * 0.9, 0.25, 0, 0.15, 0.5, 0.6));
  g.add(box(M.wood, 0, 0.55, 0, 2.2, 0.1, 0.6));
  g.add(box(M.wood, 0, 0.55, 0.35, 2.2, 0.08, 0.14));
  g.add(box(M.wood, 0, 0.9, -0.3, 2.2, 0.45, 0.08));
  return g;
}
function makeSign() {
  const g = new THREE.Group();
  g.add(cyl(M.woodDark, 0, 0.8, 0, 0.09, 0.11, 1.6, 8));
  const board = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.0, 0.08), new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.9 }));
  board.position.y = 1.75; board.castShadow = true; g.add(board);
  return g;
}
function makeBridge() {
  const g = new THREE.Group();
  const planks = [];
  for (let i = 0; i < 8; i++) {
    const t = i / 7, z = -5 + t * 10, y = 0.25 + Math.sin(t * Math.PI) * 1.15;
    const p = box(M.wood, 0, y, z, 2.2, 0.14, 1.05);
    p.rotation.x = -Math.cos(t * Math.PI) * 0.32; g.add(p); planks.push(p);
  }
  for (const sx of [-1, 1]) {
    for (let i = 0; i < 8; i += 2) {
      const t = i / 7, z = -5 + t * 10, y = 0.25 + Math.sin(t * Math.PI) * 1.15;
      g.add(box(M.woodDark, sx * 1.05, y + 0.5, z, 0.12, 1.0, 0.12));
    }
    for (let i = 0; i < 7; i++) {
      const t1 = i / 7, t2 = (i + 1) / 7;
      const z1 = -5 + t1 * 10, z2 = -5 + t2 * 10;
      const y1 = 0.25 + Math.sin(t1 * Math.PI) * 1.15 + 1.0, y2 = 0.25 + Math.sin(t2 * Math.PI) * 1.15 + 1.0;
      const rail = box(M.wood, sx * 1.05, (y1 + y2) / 2, (z1 + z2) / 2, 0.1, 0.12, Math.hypot(z2 - z1, y2 - y1) + 0.2);
      rail.rotation.x = Math.atan2(y2 - y1, z2 - z1); g.add(rail);
    }
  }
  g.add(box(M.stone, 0, 0.2, -5.4, 3.2, 0.4, 1.2));
  g.add(box(M.stone, 0, 0.2, 5.4, 3.2, 0.4, 1.2));
  return g;
}
function makeDeck() {
  const g = new THREE.Group();
  for (let i = 0; i < 6; i++) g.add(box(M.wood, 0, 0.5, -1.2 + i * 0.5, 4.6, 0.12, 0.42));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.add(box(M.woodDark, sx * 2.2, 0.25, sz * 1.3, 0.2, 0.5, 0.2));
  for (const sx of [-1, 1]) { g.add(box(M.wood, sx * 2.2, 1.0, 0, 0.12, 0.1, 2.8)); g.add(box(M.woodDark, sx * 2.2, 0.6, 0, 0.12, 0.9, 0.12)); }
  return g;
}
function makeMonument() {
  const g = new THREE.Group();
  g.add(box(M.stoneSmooth, 0, 0.4, 0, 1.0, 0.8, 0.7));
  const pillar = box(M.stoneSmooth, 0, 1.6, 0, 0.7, 1.7, 0.5); pillar.rotation.z = 0.05; g.add(pillar);
  g.add(box(M.stoneSmooth, 0, 2.55, 0, 1.1, 0.2, 0.6));
  return g;
}

// ---------- static scenery (never destroyed) ----------
function buildStaticScenery() {
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(170, 170), M.grass);
  ground.rotation.x = -Math.PI / 2; ground.position.y = -0.22; ground.receiveShadow = true; scene.add(ground);

  // distant mountains
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + 0.3, r = rr(62, 78), h = rr(14, 26), rad = rr(14, 26);
    const m = cone(M.mountain, Math.cos(a) * r, h / 2 - 0.2, Math.sin(a) * r, rad, h, 6);
    scene.add(m);
    scene.add(cone(M.snow, Math.cos(a) * r, h - h * 0.14, Math.sin(a) * r, rad * 0.32, h * 0.3, 6));
  }
  // clouds
  for (let i = 0; i < 6; i++) {
    const c = new THREE.Group();
    for (let j = 0; j < 4; j++) c.add(sph(M.cloud, j * 2.2 - 3.3, rr(-0.3, 0.4), rr(-0.6, 0.6), rr(1.4, 2.2), 0.55));
    c.position.set(rr(-60, 60), rr(22, 32), rr(-55, 55));
    clouds.push(c); scene.add(c);
  }
}

// ---------- the garden ----------
function buildGarden() {
  _seed = 20261219; // deterministic layout
  destructibles = []; kois = []; ripples = []; butterflies = [];
  gardenGroup = new THREE.Group(); scene.add(gardenGroup);
  const add = (obj, x, z, rotY = 0) => { obj.position.set(x, 0, z); obj.rotation.y = rotY; gardenGroup.add(obj); return obj; };
  const place = (builder, x, z, name, radius, kind, rotY = 0) => register(add(builder(), x, z, rotY), name, radius, kind);

  // garden plot + border
  const plot = box(M.gravel, 0, -0.2, 0, 66, 0.4, 50); plot.receiveShadow = true; gardenGroup.add(plot);
  // re-cover centre with lawn so gravel only reads as border apron
  const lawn = new THREE.Mesh(new THREE.PlaneGeometry(62, 46), M.grass);
  lawn.rotation.x = -Math.PI / 2; lawn.position.y = 0.01; lawn.receiveShadow = true; gardenGroup.add(lawn);
  for (const [x, z, sx, sz] of [[0, -24.4, 66, 0.8], [0, 24.4, 66, 0.8], [-32.4, 0, 0.8, 49], [32.4, 0, 0.8, 49]])
    gardenGroup.add(box(M.stoneSmooth, x, 0.3, z, sx, 0.6, sz));

  // paths
  gardenGroup.add(makePath([[0, 24], [0, 14], [0, 6], [-4, 0], [-10, -6], [-16, -10]]));
  gardenGroup.add(makePath([[0, 14], [2, 6], [6, 2], [10, 2]]));
  gardenGroup.add(makePath([[10, 2], [14, -4], [17, -10]]));
  gardenGroup.add(makePath([[0, 6], [0, 0], [6, -2]]));
  gardenGroup.add(steppingStones([[0, 24], [0, 14], [0, 6], [-4, 0], [-10, -6], [-16, -10]], 14));
  gardenGroup.add(steppingStones([[10, 2], [14, -4], [17, -10]], 6));

  // gravel aprons
  gardenGroup.add(gravelPatch(-18, -12, 6.5, 6.5));
  gardenGroup.add(gravelPatch(18, -13, 6, 5.5));
  gardenGroup.add(gravelPatch(10, 4, 11.5, 9));

  // pond
  const basin = new THREE.Mesh(new THREE.CircleGeometry(1, 36), new THREE.MeshStandardMaterial({ color: 0x3a5a52, roughness: 1 }));
  basin.rotation.x = -Math.PI / 2; basin.position.set(10, 0.03, 4); basin.scale.set(9, 6.5, 1); gardenGroup.add(basin);
  const water = new THREE.Mesh(new THREE.CircleGeometry(1, 36), M.water);
  water.rotation.x = -Math.PI / 2; water.position.set(10, 0.12, 4); water.scale.set(8.6, 6.1, 1); gardenGroup.add(water);
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const rock = makeRock(rr(0.5, 0.9));
    rock.position.set(10 + Math.cos(a) * 9.2, 0, 4 + Math.sin(a) * 6.7);
    rock.rotation.y = rand() * 3; gardenGroup.add(rock);
  }
  for (let i = 0; i < 7; i++) {
    const pad = new THREE.Mesh(new THREE.CircleGeometry(rr(0.35, 0.6), 10), M.lily);
    pad.rotation.x = -Math.PI / 2; pad.position.set(10 + rr(-6, 6), 0.15, 4 + rr(-4, 4)); gardenGroup.add(pad);
    if (i % 2 === 0) { const f = sph(M.cherry2, pad.position.x, 0.22, pad.position.z, 0.14); gardenGroup.add(f); }
  }
  // koi
  const koiColors = [0xe8732a, 0xf2f2f2, 0xe8732a, 0x2a2a2a, 0xf2a03a, 0xe8732a];
  koiColors.forEach((c, i) => {
    const fish = new THREE.Group();
    const body = mesh(GEO.sph, new THREE.MeshStandardMaterial({ color: c, roughness: 0.5 }), 0, 0, 0, 0.22, 0.14, 0.55);
    fish.add(body);
    const tail = mesh(GEO.box, new THREE.MeshStandardMaterial({ color: c, roughness: 0.5, side: THREE.DoubleSide }), 0, 0, -0.6, 0.03, 0.3, 0.35);
    fish.add(tail);
    fish.userData = { phase: (i / koiColors.length) * Math.PI * 2, speed: rr(0.12, 0.2), rx: rr(3, 6.5), rz: rr(2, 4.5), tail };
    kois.push(fish); gardenGroup.add(fish);
  });
  for (let i = 0; i < 5; i++) {
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.5, 24),
      new THREE.MeshBasicMaterial({ color: 0xdff4f8, transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2; ring.position.set(10 + rr(-5, 5), 0.16, 4 + rr(-3.5, 3.5));
    ripples.push({ mesh: ring, life: rand() }); gardenGroup.add(ring);
  }
  // waterfall (decorative, at pond's west edge)
  for (let i = 0; i < 4; i++) gardenGroup.add(mesh(GEO.ico, M.stone, -1.2 + rr(-0.4, 0.4), 0.35 + i * 0.4, 2.6 + rr(-0.3, 0.3), 0.8, 0.6, 0.8));
  const fall = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.7),
    new THREE.MeshBasicMaterial({ map: fallTex, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false }));
  fall.position.set(-1.1, 0.85, 3.4); fall.rotation.y = 0.3; gardenGroup.add(fall);
  gardenGroup.userData.waterfall = fall;

  // landmarks
  place(makeTorii, 0, 22.5, 'Torii gate', 3.6, 'tip');
  place(makePagoda, -18, -12, 'Five-storey pagoda', 4.6, 'collapse');
  place(makeTeaHouse, 18, -13, 'Tea house', 4.2, 'collapse');
  place(makeBridge, 10, 4, 'Moon bridge', 3.4, 'collapse'); // spans z −1…9 across pond
  place(makeDeck, 20.5, 4, 'Pond deck', 3.2, 'collapse', -Math.PI / 2);
  place(makeMonument, -8, -18, 'Stone monument', 1.4, 'tip');

  // lanterns along paths
  const lanternSpots = [[-1.6, 19], [1.6, 15], [-1.6, 10], [1.6, 7], [-5.5, -2], [-12, -7.5], [3.5, 3], [13.5, -1], [16.5, -6.5], [22, -11], [-14, -7], [14, 8]];
  lanternSpots.forEach(([x, z], i) => place(makeLantern, x, z, `Stone lantern ${i + 1}`, 1.2, 'tip'));

  // trees
  place(makePine, -25, 10, 'Pine tree', 1.7, 'tip');
  place(makePine, 25, -4, 'Pine tree', 1.7, 'tip');
  place(makePine, -8, -19, 'Pine tree', 1.7, 'tip');
  place(makePine, 6, -20, 'Pine tree', 1.7, 'tip');
  place(makeCherry, -12, 6, 'Cherry blossom', 1.9, 'tip');
  place(makeCherry, 14, 14, 'Cherry blossom', 1.9, 'tip');
  place(makeCherry, -6, 16, 'Cherry blossom', 1.9, 'tip');
  place(makeCherry, 22, 8, 'Cherry blossom', 1.9, 'tip');
  place(makeMaple, -14, -4, 'Maple tree', 1.7, 'tip');
  place(makeMaple, 20, 2, 'Maple tree', 1.7, 'tip');
  place(makeBambooGrove, -24, -18, 'Bamboo grove', 3.6, 'tip');

  // shrubs, rocks, hedges
  [[-20, 2], [-3, 12], [8, -12], [24, 12], [-26, -6], [4, 12], [-16, 12], [27, -12], [12, 16], [-24, 16]]
    .forEach(([x, z], i) => place(() => makeShrub(i % 2 === 0), x, z, `Azalea bush ${i + 1}`, 1.0, 'tip'));
  [[-28, -14], [27, 16], [-4, -8], [24, -18], [-27, 4], [8, 18]]
    .forEach(([x, z], i) => place(() => makeRock(rr(1.1, 1.5)), x, z, `Garden rock ${i + 1}`, 1.6, 'rock'));
  [[-14, 20, 0], [14, 20, 0], [-30, -2, Math.PI / 2], [30, -2, Math.PI / 2]].forEach(([x, z, r], i) =>
    place(() => makeHedge(4.5), x, z, `Hedge ${i + 1}`, 2.2, 'tip', r));

  // perimeter fence (with a gap at the gate)
  const fenceRuns = [[-16, -24, 0, 16], [16, -24, 0, 16], [-32, -12, Math.PI / 2, 12], [-32, 12, Math.PI / 2, 12], [32, -12, Math.PI / 2, 12], [32, 12, Math.PI / 2, 12], [-20, 24, 0, 12], [20, 24, 0, 12], [-16, -24, 0, 6], [16, -24, 0, 6]];
  fenceRuns.forEach(([x, z, r, len], i) => place(() => makeFenceSegment(len), x, z, `Wooden fence ${i + 1}`, len / 2 + 0.4, 'tip', r));

  // benches & signs
  place(makeBench, -4.5, 8.5, 'Stone bench', 1.3, 'tip', Math.PI / 2);
  place(makeBench, 16, 9, 'Stone bench', 1.3, 'tip', -Math.PI / 2);
  place(makeSign, 2.2, 20, 'Garden sign', 1.0, 'tip', Math.PI);
  place(makeSign, -16.5, -8.5, 'Garden sign', 1.0, 'tip', Math.PI / 4);

  // grass tufts (instanced, decorative)
  const tuftGeo = new THREE.ConeGeometry(0.17, 0.38, 5);
  const tufts = new THREE.InstancedMesh(tuftGeo, M.leaf, 500);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < 500; i++) {
    dummy.position.set(rr(-31, 31), 0.22, rr(-23, 23));
    dummy.rotation.set(rr(-0.15, 0.15), rand() * 3, rr(-0.15, 0.15));
    dummy.scale.setScalar(rr(0.6, 1.3)); dummy.updateMatrix();
    tufts.setMatrixAt(i, dummy.matrix);
  }
  tufts.receiveShadow = true; gardenGroup.add(tufts);

  // falling cherry petals
  const petalGeo = new THREE.BufferGeometry();
  const petalPos = new Float32Array(240 * 3);
  for (let i = 0; i < 240; i++) {
    petalPos[i * 3] = rr(-16, 24); petalPos[i * 3 + 1] = rr(0, 8); petalPos[i * 3 + 2] = rr(-2, 18);
  }
  petalGeo.setAttribute('position', new THREE.BufferAttribute(petalPos, 3));
  const petalTex = canvasTex(32, 32, (g, w, h) => {
    const grad = g.createRadialGradient(16, 16, 2, 16, 16, 15);
    grad.addColorStop(0, 'rgba(247,201,218,1)'); grad.addColorStop(0.7, 'rgba(242,169,196,0.9)'); grad.addColorStop(1, 'rgba(242,169,196,0)');
    g.fillStyle = grad; g.fillRect(0, 0, w, h);
  });
  petalPoints = new THREE.Points(petalGeo, new THREE.PointsMaterial({ map: petalTex, size: 0.22, transparent: true, opacity: 0.95, depthWrite: false }));
  gardenGroup.add(petalPoints);

  // butterflies
  for (let i = 0; i < 3; i++) {
    const b = new THREE.Group();
    const wgeo = new THREE.PlaneGeometry(0.28, 0.22);
    const wmat = new THREE.MeshBasicMaterial({ color: pick([0xffd54a, 0x7ec8ff, 0xff9ec4]), side: THREE.DoubleSide });
    const wl = new THREE.Mesh(wgeo, wmat); wl.position.x = -0.14; const wr = new THREE.Mesh(wgeo, wmat); wr.position.x = 0.14;
    b.add(wl, wr); b.userData = { wl, wr, phase: rand() * 6, cx: rr(-14, 16), cz: rr(-8, 14), r: rr(2, 4.5), h: rr(1.2, 2.2), speed: rr(0.25, 0.45) };
    butterflies.push(b); gardenGroup.add(b);
  }
  updateStats();
}

// ---------- GODZILLA (procedural, scaled so its bounding height is exactly 10 m) ----------
function buildGodzilla() {
  const inner = new THREE.Group();
  const P = {}; // animated parts
  // legs (hip pivots at y 2.9)
  const makeLeg = side => {
    const leg = new THREE.Group(); leg.position.set(side * 1.05, 2.9, 0);
    leg.add(box(M.skin, 0, -0.75, 0, 0.8, 1.5, 0.95));
    leg.add(box(M.skin, 0, -2.0, 0.05, 0.62, 1.25, 0.72));
    leg.add(box(M.skinDark, 0, -2.72, 0.35, 1.0, 0.36, 1.65));
    for (const fx of [-0.32, 0, 0.32]) { const claw = cone(M.claw, fx, -2.85, 1.1, 0.11, 0.45, 6); claw.rotation.x = Math.PI / 2.3; leg.add(claw); }
    inner.add(leg); return leg;
  };
  P.legL = makeLeg(-1); P.legR = makeLeg(1);
  // torso & belly
  inner.add(sph(M.skin, 0, 4.9, 0, 1.5, 1.45, 1.05));
  inner.add(sph(M.belly, 0, 4.7, 0.85, 1.1, 1.25, 0.55));
  inner.add(sph(M.skin, 0, 6.4, 0.1, 1.35, 0.85, 1.0));
  // dorsal spines along the back
  const spineGeo = new THREE.ConeGeometry(0.34, 1.0, 4);
  const addSpine = (parent, x, y, z, s, tilt = 0.35) => {
    const sp = new THREE.Mesh(spineGeo, M.skinDark);
    sp.position.set(x, y, z); sp.scale.set(s, s, s * 0.45); sp.rotation.x = tilt; sp.castShadow = true;
    parent.add(sp); return sp;
  };
  [[0, 7.1, -0.7, 1.1], [0, 6.9, -1.25, 1.0], [0, 6.6, -1.75, 0.9], [0, 6.2, -2.2, 0.8], [0, 5.7, -2.6, 0.7]].forEach(([x, y, z, s]) => addSpine(inner, x, y, z, s));
  // arms (shoulder pivots)
  const makeArm = side => {
    const arm = new THREE.Group(); arm.position.set(side * 1.75, 6.5, 0);
    arm.add(box(M.skin, 0, -0.75, 0, 0.55, 1.5, 0.55));
    arm.add(box(M.skin, 0, -1.95, 0, 0.45, 1.3, 0.45));
    for (let f = -1; f <= 1; f++) { const claw = cone(M.claw, f * 0.18, -2.85, 0.12, 0.08, 0.5, 6); claw.rotation.x = Math.PI; arm.add(claw); }
    arm.rotation.z = side * 0.14; // arms held slightly out from the body
    inner.add(arm); return arm;
  };
  P.armL = makeArm(-1); P.armR = makeArm(1);
  // neck + head
  inner.add(cyl(M.skin, 0, 7.3, 0.45, 0.55, 0.75, 1.1, 10));
  const head = new THREE.Group(); head.position.set(0, 7.9, 1.0); inner.add(head); P.head = head;
  head.add(sph(M.skin, 0, 0.15, 0.1, 0.72, 0.85, 1.1));
  head.add(box(M.skin, 0, -0.05, 0.95, 0.92, 0.55, 1.15)); // snout
  head.add(box(M.skinDark, 0, 0.55, 0.35, 1.0, 0.28, 0.9)); // brow
  for (const sx of [-1, 1]) {
    head.add(sph(M.eye, sx * 0.42, 0.32, 0.62, 0.12));
    head.add(sph(M.skinDark, sx * 0.28, 0.05, 1.5, 0.09, 0.6, 0.6)); // nostril
    for (let t = 0; t < 4; t++) { const tooth = cone(M.claw, sx * 0.3, -0.32, 0.55 + t * 0.28, 0.06, 0.24, 5); tooth.rotation.x = Math.PI; head.add(tooth); }
  }
  addSpine(head, 0, 0.85, -0.3, 1.0, -0.3);
  const jaw = new THREE.Group(); jaw.position.set(0, -0.32, 0.25); head.add(jaw); P.jaw = jaw;
  jaw.add(box(M.skin, 0, -0.12, 0.55, 0.8, 0.28, 1.5));
  for (let t = 0; t < 4; t++) for (const sx of [-1, 1]) {
    const tooth = cone(M.claw, sx * 0.28, 0.02, 0.15 + t * 0.3, 0.05, 0.2, 5); jaw.add(tooth);
  }
  // segmented tail
  P.tailSegs = [];
  let parent = inner, pz = -1.2, py = 4.6;
  for (let i = 0; i < 6; i++) {
    const seg = new THREE.Group(); seg.position.set(0, i === 0 ? py : 0, i === 0 ? pz : -1.15 + i * 0.06);
    parent.add(seg); P.tailSegs.push(seg);
    const r = 0.62 - i * 0.085;
    seg.add(sph(M.skin, 0, 0, -0.55, r, 0.85, 1.35));
    addSpine(seg, 0, r * 0.9, -0.55, 0.85 - i * 0.08, 0.3);
    parent = seg;
  }
  // scale so the bounding box is exactly 10.0 m tall, feet on the ground
  const outer = new THREE.Group();
  outer.add(inner);
  const bb = new THREE.Box3().setFromObject(inner);
  const scale = 10 / (bb.max.y - bb.min.y);
  inner.scale.setScalar(scale);
  outer.userData.height = 10;
  return { outer, parts: P, scale };
}

// ---------- Godzilla behaviour ----------
const WAYPOINTS = [[0, 32], [0, 22.5], [0, 13], [-6, 3], [-16, -10], [-8, -3], [0, 0], [10, 4], [10, 1], [18, -11], [24, -4], [6, 6], [-24, -17], [-18, 4], [0, -12]];
function releaseGodzilla() {
  if (godzilla) return;
  initAudio();
  const { outer, parts } = buildGodzilla();
  godzilla = outer; gParts = parts;
  godzilla.position.set(0, 0, 32);
  godzilla.rotation.y = Math.PI; // face north into the garden
  scene.add(godzilla);
  gState = { waypoint: 0, phase: 0, mode: 'tour', speed: 3.1, roarT: 0, jawT: 0, lastStep: 0, breathT: 0, breathTarget: null, idleRoared: false };
  beamMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.45, 1, 12, 1, true),
    new THREE.MeshBasicMaterial({ color: 0x7fd8ff, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  beamMesh.visible = false; scene.add(beamMesh);
  beamGlow = sph(new THREE.MeshBasicMaterial({ color: 0xbfefff, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false }), 0, 0, 0, 0.5);
  beamGlow.visible = false; scene.add(beamGlow);

  $('releaseBtn').disabled = true;
  $('roarBtn').disabled = false; $('breathBtn').disabled = false;
  $('godzillaChip').classList.add('on');
  banner('ゴジラ', 'GODZILLA', '10 metres tall — the garden is doomed', 3200);
  toast('🦖 Godzilla has entered the garden!');
  setTimeout(roar, 700);
}
function roar() {
  if (!godzilla || !gState) return;
  gState.roarT = 1.4; gState.jawT = 0.85;
  sfxRoar();
  const p = godzilla.position.clone(); p.y = 7;
  spawnShockwave(p, 12, 0xffd9a0);
  spawnBurst(p, { count: 18, colors: [0xd8c9a0, 0x9a8a70], speed: 4, up: 1, size: 0.3, life: 1.1, gravity: -1 });
  shake = Math.min(shake + 0.3, 1);
}
function fireAtomicBreath(targetPos) {
  if (!godzilla || !gState || gState.breathT > 0) return;
  gState.breathT = 0.95; gState.breathTarget = targetPos.clone();
  sfxBreath();
  breathLight.intensity = 60;
}
function nearestAlive(maxDist = Infinity) {
  if (!godzilla) return null;
  let best = null, bd = maxDist;
  for (const d of destructibles) {
    if (d.destroyed) continue;
    const dist = godzilla.position.distanceTo(d.pos);
    if (dist < bd) { bd = dist; best = d; }
  }
  return best;
}
function updateGodzilla(dt) {
  if (!godzilla || !gState) return;
  const P = gParts, g = godzilla, st = gState;
  // choose destination
  let dest = null;
  if (st.mode === 'tour') {
    dest = new THREE.Vector3(WAYPOINTS[st.waypoint][0], 0, WAYPOINTS[st.waypoint][1]);
    if (g.position.distanceTo(dest) < 1.6) { st.waypoint++; if (st.waypoint >= WAYPOINTS.length) st.mode = 'hunt'; }
  } else if (st.mode === 'hunt') {
    const d = nearestAlive();
    if (d) { dest = d.pos.clone(); if (g.position.distanceTo(d.pos) < d.radius + 0.8) { st.mode = 'hunt'; } }
    else { st.mode = 'idle'; }
  }
  let walking = false;
  if (dest) {
    const toDest = dest.clone().sub(g.position); toDest.y = 0;
    const wantYaw = Math.atan2(toDest.x, toDest.z);
    let diff = wantYaw - g.rotation.y;
    while (diff > Math.PI) diff -= Math.PI * 2; while (diff < -Math.PI) diff += Math.PI * 2;
    g.rotation.y += THREE.MathUtils.clamp(diff, -1.3 * dt, 1.3 * dt);
    if (Math.abs(diff) < 0.7 && toDest.length() > 1.0) {
      const step = Math.min(st.speed * dt, toDest.length());
      g.position.addScaledVector(toDest.normalize(), step);
      walking = true;
    }
  } else if (st.mode === 'idle' && !st.idleRoared) { st.idleRoared = true; roar(); }
  // pond splash
  if (walking && Math.abs(g.position.x - 10) < 8.6 && Math.abs(g.position.z - 4) < 6.1) {
    if (rand() < 0.25) { sfxSplash(); spawnBurst(new THREE.Vector3(g.position.x, 0.4, g.position.z), { count: 12, colors: [0xbfe8f0, 0x7fc4d8], speed: 2.5, up: 3.5, size: 0.15, life: 0.8, gravity: -6 }); }
  }
  // animate limbs
  if (walking) {
    st.phase += dt * 3.4;
    const s = Math.sin(st.phase);
    P.legL.rotation.x = s * 0.48; P.legR.rotation.x = -s * 0.48;
    P.armL.rotation.x = -s * 0.32; P.armR.rotation.x = s * 0.32;
    const stepIdx = Math.floor(st.phase / Math.PI);
    if (stepIdx !== st.lastStep) {
      st.lastStep = stepIdx;
      sfxThud(); shake = Math.min(shake + 0.16, 0.8);
      spawnBurst(new THREE.Vector3(g.position.x, 0.2, g.position.z), { count: 12, colors: [0xcbb98a, 0xa8976e, 0x8f846c], speed: 2.2, up: 1.2, size: 0.2, life: 0.9, gravity: -2, grow: 2 });
      spawnShockwave(g.position, 3.2, 0xd8c9a0);
    }
  } else {
    P.legL.rotation.x *= 0.9; P.legR.rotation.x *= 0.9;
    P.armL.rotation.x *= 0.9; P.armR.rotation.x *= 0.9;
  }
  // body bob / roll / tail sway / head
  const bob = walking ? Math.abs(Math.cos(st.phase)) * 0.14 : Math.sin(performance.now() * 0.001) * 0.03;
  godzilla.children[0].position.y = bob;
  godzilla.children[0].rotation.z = walking ? Math.sin(st.phase) * 0.03 : 0;
  P.tailSegs.forEach((seg, i) => { seg.rotation.y = Math.sin(st.phase * 0.8 - i * 0.7 + (walking ? 0 : performance.now() * 0.0012)) * (walking ? 0.14 : 0.05); });
  if (st.roarT > 0) { st.roarT -= dt; P.head.rotation.x = -0.38; }
  else P.head.rotation.x = walking ? Math.sin(st.phase * 0.5) * 0.07 : Math.sin(performance.now() * 0.0008) * 0.04;
  P.jaw.rotation.x += ((st.roarT > 0 ? 0.85 : Math.max(0, Math.sin(st.phase * 0.5)) * 0.12) - P.jaw.rotation.x) * Math.min(1, dt * 8);
  // destroy anything he touches
  for (const d of destructibles) {
    if (!d.destroyed && g.position.distanceTo(d.pos) < d.radius + 2.1) destroyDestructible(d, 'stomp');
  }
  // atomic breath
  breathCooldown -= dt; autoBreathTimer -= dt;
  if (autoBreathTimer <= 0 && st.mode !== 'idle') {
    autoBreathTimer = rr(6, 9);
    const d = nearestAlive(16);
    if (d) fireAtomicBreath(d.pos.clone().setY(1.6));
  }
  if (st.breathT > 0) {
    st.breathT -= dt;
    const mouth = new THREE.Vector3(); P.head.getWorldPosition(mouth);
    const fwd = new THREE.Vector3(Math.sin(g.rotation.y), 0, Math.cos(g.rotation.y));
    mouth.addScaledVector(fwd, 1.4);
    const target = st.breathTarget;
    const dir = target.clone().sub(mouth);
    const len = dir.length();
    beamMesh.visible = true;
    beamMesh.position.copy(mouth).addScaledVector(dir, 0.5);
    beamMesh.scale.set(1 + Math.sin(performance.now() * 0.05) * 0.2, len, 1 + Math.cos(performance.now() * 0.05) * 0.2);
    beamMesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    beamGlow.visible = true; beamGlow.position.copy(mouth);
    breathLight.position.copy(mouth);
    if (st.breathT < 0.55 && st.breathT + dt >= 0.55) {
      const hit = destructibles.find(d => !d.destroyed && d.pos.distanceTo(target) < 4.5);
      if (hit) destroyDestructible(hit, 'breath');
    }
    if (st.breathT <= 0) { beamMesh.visible = false; beamGlow.visible = false; breathLight.intensity = 0; }
  }
  if (followCam) {
    const focus = g.position.clone().add(new THREE.Vector3(0, 5, 0));
    controls.target.lerp(focus, 0.08);
  }
}

// ---------- reset ----------
function resetGarden() {
  if (godzilla) { scene.remove(godzilla); godzilla = null; gParts = null; gState = null; }
  if (beamMesh) { scene.remove(beamMesh); beamMesh = null; }
  if (beamGlow) { scene.remove(beamGlow); beamGlow = null; }
  clearEffects();
  if (gardenGroup) {
    gardenGroup.traverse(o => { if (o.geometry && !o.geometry.userData.shared) o.geometry.dispose(); });
    scene.remove(gardenGroup);
  }
  buildGarden();
  $('releaseBtn').disabled = false;
  $('roarBtn').disabled = true; $('breathBtn').disabled = true;
  $('godzillaChip').classList.remove('on');
  camera.position.set(30, 24, 36); controls.target.set(0, 2, 0);
  toast('🪷 Garden rebuilt — pristine again.');
}

// ---------- UI wiring ----------
$('releaseBtn').addEventListener('click', releaseGodzilla);
$('resetBtn').addEventListener('click', () => { initAudio(); resetGarden(); });
$('roarBtn').addEventListener('click', () => { initAudio(); roar(); });
$('breathBtn').addEventListener('click', () => {
  initAudio();
  const d = nearestAlive(26);
  if (d) { fireAtomicBreath(d.pos.clone().setY(1.6)); toast(`☢️ Atomic breath → ${d.name}`); }
  else if (godzilla) toast('☢️ Nothing left to vaporise.');
});
$('followBtn').addEventListener('click', e => {
  followCam = !followCam;
  e.currentTarget.classList.toggle('active', followCam);
  e.currentTarget.setAttribute('aria-pressed', followCam);
  if (followCam && !godzilla) toast('Release Godzilla first — then follow him.');
});
const setView = (pos, tgt) => { camera.position.set(...pos); controls.target.set(...tgt); };
$('viewOverview').addEventListener('click', () => setView([30, 24, 36], [0, 2, 0]));
$('viewPond').addEventListener('click', () => setView([20, 9, 19], [10, 1, 4]));
$('viewPagoda').addEventListener('click', () => setView([-28, 9, 2], [-18, 6, -12]));
$('duskBtn').addEventListener('click', e => {
  isDusk = !isDusk;
  e.currentTarget.classList.toggle('active', isDusk);
  e.currentTarget.setAttribute('aria-pressed', isDusk);
  e.currentTarget.textContent = isDusk ? '☀️ Day' : '🌇 Dusk';
  Object.assign(skyTgt, isDusk
    ? { bg: new THREE.Color(0xe8845a), sun: new THREE.Color(0xff7a3c), sunI: 1.15, hemiI: 0.32, glow: 2.6, sunPos: new THREE.Vector3(-32, 11, 16) }
    : { bg: new THREE.Color(0x9fc7e8), sun: new THREE.Color(0xfff2d8), sunI: 2.6, hemiI: 0.75, glow: 0.4, sunPos: new THREE.Vector3(30, 42, 18) });
  toast(isDusk ? '🌇 Dusk — lanterns lit' : '☀️ Daytime');
});
$('soundBtn').addEventListener('click', e => {
  soundOn = !soundOn;
  e.currentTarget.classList.toggle('active', soundOn);
  e.currentTarget.setAttribute('aria-pressed', soundOn);
  e.currentTarget.textContent = soundOn ? '🔊 Sound' : '🔇 Muted';
  if (soundOn) initAudio();
});
addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

// ---------- build & run ----------
buildStaticScenery();
buildGarden();

const clock = new THREE.Clock();
let fpsFrames = 0, fpsTime = 0;

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.elapsedTime;

  // day / dusk easing
  const k = Math.min(1, dt * 1.6);
  skyCur.bg.lerp(skyTgt.bg, k); skyCur.sun.lerp(skyTgt.sun, k);
  skyCur.sunI += (skyTgt.sunI - skyCur.sunI) * k;
  skyCur.hemiI += (skyTgt.hemiI - skyCur.hemiI) * k;
  glowLevel += (skyTgt.glow - glowLevel) * k;
  scene.background.copy(skyCur.bg); scene.fog.color.copy(skyCur.bg);
  sun.color.copy(skyCur.sun); sun.intensity = skyCur.sunI; sun.position.lerp(skyTgt.sunPos, k);
  hemi.intensity = skyCur.hemiI;
  M.lanternGlow.emissiveIntensity = glowLevel;

  // ambient life
  for (const c of clouds) { c.position.x += dt * 0.5; if (c.position.x > 75) c.position.x = -75; }
  if (gardenGroup?.userData.waterfall) gardenGroup.userData.waterfall.material.map.offset.y -= dt * 1.4;
  for (const r of ripples) {
    r.life += dt * 0.5; if (r.life > 1) r.life = 0;
    r.mesh.scale.setScalar(0.4 + r.life * 2.4);
    r.mesh.material.opacity = 0.5 * (1 - r.life);
  }
  for (const f of kois) {
    f.userData.phase += dt * f.userData.speed;
    const p = f.userData.phase;
    f.position.set(10 + Math.cos(p) * f.userData.rx, 0.05, 4 + Math.sin(p) * f.userData.rz);
    f.rotation.y = -p;
    f.userData.tail.rotation.y = Math.sin(t * 6 + p) * 0.4;
  }
  if (petalPoints) {
    const pos = petalPoints.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      let y = pos.getY(i) - dt * rr(0.35, 0.7);
      if (y < 0.1) y = rr(5, 8);
      pos.setY(i, y);
      pos.setX(i, pos.getX(i) + Math.sin(t * 1.5 + i) * dt * 0.35);
    }
    pos.needsUpdate = true;
  }
  for (const b of butterflies) {
    const u = b.userData;
    const a = t * u.speed + u.phase;
    b.position.set(u.cx + Math.cos(a) * u.r, u.h + Math.sin(t * 2 + u.phase) * 0.3, u.cz + Math.sin(a) * u.r);
    b.rotation.y = -a;
    u.wl.rotation.y = Math.sin(t * 18) * 0.7; u.wr.rotation.y = -Math.sin(t * 18) * 0.7;
  }

  // destruction physics
  for (let i = dying.length - 1; i >= 0; i--) {
    const d = dying[i];
    d.angle += d.speed * dt;
    d.obj.rotateOnWorldAxis(d.axis, d.speed * dt);
    if (d.angle >= d.target) {
      d.obj.rotateOnWorldAxis(d.axis, Math.max(0, d.target - d.angle));
      spawnBurst(d.obj.position.clone().setY(0.4), { count: 10, colors: [0xcbb98a], speed: 2, up: 1.2, size: 0.2, life: 0.8 });
      sfxThud(); dying.splice(i, 1);
    }
  }
  for (let i = debrisArr.length - 1; i >= 0; i--) {
    const d = debrisArr[i]; d.life += dt;
    d.vel.y -= 9.8 * dt;
    d.mesh.position.addScaledVector(d.vel, dt);
    d.mesh.rotation.x += d.ang.x * dt; d.mesh.rotation.y += d.ang.y * dt; d.mesh.rotation.z += d.ang.z * dt;
    if (d.mesh.position.y < 0.15) { d.mesh.position.y = 0.15; d.vel.y *= -0.35; d.vel.x *= 0.7; d.vel.z *= 0.7; }
    if (d.life > 4) { scene.remove(d.mesh); debrisArr.splice(i, 1); }
  }
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i]; p.life += dt;
    p.vel.y += p.gravity * dt;
    p.mesh.position.addScaledVector(p.vel, dt);
    if (p.mesh.position.y < 0.05) p.mesh.position.y = 0.05;
    const f = 1 - p.life / p.maxLife;
    p.mesh.material.opacity = Math.max(0, f * 0.9);
    p.mesh.scale.setScalar(p.baseScale * (1 + p.grow * (1 - f)));
    if (p.life >= p.maxLife) { scene.remove(p.mesh); p.mesh.material.dispose(); particles.splice(i, 1); }
  }
  for (let i = shockwaves.length - 1; i >= 0; i--) {
    const s = shockwaves[i]; s.life += dt;
    const f = s.life / s.maxLife;
    s.mesh.scale.setScalar(0.5 + f * s.radius);
    s.mesh.material.opacity = 0.85 * (1 - f);
    if (f >= 1) { scene.remove(s.mesh); s.mesh.material.dispose(); shockwaves.splice(i, 1); }
  }

  updateGodzilla(dt);
  controls.update();
  if (shake > 0.005) {
    camera.rotation.x += (Math.random() - 0.5) * shake * 0.03;
    camera.rotation.y += (Math.random() - 0.5) * shake * 0.03;
    shake *= Math.pow(0.02, dt); // fast decay
  }
  renderer.render(scene, camera);

  fpsFrames++; fpsTime += dt;
  if (fpsTime >= 0.5) { $('fpsChip').textContent = `${Math.round(fpsFrames / fpsTime)} FPS`; fpsFrames = 0; fpsTime = 0; }
}
animate();
setTimeout(() => document.getElementById('loader').classList.add('done'), 350);

// Shareable deep-links: ?release=1&follow=1&dusk=1
{
  const q = new URLSearchParams(location.search);
  if (q.has('dusk')) $('duskBtn').click();
  if (q.has('release')) setTimeout(() => { releaseGodzilla(); if (q.has('follow')) $('followBtn').click(); }, 900);
}

// debug / automation hooks
window.__garden = {
  scene, camera, controls, renderer,
  get destructibles() { return destructibles; },
  get godzilla() { return godzilla; },
  get godzillaHeight() { return godzilla ? godzilla.userData.height : null; },
  get destroyedCount() { return destructibles.filter(d => d.destroyed).length; },
  get totalCount() { return destructibles.length; },
  release: releaseGodzilla, reset: resetGarden, roar, fireAtomicBreath,
  stats: () => ({ total: destructibles.length, destroyed: destructibles.filter(d => d.destroyed).length, godzilla: !!godzilla, height: godzilla ? godzilla.userData.height : null }),
};
