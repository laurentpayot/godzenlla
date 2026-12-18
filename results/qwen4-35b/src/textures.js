import * as THREE from 'three';

/* ------------------------------------------------------------------ *
 * Deterministic RNG + value noise (no external deps)
 * ------------------------------------------------------------------ */
export function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function makeNoise2D(seed = 1) {
  const rnd = mulberry32(seed);
  const P = new Float32Array(256 * 256);
  for (let i = 0; i < P.length; i++) P[i] = rnd();
  const at = (x, y) => P[(((y & 255) << 8) | (x & 255))];
  const sm = (t) => t * t * (3 - 2 * t);

  function noise(x, y) {
    const xi = Math.floor(x), yi = Math.floor(y);
    const xf = x - xi, yf = y - yi;
    const u = sm(xf), v = sm(yf);
    const a = at(xi, yi), b = at(xi + 1, yi), c = at(xi, yi + 1), d = at(xi + 1, yi + 1);
    return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
  }
  function fbm(x, y, oct = 4, lac = 2, gain = 0.5) {
    let f = 1, amp = 0.5, sum = 0, norm = 0;
    for (let i = 0; i < oct; i++) {
      sum += amp * noise(x * f, y * f); norm += amp; f *= lac; amp *= gain;
    }
    return sum / norm;
  }
  return { noise, fbm };
}

/* ------------------------------------------------------------------ *
 * Canvas helpers
 * ------------------------------------------------------------------ */
function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

function finish(canvas, { repeat = [1, 1], srgb = true } = {}) {
  const t = new THREE.CanvasTexture(canvas);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat[0], repeat[1]);
  t.anisotropy = 8;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  return t;
}

/* ------------------------------------------------------------------ *
 * Grass
 * ------------------------------------------------------------------ */
export function grassTexture(seed = 7) {
  const S = 512, c = makeCanvas(S, S), g = c.getContext('2d');
  const n = makeNoise2D(seed);
  const img = g.createImageData(S, S);
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const u = x / S * 8, v = y / S * 8;
      const base = n.fbm(u, v, 5);
      const patch = n.fbm(u * 0.35 + 11, v * 0.35 + 5, 3);
      const dry = Math.max(0, patch - 0.60) * 2.2;
      let r = 62 + base * 40 + dry * 34;
      let gg = 104 + base * 46 - dry * 8;
      let b = 44 + base * 22 - dry * 6;
      const blade = (Math.sin(x * 3.1 + n.noise(x * 0.2, y * 0.2) * 9) * 0.5 + 0.5) * 16;
      r += blade; gg += blade * 1.3; b += blade * 0.4;
      const i = (y * S + x) * 4;
      img.data[i] = r; img.data[i + 1] = gg; img.data[i + 2] = b; img.data[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  // scattered blade strokes
  const rnd = mulberry32(seed + 3);
  g.lineWidth = 1;
  for (let i = 0; i < 2600; i++) {
    const x = rnd() * S, y = rnd() * S, h = 3 + rnd() * 6, a = (rnd() - 0.5) * 0.9;
    const l = 90 + rnd() * 70;
    g.strokeStyle = `rgba(${l * 0.55},${l},${l * 0.42},0.35)`;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.sin(a) * h, y - h); g.stroke();
  }
  return finish(c, { repeat: [26, 26] });
}

export function grassBump(seed = 7) {
  const S = 256, c = makeCanvas(S, S), g = c.getContext('2d');
  const n = makeNoise2D(seed + 21);
  const img = g.createImageData(S, S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const v = 128 + (n.fbm(x / S * 24, y / S * 24, 4) - 0.5) * 190;
    const i = (y * S + x) * 4;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return finish(c, { repeat: [26, 26], srgb: false });
}

/* ------------------------------------------------------------------ *
 * Raked sand (karesansui)
 * ------------------------------------------------------------------ */
export function sandTexture(seed = 3) {
  const S = 1024, c = makeCanvas(S, S), g = c.getContext('2d');
  const n = makeNoise2D(seed);
  g.fillStyle = '#d8cfb8'; g.fillRect(0, 0, S, S);
  // grain
  const img = g.getImageData(0, 0, S, S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const v = (n.fbm(x / S * 40, y / S * 40, 4) - 0.5) * 26;
    const i = (y * S + x) * 4;
    img.data[i] += v; img.data[i + 1] += v; img.data[i + 2] += v * 0.9;
  }
  g.putImageData(img, 0, 0);

  // rake lines: warped horizontal strokes + rings around rock centres
  const rings = [[0.28, 0.32, 0.20], [0.72, 0.62, 0.24], [0.48, 0.85, 0.13]];
  g.lineCap = 'round';
  for (let y = 6; y < S; y += 13) {
    g.beginPath();
    for (let x = 0; x <= S; x += 6) {
      let yy = y + (n.fbm(x / S * 5, y / S * 5, 3) - 0.5) * 10;
      let blocked = false;
      for (const [rx, ry, rr] of rings) {
        const dx = (x / S - rx) * S, dy = (y / S - ry) * S;
        const d = Math.hypot(dx, dy);
        if (d < rr * S) { blocked = true; break; }
      }
      if (blocked) { g.moveTo(x, yy); continue; }
      if (x === 0) g.moveTo(x, yy); else g.lineTo(x, yy);
    }
    g.strokeStyle = 'rgba(255,252,240,0.5)'; g.lineWidth = 2.4; g.stroke();
    g.strokeStyle = 'rgba(120,108,88,0.30)'; g.lineWidth = 1.4;
    g.beginPath(); g.moveTo(0, y + 3.4); g.lineTo(S, y + 3.4); g.stroke();
  }
  for (const [rx, ry, rr] of rings) {
    for (let k = 1; k <= 6; k++) {
      g.beginPath();
      g.arc(rx * S, ry * S, rr * S * (0.42 + k * 0.16), 0, Math.PI * 2);
      g.strokeStyle = 'rgba(255,252,240,0.45)'; g.lineWidth = 2.2; g.stroke();
      g.strokeStyle = 'rgba(120,108,88,0.28)'; g.lineWidth = 1.2;
      g.beginPath(); g.arc(rx * S, ry * S + 3, rr * S * (0.42 + k * 0.16), 0, Math.PI * 2); g.stroke();
    }
  }
  return finish(c, { repeat: [1, 1] });
}

/* ------------------------------------------------------------------ *
 * Stone / rock
 * ------------------------------------------------------------------ */
export function stoneTexture(seed = 11, tint = [128, 126, 120]) {
  const S = 512, c = makeCanvas(S, S), g = c.getContext('2d');
  const n = makeNoise2D(seed);
  const img = g.createImageData(S, S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const u = x / S * 6, v = y / S * 6;
    const m = n.fbm(u, v, 5);
    const crack = Math.pow(Math.abs(n.fbm(u * 3 + 4, v * 3 + 9, 3) - 0.5) * 2, 6);
    const lichen = Math.max(0, n.fbm(u * 1.6 + 40, v * 1.6 + 17, 3) - 0.60) * 2.4;
    const i = (y * S + x) * 4;
    img.data[i] = tint[0] * (0.62 + m * 0.7) - crack * 55 + lichen * 26;
    img.data[i + 1] = tint[1] * (0.62 + m * 0.7) - crack * 55 + lichen * 46;
    img.data[i + 2] = tint[2] * (0.62 + m * 0.7) - crack * 55 - lichen * 10;
    img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return finish(c, { repeat: [2, 2] });
}

export function stoneBump(seed = 11) {
  const S = 512, c = makeCanvas(S, S), g = c.getContext('2d');
  const n = makeNoise2D(seed + 2);
  const img = g.createImageData(S, S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const v = 128 + (n.fbm(x / S * 14, y / S * 14, 6) - 0.5) * 220;
    const i = (y * S + x) * 4;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return finish(c, { repeat: [2, 2], srgb: false });
}

/* ------------------------------------------------------------------ *
 * Wood
 * ------------------------------------------------------------------ */
export function woodTexture(seed = 5, base = [136, 84, 48], repeat = [1, 1]) {
  const S = 512, c = makeCanvas(S, S), g = c.getContext('2d');
  const n = makeNoise2D(seed);
  const img = g.createImageData(S, S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const warp = n.fbm(x / S * 2, y / S * 26, 4) * 6;
    const ring = Math.sin((y / S * 34 + warp) * Math.PI) * 0.5 + 0.5;
    const grain = Math.pow(ring, 3) * 0.55 + n.fbm(x / S * 40, y / S * 3, 3) * 0.35;
    const i = (y * S + x) * 4;
    img.data[i] = base[0] * (0.66 + grain * 0.6);
    img.data[i + 1] = base[1] * (0.66 + grain * 0.6);
    img.data[i + 2] = base[2] * (0.66 + grain * 0.55);
    img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return finish(c, { repeat });
}

/* ------------------------------------------------------------------ *
 * Roof tiles (kawara)
 * ------------------------------------------------------------------ */
export function roofTexture(seed = 9) {
  const S = 512, c = makeCanvas(S, S), g = c.getContext('2d');
  g.fillStyle = '#39424e'; g.fillRect(0, 0, S, S);
  const n = makeNoise2D(seed);
  const img = g.getImageData(0, 0, S, S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const v = (n.fbm(x / S * 10, y / S * 10, 4) - 0.5) * 40;
    const i = (y * S + x) * 4;
    img.data[i] += v; img.data[i + 1] += v; img.data[i + 2] += v * 1.3;
  }
  g.putImageData(img, 0, 0);
  const rows = 10, cols = 14;
  for (let r = 0; r < rows; r++) {
    const y = r * S / rows;
    g.fillStyle = 'rgba(0,0,0,0.42)'; g.fillRect(0, y, S, 4);
    for (let cx = 0; cx < cols; cx++) {
      const x = cx * S / cols;
      g.fillStyle = 'rgba(255,255,255,0.055)';
      g.fillRect(x + 2, y + 5, S / cols - 6, S / rows - 9);
      g.fillStyle = 'rgba(0,0,0,0.22)';
      g.fillRect(x, y + 4, 3, S / rows - 6);
    }
  }
  return finish(c, { repeat: [3, 2] });
}

/* ------------------------------------------------------------------ *
 * Shoji paper
 * ------------------------------------------------------------------ */
export function shojiTexture() {
  const S = 256, c = makeCanvas(S, S), g = c.getContext('2d');
  g.fillStyle = '#f3ead6'; g.fillRect(0, 0, S, S);
  g.strokeStyle = '#6b4a2d'; g.lineWidth = 7;
  for (let i = 0; i <= 4; i++) {
    const p = i * S / 4;
    g.beginPath(); g.moveTo(p, 0); g.lineTo(p, S); g.stroke();
    g.beginPath(); g.moveTo(0, p); g.lineTo(S, p); g.stroke();
  }
  g.strokeStyle = '#4a3220'; g.lineWidth = 14; g.strokeRect(0, 0, S, S);
  return finish(c, { repeat: [1, 1] });
}

/* ------------------------------------------------------------------ *
 * Godzilla skin: scales (colour + bump)
 * ------------------------------------------------------------------ */
function scaleCanvas(S, mode, seed = 31) {
  const c = makeCanvas(S, S), g = c.getContext('2d');
  const n = makeNoise2D(seed);
  const rnd = mulberry32(seed + 5);
  g.fillStyle = mode === 'bump' ? '#808080' : '#3b4438';
  g.fillRect(0, 0, S, S);

  if (mode !== 'bump') {
    const img = g.getImageData(0, 0, S, S);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const m = n.fbm(x / S * 5, y / S * 5, 5);
      const belly = Math.max(0, n.fbm(x / S * 2 + 30, y / S * 2 + 8, 3) - 0.55) * 2.2;
      const i = (y * S + x) * 4;
      img.data[i] = 104 + m * 48 + belly * 56;
      img.data[i + 1] = 116 + m * 52 + belly * 40;
      img.data[i + 2] = 96 + m * 38 + belly * 8;
    }
    g.putImageData(img, 0, 0);
  }

  // scale cells
  const cell = 26;
  for (let y = 0; y < S + cell; y += cell) {
    for (let x = 0; x < S + cell; x += cell) {
      const ox = (Math.floor(y / cell) % 2) * cell * 0.5;
      const jx = x + ox + (rnd() - 0.5) * 5, jy = y + (rnd() - 0.5) * 5;
      const r = cell * (0.42 + rnd() * 0.2);
      if (mode === 'bump') {
        const grd = g.createRadialGradient(jx - r * 0.3, jy - r * 0.3, r * 0.1, jx, jy, r);
        grd.addColorStop(0, '#ffffff'); grd.addColorStop(0.65, '#9a9a9a'); grd.addColorStop(1, '#2a2a2a');
        g.fillStyle = grd;
      } else {
        const v = 0.5 + rnd() * 0.5;
        g.fillStyle = `rgba(${78 + v * 58},${90 + v * 62},${72 + v * 46},0.5)`;
      }
      g.beginPath(); g.ellipse(jx, jy, r, r * 0.86, rnd() * 3, 0, Math.PI * 2); g.fill();
      if (mode === 'bump') {
        g.strokeStyle = 'rgba(0,0,0,0.5)'; g.lineWidth = 1.6; g.stroke();
      }
    }
  }
  // scars / ridges
  for (let i = 0; i < 26; i++) {
    g.strokeStyle = mode === 'bump' ? 'rgba(0,0,0,0.28)' : 'rgba(52,60,48,0.32)';
    g.lineWidth = 1 + rnd() * 3;
    g.beginPath();
    let x = rnd() * S, y = rnd() * S;
    g.moveTo(x, y);
    for (let k = 0; k < 5; k++) { x += (rnd() - 0.5) * 60; y += (rnd() - 0.5) * 60; g.lineTo(x, y); }
    g.stroke();
  }
  return c;
}

export function skinTexture() {
  const t = finish(scaleCanvas(512, 'color'), { repeat: [3, 3] });
  return t;
}
export function skinBump() {
  return finish(scaleCanvas(512, 'bump'), { repeat: [3, 3], srgb: false });
}

/* ------------------------------------------------------------------ *
 * Sprites (petals, smoke, sparks, glow)
 * ------------------------------------------------------------------ */
export function petalTexture() {
  const S = 64, c = makeCanvas(S, S), g = c.getContext('2d');
  const grd = g.createRadialGradient(S * 0.5, S * 0.42, 2, S * 0.5, S * 0.5, S * 0.5);
  grd.addColorStop(0, 'rgba(255,246,250,1)');
  grd.addColorStop(0.45, 'rgba(250,190,214,0.95)');
  grd.addColorStop(1, 'rgba(232,140,180,0)');
  g.fillStyle = grd;
  g.beginPath();
  g.ellipse(S / 2, S / 2, S * 0.42, S * 0.3, Math.PI * 0.18, 0, Math.PI * 2);
  g.fill();
  return finish(c);
}

export function softSprite(inner = 'rgba(255,255,255,1)', outer = 'rgba(255,255,255,0)') {
  const S = 128, c = makeCanvas(S, S), g = c.getContext('2d');
  const grd = g.createRadialGradient(S / 2, S / 2, 1, S / 2, S / 2, S / 2);
  grd.addColorStop(0, inner);
  grd.addColorStop(0.35, inner.replace(/[\d.]+\)$/, '0.55)'));
  grd.addColorStop(1, outer);
  g.fillStyle = grd; g.fillRect(0, 0, S, S);
  return finish(c);
}

export function sparkTexture() {
  const S = 64, c = makeCanvas(S, S), g = c.getContext('2d');
  const grd = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.25, 'rgba(190,235,255,0.9)');
  grd.addColorStop(0.6, 'rgba(70,150,255,0.35)');
  grd.addColorStop(1, 'rgba(20,60,200,0)');
  g.fillStyle = grd; g.fillRect(0, 0, S, S);
  return finish(c);
}

export function smokeTexture(seed = 13) {
  const S = 128, c = makeCanvas(S, S), g = c.getContext('2d');
  const n = makeNoise2D(seed);
  const img = g.createImageData(S, S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const dx = (x / S - 0.5) * 2, dy = (y / S - 0.5) * 2;
    const d = Math.hypot(dx, dy);
    const mask = Math.max(0, 1 - d);
    const turb = n.fbm(x / S * 6, y / S * 6, 4);
    const a = Math.pow(mask, 1.6) * (0.45 + turb * 0.9);
    const i = (y * S + x) * 4;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = 255;
    img.data[i + 3] = Math.min(255, a * 255);
  }
  g.putImageData(img, 0, 0);
  return finish(c);
}

export function scorchTexture() {
  const S = 256, c = makeCanvas(S, S), g = c.getContext('2d');
  const n = makeNoise2D(77);
  const img = g.createImageData(S, S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const dx = (x / S - 0.5) * 2, dy = (y / S - 0.5) * 2;
    const d = Math.hypot(dx, dy);
    const edge = n.fbm(x / S * 7, y / S * 7, 4) * 0.55;
    const a = Math.max(0, Math.min(1, (1 - d / (0.72 + edge)) * 2.2));
    const i = (y * S + x) * 4;
    img.data[i] = 14; img.data[i + 1] = 11; img.data[i + 2] = 9;
    img.data[i + 3] = Math.pow(a, 1.3) * 235;
  }
  g.putImageData(img, 0, 0);
  return finish(c);
}

/* ------------------------------------------------------------------ *
 * Sky gradient (equirect-ish dome)
 * ------------------------------------------------------------------ */
export function skyTexture(top = '#7fb2e5', mid = '#bcd8ef', bottom = '#e8dcc4') {
  const c = makeCanvas(16, 512), g = c.getContext('2d');
  const grd = g.createLinearGradient(0, 0, 0, 512);
  grd.addColorStop(0, top);
  grd.addColorStop(0.55, mid);
  grd.addColorStop(0.82, bottom);
  grd.addColorStop(1, '#c9b898');
  g.fillStyle = grd; g.fillRect(0, 0, 16, 512);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.mapping = THREE.EquirectangularReflectionMapping;
  return t;
}

/* ------------------------------------------------------------------ *
 * Misc materials cache
 * ------------------------------------------------------------------ */
const _matCache = new Map();
export function cachedMat(key, factory) {
  if (!_matCache.has(key)) _matCache.set(key, factory());
  return _matCache.get(key);
}
