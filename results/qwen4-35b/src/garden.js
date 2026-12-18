import * as THREE from 'three';
import {
  grassTexture, grassBump, sandTexture, stoneTexture, stoneBump, woodTexture,
  roofTexture, shojiTexture, mulberry32, makeNoise2D, petalTexture,
} from './textures.js';
import { taperedTube, curvedRoof, wobble, pondGeometry, mergeGeometries, mergeSafe } from './geom.js';

const TAU = Math.PI * 2;

/* ================================================================== *
 * Shared material library (built once, reused across rebuilds)
 * ================================================================== */
let MATS = null;
function mats() {
  if (MATS) return MATS;
  const gTex = grassTexture(7), gBump = grassBump(7);
  const sTex = stoneTexture(11), sBump = stoneBump(11);
  const wTex = woodTexture(5, [136, 84, 48], [2, 2]);
  const rTex = roofTexture(9);
  const shoji = shojiTexture();

  MATS = {
    grass: new THREE.MeshStandardMaterial({ map: gTex, bumpMap: gBump, bumpScale: 0.35, roughness: 0.96, metalness: 0 }),
    sand: new THREE.MeshStandardMaterial({ map: sandTexture(3), roughness: 1, metalness: 0 }),
    stone: new THREE.MeshStandardMaterial({ map: sTex, bumpMap: sBump, bumpScale: 0.5, roughness: 0.92, metalness: 0.02 }),
    stoneDark: new THREE.MeshStandardMaterial({ color: 0x8e8b83, map: sTex, bumpMap: sBump, bumpScale: 0.4, roughness: 0.95 }),
    stoneWarm: new THREE.MeshStandardMaterial({ color: 0x9a9287, map: sTex, roughness: 0.9 }),
    vermilion: new THREE.MeshStandardMaterial({ color: 0xb2352b, roughness: 0.55, metalness: 0.05 }),
    vermilionDark: new THREE.MeshStandardMaterial({ color: 0x8c2a22, roughness: 0.6 }),
    wood: new THREE.MeshStandardMaterial({ map: wTex, color: 0xb98a5c, roughness: 0.85 }),
    darkWood: new THREE.MeshStandardMaterial({ map: wTex, color: 0x6b452a, roughness: 0.88 }),
    blackWood: new THREE.MeshStandardMaterial({ color: 0x241c17, roughness: 0.7 }),
    roof: new THREE.MeshStandardMaterial({ map: rTex, color: 0x8c97a6, roughness: 0.72, metalness: 0.08, side: THREE.DoubleSide }),
    roofDark: new THREE.MeshStandardMaterial({ map: rTex, color: 0x5d6674, roughness: 0.7, metalness: 0.1, side: THREE.DoubleSide }),
    plaster: new THREE.MeshStandardMaterial({ color: 0xe6dcc6, roughness: 0.95 }),
    shoji: new THREE.MeshStandardMaterial({ map: shoji, roughness: 0.9, emissive: 0xffe9b8, emissiveIntensity: 0.16, side: THREE.DoubleSide }),
    tatami: new THREE.MeshStandardMaterial({ color: 0xc2b078, roughness: 0.95 }),
    gold: new THREE.MeshStandardMaterial({ color: 0xd9a441, roughness: 0.35, metalness: 0.85 }),
    blossom: new THREE.MeshStandardMaterial({ color: 0xf3b3cb, roughness: 0.85, flatShading: true }),
    blossomDeep: new THREE.MeshStandardMaterial({ color: 0xe287ab, roughness: 0.85, flatShading: true }),
    leaf: new THREE.MeshStandardMaterial({ color: 0x4c7a3c, roughness: 0.9, flatShading: true }),
    pine: new THREE.MeshStandardMaterial({ color: 0x2e5233, roughness: 0.92, flatShading: true }),
    bamboo: new THREE.MeshStandardMaterial({ color: 0x9db95f, roughness: 0.7 }),
    bambooDry: new THREE.MeshStandardMaterial({ color: 0xc4b072, roughness: 0.8 }),
    moss: new THREE.MeshStandardMaterial({ color: 0x53743c, roughness: 1, flatShading: true }),
    mud: new THREE.MeshStandardMaterial({ color: 0x39301f, roughness: 1 }),
    koiOrange: new THREE.MeshStandardMaterial({ color: 0xe2662a, roughness: 0.5 }),
    koiWhite: new THREE.MeshStandardMaterial({ color: 0xf2ece0, roughness: 0.5 }),
    paper: new THREE.MeshStandardMaterial({ color: 0xf6f0e2, roughness: 0.9, side: THREE.DoubleSide }),
    glass: new THREE.MeshStandardMaterial({ color: 0xa8d8e8, roughness: 0.1, metalness: 0.1, transparent: true, opacity: 0.55 }),
    lanternGlow: new THREE.MeshStandardMaterial({ color: 0x3a3128, emissive: 0xffb347, emissiveIntensity: 1.5, roughness: 0.6 }),
    cloth: new THREE.MeshStandardMaterial({ color: 0x2f4f8f, roughness: 0.95, side: THREE.DoubleSide }),
    petal: new THREE.SpriteMaterial({ map: petalTexture(), transparent: true, depthWrite: false }),
  };
  return MATS;
}

/* ================================================================== *
 * Chunk generation for destruction
 * ================================================================== */
const _corners = [];
for (let i = 0; i < 8; i++) _corners.push(new THREE.Vector3());

/**
 * Break a box into rubble-sized chunks.
 * If the piece budget allows, split on a clean grid so no chunk exceeds `cap`;
 * otherwise spend the budget on the longest axis (best effort).
 */
function splitChunk(size, center, pieces, out, meta, minSize = 0.3, depth = 0, cap = 2.2) {
  const push = () => out.push({
    c: center.clone(),
    s: size.clone().multiplyScalar(0.92 + Math.random() * 0.12),
    ...meta,
  });
  const maxDim = Math.max(size.x, size.y, size.z);
  if (pieces <= 1 || maxDim < minSize * 2.2 || depth > 8 || out.length > 900) { push(); return; }

  const nx = Math.max(1, Math.ceil(size.x / cap));
  const ny = Math.max(1, Math.ceil(size.y / cap));
  const nz = Math.max(1, Math.ceil(size.z / cap));
  if (nx * ny * nz <= pieces) {
    // exact grid: every cell is under the cap
    const sx = size.x / nx, sy = size.y / ny, sz = size.z / nz;
    for (let iz = 0; iz < nz; iz++) {
      for (let iy = 0; iy < ny; iy++) {
        for (let ix = 0; ix < nx; ix++) {
          const c = new THREE.Vector3(
            center.x - size.x / 2 + sx * (ix + 0.5),
            center.y - size.y / 2 + sy * (iy + 0.5),
            center.z - size.z / 2 + sz * (iz + 0.5),
          );
          c.x += (Math.random() - 0.5) * sx * 0.1;
          c.y += (Math.random() - 0.5) * sy * 0.1;
          c.z += (Math.random() - 0.5) * sz * 0.1;
          out.push({ c, s: new THREE.Vector3(sx, sy, sz).multiplyScalar(0.9 + Math.random() * 0.14), ...meta });
        }
      }
    }
    return;
  }

  // budget-limited: keep halving the longest axis
  const ax = (size.x >= size.y && size.x >= size.z) ? 'x' : (size.y >= size.z ? 'y' : 'z');
  const n = Math.max(2, Math.min(pieces, Math.ceil(size[ax] / cap)));
  let cursor = center[ax] - size[ax] / 2;
  let left = pieces;
  for (let i = 0; i < n; i++) {
    const take = (i === n - 1) ? left : Math.max(1, Math.round(left / (n - i)));
    if (take <= 0) break;
    left -= take;
    const w = size[ax] * take / pieces;
    const s2 = size.clone(); s2[ax] = w;
    const c2 = center.clone();
    c2[ax] = cursor + w / 2;
    cursor += w;
    splitChunk(s2, c2, take, out, meta, minSize, depth + 1, cap);
  }
}

const _vp = new THREE.Vector3();

/**
 * Voxelise a (possibly very sparse) mesh into rubble-sized chunks.
 * Used for merged/organic geometry where a bounding box would produce
 * absurd 4-metre "chunks".
 */
function voxelizeChunks(geo, m, mn, mx, pieces, out, meta) {
  const pos = geo.attributes.position;
  const size = new THREE.Vector3().subVectors(mx, mn);
  const vol = Math.max(0.001, size.x * size.y * size.z);
  let cell = THREE.MathUtils.clamp(Math.cbrt(vol / Math.max(4, pieces * 3)), 0.3, 1.35);
  cell = Math.max(cell, Math.cbrt(vol / 160000));

  const nx = Math.max(1, Math.ceil(size.x / cell));
  const ny = Math.max(1, Math.ceil(size.y / cell));
  const nz = Math.max(1, Math.ceil(size.z / cell));
  const grid = new Uint8Array(nx * ny * nz);
  for (let i = 0; i < pos.count; i++) {
    _vp.fromBufferAttribute(pos, i).applyMatrix4(m);
    const ix = Math.min(nx - 1, Math.max(0, Math.floor((_vp.x - mn.x) / cell)));
    const iy = Math.min(ny - 1, Math.max(0, Math.floor((_vp.y - mn.y) / cell)));
    const iz = Math.min(nz - 1, Math.max(0, Math.floor((_vp.z - mn.z) / cell)));
    grid[(iz * ny + iy) * nx + ix] = 1;
  }
  const spots = [];
  for (let iz = 0; iz < nz; iz++) {
    for (let iy = 0; iy < ny; iy++) {
      for (let ix = 0; ix < nx; ix++) {
        if (grid[(iz * ny + iy) * nx + ix]) {
          spots.push(mn.x + (ix + 0.5) * cell, mn.y + (iy + 0.5) * cell, mn.z + (iz + 0.5) * cell);
        }
      }
    }
  }
  const n = spots.length / 3;
  if (!n) return;
  const budget = Math.min(n, Math.max(3, pieces));
  for (let i = 0; i < budget; i++) {
    const k = ((Math.random() * n) | 0) * 3;
    out.push({
      c: new THREE.Vector3(spots[k], spots[k + 1], spots[k + 2]),
      s: new THREE.Vector3(
        cell * (0.7 + Math.random() * 0.55),
        cell * (0.7 + Math.random() * 0.55),
        cell * (0.7 + Math.random() * 0.55),
      ),
      ...meta,
    });
  }
}

function collectChunks(root, { maxChunks = 56, targetVol = 0.42, chunkShape = null } = {}) {
  root.updateWorldMatrix(true, true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const out = [];
  const boxes = [];
  let totalVol = 0;

  root.traverse((o) => {
    if (!o.isMesh || o.userData.noChunk || o.isInstancedMesh) return;
    const g = o.geometry;
    if (!g || !g.attributes || !g.attributes.position) return;
    if (!g.boundingBox) g.computeBoundingBox();
    const bb = g.boundingBox;
    if (bb.isEmpty()) return;
    const m = new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld);
    const mn = new THREE.Vector3(Infinity, Infinity, Infinity);
    const mx = new THREE.Vector3(-Infinity, -Infinity, -Infinity);
    for (let i = 0; i < 8; i++) {
      _corners[i].set(
        (i & 1) ? bb.max.x : bb.min.x,
        (i & 2) ? bb.max.y : bb.min.y,
        (i & 4) ? bb.max.z : bb.min.z,
      ).applyMatrix4(m);
      mn.min(_corners[i]); mx.max(_corners[i]);
    }
    const size = mx.clone().sub(mn);
    const vol = Math.max(0.0005, size.x * size.y * size.z);
    const center = mn.clone().add(size.clone().multiplyScalar(0.5));
    const mat = o.material;
    const type = g.type || '';
    const organic = chunkShape
      ? chunkShape === 'shard'
      : /Icosahedron|Dodecahedron|Sphere|Lathe|Cone|Capsule|Torus/i.test(type);
    const meta = {
      color: (mat && mat.color) ? mat.color.clone() : new THREE.Color(0x9a9a9a),
      material: mat,
      shape: organic ? 'shard' : 'box',
    };

    // Dense / sparse geometry (merged canopies, bamboo, hedges) is voxelised so
    // we get rubble-sized pieces instead of one absurd bounding-box slab.
    const dense = g.attributes.position.count;
    const maxDim = Math.max(size.x, size.y, size.z);
    if (vol >= 3.5 && (dense >= 220 || maxDim >= 5)) {
      const pieces = THREE.MathUtils.clamp(Math.round(vol / 1.2), 4, 80);
      voxelizeChunks(g, m, mn, mx, pieces, out, meta);
      return;
    }
    boxes.push({ size, center, vol, ...meta });
    totalVol += vol;
  });

  if (!boxes.length) return out;
  const want = Math.max(4, Math.min(maxChunks, Math.round(totalVol / targetVol)));
  const MAXCHUNK = 2.2;                       // never emit rubble bigger than this
  for (const b of boxes) {
    const maxDim = Math.max(b.size.x, b.size.y, b.size.z);
    const byVolume = Math.ceil(b.vol / (MAXCHUNK ** 3 * 0.85));
    const byLength = Math.ceil(maxDim / MAXCHUNK);
    const pieces = THREE.MathUtils.clamp(
      Math.max(Math.round((b.vol / totalVol) * want), byVolume, byLength), 1, 90);
    const before = out.length;
    splitChunk(b.size, b.center, pieces, out, {
      shape: b.shape, color: b.color, material: b.material,
    }, b.shape === 'shard' ? 0.2 : 0.3);
    if (out.length === before) {
      out.push({ c: b.center.clone(), s: b.size.clone(), shape: b.shape, color: b.color, material: b.material });
    }
  }
  return out;
}

export class Garden {
  constructor(scene, fx) {
    this.scene = scene;
    this.fx = fx;
    this.root = new THREE.Group();
    this.root.name = 'garden';
    this.destructibles = [];
    this.animated = [];
    this.petalSources = [];
    this.water = null;
    this.keepOut = [];
    this.rng = mulberry32(20240614);
    this.noise = makeNoise2D(4242);
    this.#definePond();
  }

  /** Pond definition — declared up front because the terrain is carved by it. */
  #definePond() {
    const cx = -17, cz = -1, rx = 10.5, rz = 6.8;
    const nf = makeNoise2D(99);
    const radiusFn = (a) => {
      // radius of the ellipse (rx, rz) along direction a
      const c = Math.cos(a), s = Math.sin(a);
      const base = 1 / Math.sqrt((c / rx) ** 2 + (s / rz) ** 2);
      return base * (1 + 0.10 * Math.sin(a * 3 + 0.6) + 0.06 * Math.sin(a * 5 + 2.1)
        + (nf.fbm(c * 2 + 9, s * 2 + 9, 3) - 0.5) * 0.16);
    };
    this.pondShape = { cx, cz, rx, rz, radiusFn };
  }

  /* ---------------- helpers ---------------- */
  rand(a, b) { return a + this.rng() * (b - a); }

  blocked(x, z, pad = 0) {
    for (const k of this.keepOut) {
      const dx = x - k.x, dz = z - k.z;
      if (dx * dx + dz * dz < (k.r + pad) * (k.r + pad)) return true;
    }
    return false;
  }

  /** Register a group as destructible and add it to the scene. */
  add(obj, opts = {}) {
    this.root.add(obj);
    obj.updateWorldMatrix(true, true);
    const bb = new THREE.Box3().setFromObject(obj);
    const size = bb.getSize(new THREE.Vector3());
    const center = bb.getCenter(new THREE.Vector3());
    const horiz = Math.max(size.x, size.z);
    const dest = {
      root: obj,
      name: opts.name || 'prop',
      kind: opts.kind || 'prop',
      center: center.clone(),
      base: new THREE.Vector3(center.x, bb.min.y, center.z),
      radius: opts.radius ?? THREE.MathUtils.clamp(Math.max(horiz * 0.45, size.y * 0.3), 0.7, 11),
      height: size.y,
      hp: opts.hp ?? 1,
      maxHp: opts.hp ?? 1,
      chunks: opts.noChunks ? [] : collectChunks(obj, opts),
      destroyed: false,
      toppling: null,
      toppleDir: opts.toppleDir ?? null,
      mass: opts.mass ?? Math.max(0.4, size.x * size.y * size.z * 0.35),
    };
    obj.userData.dest = dest;
    this.destructibles.push(dest);
    if (opts.petals) this.petalSources.push({ dest, points: opts.petals });
    return dest;
  }

  mesh(geo, mat, { pos, rot, scale, shadow = true, receive = true, parent = null, noChunk = false } = {}) {
    const m = new THREE.Mesh(geo, mat);
    if (pos) m.position.set(pos[0], pos[1], pos[2]);
    if (rot) m.rotation.set(rot[0], rot[1], rot[2]);
    if (scale) {
      if (typeof scale === 'number') m.scale.setScalar(scale);
      else m.scale.set(scale[0], scale[1], scale[2]);
    }
    m.castShadow = shadow;
    m.receiveShadow = receive;
    if (noChunk) m.userData.noChunk = true;
    (parent || this.root).add(m);
    return m;
  }

  /* ================================================================ *
   * BUILD
   * ================================================================ */
  build() {
    const M = mats();
    this.rng = mulberry32(20240614);
    this.destructibles.length = 0;
    this.animated.length = 0;
    this.petalSources.length = 0;
    this.keepOut.length = 0;

    this.#terrain(M);
    this.#pond(M);
    this.#zenGarden(M);
    this.#paths(M);
    this.#torii(M);
    this.#bridge(M);
    this.#pagoda(M);
    this.#teaHouse(M);
    this.#shrine(M);
    this.#lanterns(M);
    this.#trees(M);
    this.#bamboo(M);
    this.#rocks(M);
    this.#hedges(M);
    this.#props(M);
    this.#grassTufts(M);

    this.scene.add(this.root);
    return this;
  }

  dispose() {
    this.scene.remove(this.root);
    this.root.traverse((o) => {
      if (o.isMesh || o.isPoints || o.isSprite) {
        if (o.geometry) o.geometry.dispose();
      }
    });
    this.root.clear();
  }

  /* ---------------- terrain ---------------- */
  /** Analytic ground height so actors can be planted on the terrain. */
  heightAt(x, z) {
    let y;
    const d = Math.hypot(x, z);
    if (d > 54) {
      const t = Math.min(1, (d - 54) / 44);
      y = this.noise.fbm(x * 0.012 + 5, z * 0.012 + 5, 4) * 30 * t * t;
    } else {
      y = this.noise.fbm(x * 0.05, z * 0.05, 3) * 0.22 - 0.06;
    }
    // carve the pond basin
    const p = this.pondShape;
    if (p) {
      const dx = x - p.cx, dz = z - p.cz;
      const dist = Math.hypot(dx, dz);
      const a = Math.atan2(dz, dx);
      const r = p.radiusFn(a);
      if (dist < r * 1.15) {
        const t = Math.min(1, dist / r);
        y -= 1.45 * (1 - t * t) * (1 - Math.max(0, (t - 1) / 0.15) * 0);
        y += Math.max(0, t - 0.94) * 3.2;   // small lip at the shoreline
      }
    }
    return y;
  }

  #terrain(M) {
    const g = new THREE.PlaneGeometry(240, 240, 130, 130);
    g.rotateX(-Math.PI / 2);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      pos.setY(i, this.heightAt(pos.getX(i), pos.getZ(i)));
    }
    g.computeVertexNormals();
    const ground = this.mesh(g, M.grass, { shadow: false, noChunk: true });
    ground.name = 'ground';

    // mossy mounds framing the garden
    for (let i = 0; i < 7; i++) {
      const a = this.rand(0, TAU), d = this.rand(38, 52);
      const r = this.rand(5, 11);
      const hg = new THREE.SphereGeometry(r, 18, 12, 0, TAU, 0, Math.PI / 2);
      wobble(hg, 0.22, 0.35, this.rng);
      hg.scale(1, this.rand(0.22, 0.4), 1);
      this.mesh(hg, M.moss, { pos: [Math.cos(a) * d, -0.4, Math.sin(a) * d], shadow: false, noChunk: true });
    }
  }

  /* ---------------- pond + water + koi ---------------- */
  #pond(M) {
    const { cx, cz, radiusFn } = this.pondShape;

    // pond bed
    const bed = pondGeometry((a) => radiusFn(a) * 1.04, 8, 48);
    bed.translate(cx, -0.98, cz);
    const bedMesh = this.mesh(bed, M.mud, { shadow: false, noChunk: true });
    bedMesh.receiveShadow = true;

    // water surface
    const wgeo = pondGeometry(radiusFn, 22, 96);
    const waterMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uDeep: { value: new THREE.Color(0x14313a) },
        uShallow: { value: new THREE.Color(0x4d8f8a) },
        uSun: { value: new THREE.Vector3(0.5, 0.8, 0.35).normalize() },
        uChop: { value: 0.06 },
      },
      transparent: true,
      depthWrite: false,
      vertexShader: /* glsl */`
        attribute float aShore;
        varying float vShore;
        varying vec3 vWorld;
        void main(){
          vShore = aShore;
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorld = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }`,
      fragmentShader: /* glsl */`
        uniform float uTime; uniform vec3 uDeep; uniform vec3 uShallow; uniform vec3 uSun; uniform float uChop;
        varying float vShore; varying vec3 vWorld;
        float wv(vec2 p, float t){
          float h = 0.0;
          h += sin(p.x*0.9 + t*1.3)*0.5;
          h += sin(p.y*1.25 - t*1.05)*0.42;
          h += sin((p.x+p.y)*0.62 + t*0.75)*0.35;
          h += sin((p.x-p.y*1.7)*1.9 - t*2.1)*0.16;
          return h*uChop;
        }
        void main(){
          vec2 p = vWorld.xz;
          float e = 0.28;
          float h0 = wv(p, uTime);
          float hx = wv(p + vec2(e,0.0), uTime);
          float hz = wv(p + vec2(0.0,e), uTime);
          vec3 n = normalize(vec3(-(hx-h0)/e, 1.0, -(hz-h0)/e));
          vec3 v = normalize(cameraPosition - vWorld);
          float fres = pow(1.0 - clamp(dot(n,v),0.0,1.0), 3.2);
          vec3 col = mix(uDeep, uShallow, smoothstep(0.05, 0.95, vShore));
          vec3 sky = mix(vec3(0.42,0.58,0.78), vec3(0.80,0.90,1.0), 0.55 + 0.25*n.y);
          col = mix(col, sky, fres*0.8);
          vec3 hv = normalize(normalize(uSun) + v);
          float spec = pow(max(dot(n,hv),0.0), 260.0);
          col += vec3(1.0,0.96,0.86)*spec*2.2;
          float ripple = 0.5 + 0.5*sin(uTime*2.4 + p.x*2.2 + p.y*1.7 + h0*14.0);
          float foam = smoothstep(0.80, 1.0, vShore) * (0.30 + 0.70*ripple);
          col = mix(col, vec3(0.93,0.96,0.95), foam*0.5);
          float alpha = mix(0.94, 0.72, smoothstep(0.0,0.9,vShore)) + foam*0.2;
          gl_FragColor = vec4(col, clamp(alpha,0.0,1.0));
        }`,
    });
    const water = new THREE.Mesh(wgeo, waterMat);
    water.position.set(cx, -0.26, cz);
    water.renderOrder = 2;
    water.receiveShadow = false;
    this.root.add(water);
    this.water = water;
    this.animated.push({
      update: (dt, t) => { waterMat.uniforms.uTime.value = t; },
    });

    // rim rocks
    const rockGeos = [];
    for (let i = 0; i < 46; i++) {
      const a = (i / 46) * TAU + this.rand(-0.03, 0.03);
      const r = radiusFn(a) * this.rand(0.98, 1.06);
      const s = this.rand(0.5, 1.5);
      const g = new THREE.DodecahedronGeometry(s, 0);
      wobble(g, 0.3, 1.1, this.rng);
      g.scale(1, this.rand(0.5, 0.85), 1);
      g.rotateY(this.rand(0, TAU));
      g.translate(cx + Math.cos(a) * r, this.rand(-0.35, 0.12), cz + Math.sin(a) * r);
      rockGeos.push(g);
    }
    const rim = mergeGeometries(rockGeos, false);
    this.mesh(rim, M.stone, { noChunk: true });
    this.keepOut.push({ x: cx, z: cz, r: 13 });

    // lily pads
    const padGeos = [];
    for (let i = 0; i < 16; i++) {
      const a = this.rand(0, TAU), r = this.rand(1.5, radiusFn(a) * 0.8);
      const s = this.rand(0.45, 0.95);
      const g = new THREE.CircleGeometry(s, 12, 0.35, TAU - 0.7);
      g.rotateX(-Math.PI / 2);
      g.translate(cx + Math.cos(a) * r, -0.23, cz + Math.sin(a) * r);
      padGeos.push(g);
    }
    this.mesh(mergeGeometries(padGeos, false), M.leaf, { shadow: false, noChunk: true });

    // koi
    const koiGroup = new THREE.Group();
    this.root.add(koiGroup);
    const koiData = [];
    for (let i = 0; i < 9; i++) {
      const koi = new THREE.Group();
      const white = this.rng() > 0.55;
      const bodyMat = white ? M.koiWhite : M.koiOrange;
      const body = new THREE.Mesh(new THREE.SphereGeometry(0.34, 12, 8), bodyMat);
      body.scale.set(1.9, 0.72, 0.78);
      koi.add(body);
      const tail = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.5, 6), white ? M.koiOrange : M.koiWhite);
      tail.rotation.z = Math.PI / 2;
      tail.position.x = -0.62;
      koi.add(tail);
      const fin = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.26, 5), bodyMat);
      fin.position.set(0.05, 0.2, 0);
      koi.add(fin);
      koi.castShadow = false;
      koiGroup.add(koi);
      koiData.push({
        g: koi, tail,
        a: this.rand(0, TAU), rad: this.rand(1.5, 8), speed: this.rand(0.12, 0.3) * (this.rng() > 0.5 ? 1 : -1),
        y: this.rand(-0.85, -0.42), wob: this.rand(0, TAU),
      });
    }
    this.animated.push({
      update: (dt, t) => {
        for (const k of koiData) {
          k.a += k.speed * dt;
          const rr = k.rad * (1 + Math.sin(t * 0.4 + k.wob) * 0.06);
          const x = cx + Math.cos(k.a) * rr;
          const z = cz + Math.sin(k.a) * rr * 0.66;
          k.g.position.set(x, k.y + Math.sin(t * 1.6 + k.wob) * 0.06, z);
          k.g.rotation.y = -k.a - Math.PI / 2 * Math.sign(k.speed);
          k.tail.rotation.y = Math.sin(t * 7 + k.wob) * 0.5;
        }
      },
    });
  }

  /* ---------------- karesansui ---------------- */
  #zenGarden(M) {
    const cx = 23, cz = -22, w = 26, d = 19;
    const g = new THREE.PlaneGeometry(w, d, 1, 1);
    g.rotateX(-Math.PI / 2);
    this.mesh(g, M.sand, { pos: [cx, 0.02, cz], shadow: false, noChunk: true });

    // wooden border
    const borderGeos = [];
    const addBeam = (len, x, z, rot) => {
      const bg = new THREE.BoxGeometry(len, 0.42, 0.5);
      bg.rotateY(rot);
      bg.translate(x, 0.16, z);
      borderGeos.push(bg);
    };
    addBeam(w + 1, cx, cz - d / 2, 0);
    addBeam(w + 1, cx, cz + d / 2, 0);
    addBeam(d + 1, cx - w / 2, cz, Math.PI / 2);
    addBeam(d + 1, cx + w / 2, cz, Math.PI / 2);
    this.mesh(mergeGeometries(borderGeos, false), M.darkWood, { noChunk: true });

    // rock arrangements
    const clusters = [[cx - 7, cz - 3, 1.0], [cx + 5, cz + 4, 0.8], [cx + 1, cz - 5, 0.6]];
    for (const [rx, rz, s] of clusters) {
      const grp = new THREE.Group();
      grp.position.set(rx, 0, rz);
      const n = 3;
      for (let i = 0; i < n; i++) {
        const h = this.rand(1.4, 3.4) * s;
        const rg = new THREE.DodecahedronGeometry(this.rand(0.8, 1.5) * s, 1);
        wobble(rg, 0.34, 0.9, this.rng);
        rg.scale(this.rand(0.7, 1.2), h / (this.rand(0.8, 1.5) * s) * 0.9, this.rand(0.7, 1.2));
        const m = new THREE.Mesh(rg, M.stone);
        m.position.set(this.rand(-1.6, 1.6) * s, h * 0.34, this.rand(-1.6, 1.6) * s);
        m.rotation.y = this.rand(0, TAU);
        m.castShadow = true; m.receiveShadow = true;
        grp.add(m);
      }
      // moss collar
      const mg = new THREE.CylinderGeometry(2.4 * s, 2.8 * s, 0.14, 16);
      const mm = new THREE.Mesh(mg, M.moss);
      mm.position.y = 0.06;
      grp.add(mm);
      this.add(grp, { name: 'rock-cluster', kind: 'rock', hp: 2, radius: 3 * s, mass: 40, toppleDir: null });
      this.keepOut.push({ x: rx, z: rz, r: 3.4 * s });
    }
    this.keepOut.push({ x: cx, z: cz, r: 14 });
  }

  /* ---------------- paths ---------------- */
  #paths(M) {
    // stepping stones (tobi-ishi) along a curve
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(2, 0, 33), new THREE.Vector3(1, 0, 24), new THREE.Vector3(-2, 0, 16),
      new THREE.Vector3(-6, 0, 8), new THREE.Vector3(-11, 0, 2), new THREE.Vector3(-17, 0, -1),
    ]);
    const curve2 = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-2, 0, 16), new THREE.Vector3(6, 0, 15), new THREE.Vector3(14, 0, 17), new THREE.Vector3(21, 0, 16),
    ]);
    const stoneGeos = [];
    for (const c of [curve, curve2]) {
      const len = c.getLength();
      const n = Math.round(len / 1.9);
      for (let i = 0; i <= n; i++) {
        const t = i / n;
        const p = c.getPointAt(t);
        const g = new THREE.CylinderGeometry(this.rand(0.62, 0.9), this.rand(0.66, 0.95), 0.24, 9);
        wobble(g, 0.1, 2.2, this.rng);
        g.rotateY(this.rand(0, TAU));
        g.translate(p.x + this.rand(-0.25, 0.25), 0.07, p.z + this.rand(-0.25, 0.25));
        stoneGeos.push(g);
      }
    }
    this.mesh(mergeGeometries(stoneGeos, false), M.stoneWarm, { noChunk: true });

    // gravel apron in front of the tea house
    const grav = new THREE.CircleGeometry(7, 28);
    grav.rotateX(-Math.PI / 2);
    this.mesh(grav, M.sand, { pos: [22, 0.03, 16], shadow: false, noChunk: true });
  }

  /* ---------------- torii ---------------- */
  #torii(M) {
    const grp = new THREE.Group();
    grp.position.set(2, 0, 34);
    grp.rotation.y = 0.06;
    const H = 8.2, W = 8.6, R = 0.46;

    // pillars (slightly inclined inward)
    for (const s of [-1, 1]) {
      const pg = new THREE.CylinderGeometry(R * 0.86, R, H, 16);
      const p = new THREE.Mesh(pg, M.vermilion);
      p.position.set(s * W / 2, H / 2, 0);
      p.rotation.z = -s * 0.028;
      p.castShadow = true; p.receiveShadow = true;
      grp.add(p);
      // stone base
      const bg = new THREE.CylinderGeometry(R * 1.5, R * 1.7, 0.5, 14);
      const b = new THREE.Mesh(bg, M.stoneDark);
      b.position.set(s * W / 2, 0.25, 0);
      b.castShadow = true; b.receiveShadow = true;
      grp.add(b);
    }

    // nuki (lower tie beam)
    const nuki = new THREE.Mesh(new THREE.BoxGeometry(W + 1.5, 0.52, 0.42), M.vermilion);
    nuki.position.set(0, H - 1.75, 0);
    nuki.castShadow = true; nuki.receiveShadow = true;
    grp.add(nuki);

    //gakuzuka (centre strut) + plaque
    const strut = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.25, 0.34), M.vermilionDark);
    strut.position.set(0, H - 1.1, 0);
    strut.castShadow = true;
    grp.add(strut);
    const plaque = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.25, 0.16), M.blackWood);
    plaque.position.set(0, H - 1.05, 0.24);
    grp.add(plaque);
    const plaqueIn = new THREE.Mesh(new THREE.BoxGeometry(0.72, 1.0, 0.05), M.gold);
    plaqueIn.position.set(0, H - 1.05, 0.33);
    grp.add(plaqueIn);

    // shimaki + kasagi (curved top beams)
    const topGeo = (len, h, d, curveAmt) => {
      const g = new THREE.BoxGeometry(len, h, d, 24, 1, 1);
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i);
        const t = Math.abs(x) / (len / 2);
        p.setY(i, p.getY(i) + curveAmt * t * t * t);
      }
      g.computeVertexNormals();
      return g;
    };
    const shimaki = new THREE.Mesh(topGeo(W + 1.9, 0.42, 0.95, 0.62), M.vermilion);
    shimaki.position.set(0, H - 0.28, 0);
    shimaki.castShadow = true; shimaki.receiveShadow = true;
    grp.add(shimaki);

    const kasagi = new THREE.Mesh(topGeo(W + 3.0, 0.5, 1.25, 0.85), M.blackWood);
    kasagi.position.set(0, H + 0.12, 0);
    kasagi.castShadow = true; kasagi.receiveShadow = true;
    grp.add(kasagi);

    // shimenawa rope with paper streamers
    const ropePts = [];
    for (let i = 0; i <= 20; i++) {
      const t = i / 20;
      ropePts.push(new THREE.Vector3(-W / 2 + t * W, H - 2.35 - Math.sin(t * Math.PI) * 0.55, 0.3));
    }
    const rope = new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ropePts), 24, 0.14, 7, false), M.bambooDry);
    rope.castShadow = true;
    grp.add(rope);
    for (let i = 0; i < 5; i++) {
      const t = (i + 0.5) / 5;
      const x = -W / 2 + t * W;
      const y = H - 2.35 - Math.sin(t * Math.PI) * 0.55;
      for (let k = 0; k < 2; k++) {
        const shide = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.75), M.paper);
        shide.position.set(x + (k - 0.5) * 0.2, y - 0.45, 0.32);
        shide.rotation.z = (k - 0.5) * 0.3;
        grp.add(shide);
      }
    }

    this.add(grp, { name: 'torii', kind: 'structure', hp: 3, mass: 90 });
    this.keepOut.push({ x: 2, z: 34, r: 6 });
  }

  /* ---------------- arched bridge ---------------- */
  #bridge(M) {
    const grp = new THREE.Group();
    grp.position.set(-17, 0, -1);
    grp.rotation.y = Math.PI / 2;
    const SPAN = 15, WID = 2.6, RISE = 2.1;

    const deckY = (t) => Math.sin(t * Math.PI) * RISE;
    const N = 26;
    for (let i = 0; i < N; i++) {
      const t0 = i / N, t1 = (i + 1) / N;
      const x0 = -SPAN / 2 + t0 * SPAN, x1 = -SPAN / 2 + t1 * SPAN;
      const y0 = deckY(t0), y1 = deckY(t1);
      const len = Math.hypot(x1 - x0, y1 - y0) * 1.06;
      const ang = Math.atan2(y1 - y0, x1 - x0);
      const plank = new THREE.Mesh(new THREE.BoxGeometry(len, 0.16, WID), M.vermilion);
      plank.position.set((x0 + x1) / 2, (y0 + y1) / 2 + 0.34, 0);
      plank.rotation.z = ang;
      plank.castShadow = true; plank.receiveShadow = true;
      grp.add(plank);
    }
    // stringers
    for (const s of [-1, 1]) {
      const pts = [];
      for (let i = 0; i <= 12; i++) {
        const t = i / 12;
        pts.push(new THREE.Vector3(-SPAN / 2 + t * SPAN, deckY(t) + 0.14, s * (WID / 2 - 0.12)));
      }
      const beam = new THREE.Mesh(
        new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 20, 0.17, 6, false), M.vermilionDark);
      beam.castShadow = true;
      grp.add(beam);
    }
    // railings + posts
    for (const s of [-1, 1]) {
      const rpts = [];
      for (let i = 0; i <= 12; i++) {
        const t = i / 12;
        rpts.push(new THREE.Vector3(-SPAN / 2 + t * SPAN, deckY(t) + 1.28, s * (WID / 2 - 0.08)));
      }
      const rail = new THREE.Mesh(
        new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rpts), 22, 0.11, 6, false), M.vermilion);
      rail.castShadow = true;
      grp.add(rail);
      for (let i = 0; i <= 6; i++) {
        const t = i / 6;
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.17, 1.3, 0.17), M.vermilion);
        post.position.set(-SPAN / 2 + t * SPAN, deckY(t) + 0.65, s * (WID / 2 - 0.08));
        post.castShadow = true;
        grp.add(post);
        if (i < 6) {
          const cap = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 6), M.gold);
          cap.position.set(-SPAN / 2 + t * SPAN, deckY(t) + 1.36, s * (WID / 2 - 0.08));
          grp.add(cap);
        }
      }
    }
    // abutments
    for (const s of [-1, 1]) {
      const ab = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.2, WID + 0.6), M.stoneDark);
      ab.position.set(s * (SPAN / 2 + 0.5), 0.1, 0);
      ab.castShadow = true; ab.receiveShadow = true;
      grp.add(ab);
    }
    this.add(grp, { name: 'bridge', kind: 'structure', hp: 2, mass: 60 });
  }

  /* ---------------- five storey pagoda ---------------- */
  #pagoda(M) {
    const grp = new THREE.Group();
    grp.position.set(-31, 0, -28);
    grp.rotation.y = 0.32;

    // stone base
    const base = new THREE.Mesh(new THREE.BoxGeometry(11, 1.1, 11), M.stoneDark);
    base.position.y = 0.55;
    base.castShadow = true; base.receiveShadow = true;
    grp.add(base);
    const baseStep = new THREE.Mesh(new THREE.BoxGeometry(12.4, 0.5, 12.4), M.stone);
    baseStep.position.y = 0.25;
    baseStep.receiveShadow = true;
    grp.add(baseStep);

    let y = 1.1;
    const tiers = 5;
    for (let i = 0; i < tiers; i++) {
      const s = 5.4 - i * 0.52;              // body half-size
      const h = 2.5 - i * 0.12;
      const bodyGeo = new THREE.BoxGeometry(s * 2, h, s * 2);
      const body = new THREE.Mesh(bodyGeo, M.plaster);
      body.position.y = y + h / 2;
      body.castShadow = true; body.receiveShadow = true;
      grp.add(body);

      // corner posts + beams
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.34, h, 0.34), M.vermilion);
        post.position.set(sx * s, y + h / 2, sz * s);
        post.castShadow = true;
        grp.add(post);
      }
      // balcony
      const balc = new THREE.Mesh(new THREE.BoxGeometry(s * 2 + 1.5, 0.18, s * 2 + 1.5), M.darkWood);
      balc.position.y = y + 0.09;
      balc.castShadow = true; balc.receiveShadow = true;
      grp.add(balc);
      // railing
      for (const [ax, az, len] of [[0, 1, s * 2 + 1.4], [0, -1, s * 2 + 1.4], [1, 0, s * 2 + 1.4], [-1, 0, s * 2 + 1.4]]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(ax ? 0.1 : len, 0.1, az ? 0.1 : len), M.vermilion);
        rail.position.set(ax * (s + 0.68), y + 0.72, az * (s + 0.68));
        grp.add(rail);
      }
      // windows
      for (const [dx, dz, ry] of [[0, 1, 0], [0, -1, 0], [1, 0, Math.PI / 2], [-1, 0, Math.PI / 2]]) {
        const win = new THREE.Mesh(new THREE.PlaneGeometry(s * 1.1, h * 0.5), M.shoji);
        win.position.set(dx * (s + 0.02), y + h * 0.55, dz * (s + 0.02));
        win.rotation.y = ry;
        grp.add(win);
      }

      // roof
      const roofR = (s + 2.0) * 1.25;
      const roof = new THREE.Mesh(curvedRoof(roofR, 1.62 - i * 0.06, { sides: 4, sag: 1.75, flick: 0.16 }), M.roof);
      roof.position.y = y + h;
      roof.castShadow = true; roof.receiveShadow = true;
      grp.add(roof);
      // eave underside
      const under = new THREE.Mesh(new THREE.CylinderGeometry(roofR * 0.99, roofR * 0.72, 0.28, 4, 1, true), M.darkWood);
      under.rotation.y = Math.PI / 4;
      under.position.y = y + h + 0.1;
      grp.add(under);

      y += h + 0.55;
    }

    // sorin (finial)
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 4.6, 10), M.gold);
    mast.position.y = y + 2.1;
    mast.castShadow = true;
    grp.add(mast);
    for (let i = 0; i < 7; i++) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.42 - i * 0.035, 0.055, 6, 16), M.gold);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = y + 0.7 + i * 0.42;
      grp.add(ring);
    }
    const jewel = new THREE.Mesh(new THREE.SphereGeometry(0.3, 12, 10), M.gold);
    jewel.position.y = y + 4.4;
    grp.add(jewel);

    this.add(grp, { name: 'pagoda', kind: 'tower', hp: 6, mass: 260, maxChunks: 70, targetVol: 0.6 });
    this.keepOut.push({ x: -31, z: -28, r: 9 });
    this.pagodaTop = y + 4.6;
  }

  /* ---------------- tea house ---------------- */
  #teaHouse(M) {
    const grp = new THREE.Group();
    grp.position.set(24, 0, 14);
    grp.rotation.y = -0.42;
    const W = 9, D = 6.6, PLAT = 0.75;

    // platform + posts
    const plat = new THREE.Mesh(new THREE.BoxGeometry(W, PLAT, D), M.darkWood);
    plat.position.y = PLAT / 2;
    plat.castShadow = true; plat.receiveShadow = true;
    grp.add(plat);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.3, 2.7, 0.3), M.blackWood);
      post.position.set(sx * (W / 2 - 0.3), PLAT + 1.35, sz * (D / 2 - 0.3));
      post.castShadow = true;
      grp.add(post);
    }
    // engawa (veranda) slab
    const engawa = new THREE.Mesh(new THREE.BoxGeometry(W + 1.6, 0.16, 1.5), M.wood);
    engawa.position.set(0, PLAT + 0.02, D / 2 + 0.6);
    engawa.castShadow = true; engawa.receiveShadow = true;
    grp.add(engawa);
    // steps
    for (let i = 0; i < 2; i++) {
      const st = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.18, 0.5), M.wood);
      st.position.set(0, PLAT - 0.22 - i * 0.24, D / 2 + 1.4 + i * 0.5);
      st.castShadow = true; st.receiveShadow = true;
      grp.add(st);
    }

    // walls: back + sides plaster, front shoji
    const wallH = 2.5;
    const back = new THREE.Mesh(new THREE.BoxGeometry(W - 0.5, wallH, 0.22), M.plaster);
    back.position.set(0, PLAT + wallH / 2, -D / 2 + 0.2);
    back.castShadow = true; back.receiveShadow = true;
    grp.add(back);
    for (const s of [-1, 1]) {
      const side = new THREE.Mesh(new THREE.BoxGeometry(0.22, wallH, D - 0.5), M.plaster);
      side.position.set(s * (W / 2 - 0.2), PLAT + wallH / 2, 0);
      side.castShadow = true; side.receiveShadow = true;
      grp.add(side);
    }
    // shoji front (4 panels)
    for (let i = 0; i < 4; i++) {
      const pw = (W - 0.8) / 4;
      const panel = new THREE.Mesh(new THREE.BoxGeometry(pw - 0.08, wallH - 0.2, 0.1), M.shoji);
      panel.position.set(-W / 2 + 0.4 + pw * (i + 0.5), PLAT + wallH / 2, D / 2 - 0.25);
      panel.castShadow = true;
      grp.add(panel);
      const frame = new THREE.Mesh(new THREE.BoxGeometry(pw, wallH, 0.06), M.darkWood);
      frame.position.set(panel.position.x, panel.position.y, D / 2 - 0.32);
      grp.add(frame);
    }
    // interior glow
    const glow = new THREE.PointLight(0xffcf8a, 6, 12, 2);
    glow.position.set(0, PLAT + 1.5, 0);
    grp.add(glow);
    const floor = new THREE.Mesh(new THREE.BoxGeometry(W - 0.6, 0.1, D - 0.6), M.tatami);
    floor.position.y = PLAT + 0.05;
    grp.add(floor);
    // low table + cushions
    const table = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.28, 1.0), M.blackWood);
    table.position.set(0.4, PLAT + 0.35, 0.2);
    grp.add(table);
    for (const s of [-1, 1]) {
      const cush = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.12, 0.8), M.cloth);
      cush.position.set(0.4 + s * 1.3, PLAT + 0.16, 0.2);
      grp.add(cush);
    }

    // hipped curved roof
    const roofR = 6.2;
    const roof = new THREE.Mesh(curvedRoof(roofR, 2.9, { sides: 4, sag: 1.55, flick: 0.12 }), M.roofDark);
    roof.scale.set(1.32, 1, 1.06);
    roof.position.y = PLAT + wallH + 0.08;
    roof.castShadow = true; roof.receiveShadow = true;
    grp.add(roof);
    const ridge = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.28, 0.4), M.blackWood);
    ridge.position.y = PLAT + wallH + 2.62;
    grp.add(ridge);
    for (const s of [-1, 1]) {
      const onigawara = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.5, 0.34), M.blackWood);
      onigawara.position.set(s * 1.7, PLAT + wallH + 2.72, 0);
      grp.add(onigawara);
    }
    // deep eaves beam
    const eave = new THREE.Mesh(new THREE.BoxGeometry(W + 0.9, 0.22, D + 0.9), M.darkWood);
    eave.position.y = PLAT + wallH + 0.02;
    eave.castShadow = true;
    grp.add(eave);

    // wind chime under the eave
    const chime = new THREE.Group();
    const string = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.6, 4), M.paper);
    string.position.y = -0.3;
    chime.add(string);
    const bell = new THREE.Mesh(new THREE.SphereGeometry(0.19, 12, 10, 0, TAU, 0, Math.PI * 0.62), M.glass);
    chime.add(bell);
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.42), M.paper);
    strip.position.y = -0.72;
    chime.add(strip);
    chime.position.set(W / 2 - 0.6, PLAT + wallH - 0.05, D / 2 + 0.4);
    grp.add(chime);
    this.animated.push({
      root: chime,
      update: (dt, t) => {
        chime.rotation.z = Math.sin(t * 1.7) * 0.16;
        chime.rotation.x = Math.cos(t * 1.3) * 0.11;
      },
    });

    // stone lantern beside + nobori banner
    this.add(grp, { name: 'tea-house', kind: 'building', hp: 4, mass: 150, maxChunks: 60, targetVol: 0.55 });
    this.keepOut.push({ x: 24, z: 14, r: 8 });
  }

  /* ---------------- small shrine ---------------- */
  #shrine(M) {
    const grp = new THREE.Group();
    grp.position.set(9, 0, -13);
    grp.rotation.y = -0.7;

    const base = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.6, 2.6), M.stoneDark);
    base.position.y = 0.3; base.castShadow = true; base.receiveShadow = true;
    grp.add(base);
    const body = new THREE.Mesh(new THREE.BoxGeometry(2.3, 1.9, 1.8), M.vermilion);
    body.position.y = 1.55; body.castShadow = true; body.receiveShadow = true;
    grp.add(body);
    // offering slot doors
    for (const s of [-1, 1]) {
      const door = new THREE.Mesh(new THREE.PlaneGeometry(0.85, 1.1), M.darkWood);
      door.position.set(s * 0.55, 1.5, 0.92);
      grp.add(door);
    }
    const roof = new THREE.Mesh(curvedRoof(2.5, 1.1, { sides: 4, sag: 1.7, flick: 0.15 }), M.roofDark);
    roof.position.y = 2.5;
    roof.scale.set(1.15, 1, 0.95);
    roof.castShadow = true;
    grp.add(roof);
    const finial = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), M.gold);
    finial.position.y = 3.55;
    grp.add(finial);
    // rope + bells
    const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.2, 6), M.bambooDry);
    rope.rotation.z = Math.PI / 2;
    rope.position.set(0, 2.35, 0.95);
    grp.add(rope);
    for (const s of [-1, 0, 1]) {
      const bell = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), M.gold);
      bell.position.set(s * 0.7, 2.2, 0.95);
      grp.add(bell);
    }
    // saisen box
    const box = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.6, 0.8), M.darkWood);
    box.position.set(0, 0.3, 2.0);
    box.castShadow = true;
    grp.add(box);

    this.add(grp, { name: 'shrine', kind: 'building', hp: 2, mass: 30 });
    this.keepOut.push({ x: 9, z: -13, r: 3.5 });
  }

  /* ---------------- stone lanterns ---------------- */
  #lanterns(M) {
    const spots = [
      [6.5, 27], [-3.5, 18], [7, 8], [-9.5, 9.5], [17, 21], [19, -5], [-24, 12], [12, -22],
    ];
    for (const [x, z] of spots) {
      const grp = new THREE.Group();
      grp.position.set(x, 0, z);
      grp.rotation.y = this.rand(0, TAU);
      const k = this.rand(0.9, 1.15);

      const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.62 * k, 0.78 * k, 0.34, 8), M.stoneDark);
      foot.position.y = 0.17; foot.castShadow = true; foot.receiveShadow = true;
      grp.add(foot);
      const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.22 * k, 0.3 * k, 1.5 * k, 8), M.stone);
      pedestal.position.y = 0.34 + 0.75 * k; pedestal.castShadow = true;
      grp.add(pedestal);
      const platform = new THREE.Mesh(new THREE.CylinderGeometry(0.62 * k, 0.5 * k, 0.24, 8), M.stone);
      platform.position.y = 0.34 + 1.5 * k + 0.12;
      platform.castShadow = true;
      grp.add(platform);
      // fire box
      const box = new THREE.Mesh(new THREE.CylinderGeometry(0.5 * k, 0.55 * k, 0.85, 8), M.stone);
      box.position.y = platform.position.y + 0.55;
      box.castShadow = true;
      grp.add(box);
      for (let i = 0; i < 4; i++) {
        const a = i * Math.PI / 2 + Math.PI / 4;
        const win = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.44), M.lanternGlow);
        win.position.set(Math.cos(a) * 0.5 * k, box.position.y, Math.sin(a) * 0.5 * k);
        win.rotation.y = -a + Math.PI / 2;
        grp.add(win);
      }
      const light = new THREE.PointLight(0xffa53c, 2.2, 9, 2);
      light.position.y = box.position.y;
      grp.add(light);
      this.animated.push({ update: (dt, t) => { light.intensity = 1.8 + Math.sin(t * 7.3 + x) * 0.35 + Math.sin(t * 13.1) * 0.15; } });
      // roof + jewel
      const roof = new THREE.Mesh(new THREE.ConeGeometry(0.85 * k, 0.6 * k, 8), M.stoneDark);
      roof.position.y = box.position.y + 0.72;
      roof.castShadow = true;
      grp.add(roof);
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.17 * k, 10, 8), M.stone);
      cap.position.y = box.position.y + 1.12;
      grp.add(cap);

      this.add(grp, { name: 'stone-lantern', kind: 'lantern', hp: 1, mass: 6, radius: 1.1 });
      this.keepOut.push({ x, z, r: 1.2 });
    }
  }

  /* ---------------- trees ---------------- */
  #cherryTree(x, z, scale = 1, seed = 1) {
    const M = mats();
    const rng = mulberry32(seed);
    const grp = new THREE.Group();
    grp.position.set(x, 0, z);
    grp.rotation.y = rng() * TAU;

    const H = 5.2 * scale;
    const curvePts = [
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(rng() * 0.5 - 0.25, H * 0.32, rng() * 0.5 - 0.25),
      new THREE.Vector3(rng() * 1.1 - 0.55, H * 0.62, rng() * 1.1 - 0.55),
      new THREE.Vector3(rng() * 1.4 - 0.7, H * 0.86, rng() * 1.4 - 0.7),
    ];
    const curve = new THREE.CatmullRomCurve3(curvePts);

    // --- wood: trunk + root flare + branches, merged into one mesh ---
    const wood = [taperedTube(curve, (t) => (0.42 - t * 0.26) * scale, 14, 9, true)];
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU + rng();
      const rg = new THREE.CylinderGeometry(0.08 * scale, 0.26 * scale, 1.0 * scale, 6);
      const q = new THREE.Quaternion().setFromEuler(
        new THREE.Euler(-Math.sin(a) * 0.55, 0, Math.cos(a) * 0.55));
      rg.applyMatrix4(new THREE.Matrix4().compose(
        new THREE.Vector3(Math.cos(a) * 0.35 * scale, 0.3 * scale, Math.sin(a) * 0.35 * scale),
        q, new THREE.Vector3(1, 1, 1)));
      wood.push(rg);
    }

    const petals = [];
    const blossoms = [];
    const blossomsDeep = [];
    const branchCount = 5;
    for (let i = 0; i < branchCount; i++) {
      const a = (i / branchCount) * TAU + rng() * 0.8;
      const t0 = 0.55 + rng() * 0.35;
      const start = curve.getPointAt(t0);
      const len = (2.0 + rng() * 1.6) * scale;
      const end = new THREE.Vector3(
        start.x + Math.cos(a) * len,
        start.y + len * (0.55 + rng() * 0.5),
        start.z + Math.sin(a) * len,
      );
      const mid = start.clone().lerp(end, 0.5).add(new THREE.Vector3(0, 0.45 * scale, 0));
      const bc = new THREE.CatmullRomCurve3([start, mid, end]);
      wood.push(taperedTube(bc, (t) => (0.15 - t * 0.11) * scale, 8, 6, true));

      const blobs = 3 + Math.floor(rng() * 3);
      for (let b = 0; b < blobs; b++) {
        const p = bc.getPointAt(0.35 + (b / blobs) * 0.7);
        const r = (0.7 + rng() * 0.6) * scale;
        const bg = new THREE.IcosahedronGeometry(r, 1);
        wobble(bg, 0.32, 1.5, rng);
        const off = new THREE.Vector3((rng() - 0.5) * 0.9, (rng() - 0.5) * 0.6, (rng() - 0.5) * 0.9);
        bg.scale(1.2, 0.82, 1.2);
        bg.translate(p.x + off.x, p.y + off.y, p.z + off.z);
        (rng() > 0.7 ? blossomsDeep : blossoms).push(bg);
        petals.push(new THREE.Vector3(x + p.x + off.x, p.y + off.y, z + p.z + off.z));
      }
    }
    // crown
    const crown = wobble(new THREE.IcosahedronGeometry(2.0 * scale, 1), 0.28, 1.2, rng);
    crown.scale(1.3, 0.74, 1.3);
    const cp = curve.getPointAt(1);
    crown.translate(cp.x, cp.y + 0.7 * scale, cp.z);
    blossoms.push(crown);
    petals.push(new THREE.Vector3(x + cp.x, cp.y + 0.7 * scale, z + cp.z));

    const trunk = new THREE.Mesh(mergeSafe(wood), M.darkWood);
    trunk.castShadow = true; trunk.receiveShadow = true;
    grp.add(trunk);
    if (blossoms.length) {
      const bm = new THREE.Mesh(mergeSafe(blossoms), M.blossom);
      bm.castShadow = true; bm.receiveShadow = true;
      grp.add(bm);
    }
    if (blossomsDeep.length) {
      const bd = new THREE.Mesh(mergeSafe(blossomsDeep), M.blossomDeep);
      bd.castShadow = true; bd.receiveShadow = true;
      grp.add(bd);
    }

    const d = this.add(grp, {
      name: 'cherry-tree', kind: 'tree', hp: 2, mass: 45 * scale,
      petals, radius: 3.2 * scale, maxChunks: 46, targetVol: 0.5, chunkShape: 'shard',
    });
    // gentle sway
    this.animated.push({
      root: grp,
      update: (dt, t) => {
        if (d.destroyed) return;
        grp.rotation.z = Math.sin(t * 0.7 + x) * 0.012;
        grp.rotation.x = Math.cos(t * 0.55 + z) * 0.010;
      },
    });
    this.keepOut.push({ x, z, r: 1.6 * scale });
    return d;
  }

  #pineTree(x, z, scale = 1, seed = 2) {
    const M = mats();
    const rng = mulberry32(seed);
    const grp = new THREE.Group();
    grp.position.set(x, 0, z);

    const H = 6.4 * scale;
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0.5 * scale * (rng() - 0.5), H * 0.35, 0.4 * scale * (rng() - 0.5)),
      new THREE.Vector3(-0.6 * scale * (rng() - 0.5), H * 0.68, 0.5 * scale * (rng() - 0.5)),
      new THREE.Vector3(0.3 * scale, H, 0),
    ]);
    const trunkGeo = taperedTube(curve, (t) => (0.36 - t * 0.22) * scale, 12, 8, true);
    const trunk = new THREE.Mesh(trunkGeo, M.darkWood);
    trunk.castShadow = true; trunk.receiveShadow = true;
    grp.add(trunk);

    // cloud-pruned pads (merged)
    const pads = [];
    const twigs = [];
    for (let i = 0; i < 5; i++) {
      const t = 0.42 + (i / 5) * 0.58;
      const p = curve.getPointAt(Math.min(1, t));
      const a = rng() * TAU;
      const off = (1.5 - i * 0.16) * scale;
      const cx = p.x + Math.cos(a) * off * 0.7;
      const cz = p.z + Math.sin(a) * off * 0.7;
      const cy = p.y + 0.25 * scale;
      const r = (1.5 - i * 0.14) * scale;
      const pad = wobble(new THREE.IcosahedronGeometry(r, 1), 0.24, 1.1, rng);
      pad.scale(1.35, 0.42, 1.35);
      pad.translate(cx, cy, cz);
      pads.push(pad);
      const mid = new THREE.Vector3((p.x + cx) / 2, (p.y + cy) / 2, (p.z + cz) / 2);
      const dir = new THREE.Vector3(cx - p.x, cy - p.y, cz - p.z).normalize();
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
      const tw = new THREE.CylinderGeometry(0.05 * scale, 0.09 * scale, off * 0.8, 5);
      tw.applyMatrix4(new THREE.Matrix4().compose(mid, q, new THREE.Vector3(1, 1, 1)));
      twigs.push(tw);
    }
    const padMesh = new THREE.Mesh(mergeSafe(pads), M.pine);
    padMesh.castShadow = true; padMesh.receiveShadow = true;
    grp.add(padMesh);
    grp.add(new THREE.Mesh(mergeSafe(twigs), M.darkWood));
    this.add(grp, {
      name: 'pine', kind: 'tree', hp: 2, mass: 40 * scale, radius: 2.8 * scale,
      maxChunks: 40, targetVol: 0.5, chunkShape: 'shard',
    });
    this.keepOut.push({ x, z, r: 1.6 * scale });
  }

  #trees(M) {
    const cherries = [
      [-4, 20, 1.15], [14, 27, 1.0], [-27, 13, 1.25], [31, -3, 1.05],
      [-2, -19, 0.95], [17, 3, 1.1], [-38, 5, 1.0], [28, 30, 0.9],
    ];
    cherries.forEach(([x, z, s], i) => this.#cherryTree(x, z, s, 100 + i * 7));
    const pines = [
      [38, 26, 1.1], [-41, -13, 1.2], [6, -33, 1.0], [35, -34, 1.15], [-13, 31, 0.95], [42, 6, 1.05],
    ];
    pines.forEach(([x, z, s], i) => this.#pineTree(x, z, s, 500 + i * 13));
  }

  /* ---------------- bamboo grove ---------------- */
  #bamboo(M) {
    const grp = new THREE.Group();
    grp.position.set(-42, 0, 24);
    const rng = mulberry32(88);
    const culms = [];
    for (let i = 0; i < 54; i++) {
      const a = rng() * TAU, d = Math.sqrt(rng()) * 7;
      const x = Math.cos(a) * d, z = Math.sin(a) * d;
      const h = 7 + rng() * 6;
      const lean = (rng() - 0.5) * 0.16;
      const r0 = 0.12 + rng() * 0.05;
      const g = new THREE.CylinderGeometry(r0 * 0.8, r0, h, 7, 1);
      g.translate(0, h / 2, 0);
      g.rotateZ(lean);
      g.rotateX((rng() - 0.5) * 0.12);
      g.translate(x, 0, z);
      culms.push(g);
      // nodes
      for (let k = 1; k < 8; k++) {
        const y = (h / 8) * k;
        const ring = new THREE.TorusGeometry(r0 + 0.02, 0.028, 5, 8);
        ring.rotateX(Math.PI / 2);
        ring.translate(x + Math.sin(lean) * y * -1, y, z);
        culms.push(ring);
      }
    }
    const merged = mergeGeometries(culms, false);
    const mesh = new THREE.Mesh(merged, M.bamboo);
    mesh.castShadow = true; mesh.receiveShadow = true;
    grp.add(mesh);

    // leaves
    const leaves = [];
    for (let i = 0; i < 420; i++) {
      const a = rng() * TAU, d = Math.sqrt(rng()) * 7.5;
      const x = Math.cos(a) * d, z = Math.sin(a) * d;
      const y = 3.5 + rng() * 9.5;
      const g = new THREE.PlaneGeometry(0.75, 0.2);
      g.rotateZ(rng() * TAU);
      g.rotateY(rng() * TAU);
      g.translate(x, y, z);
      leaves.push(g);
    }
    const leafMesh = new THREE.Mesh(mergeGeometries(leaves, false), M.leaf);
    leafMesh.castShadow = false;
    grp.add(leafMesh);

    this.add(grp, { name: 'bamboo-grove', kind: 'bamboo', hp: 2, mass: 70, radius: 8, maxChunks: 60, targetVol: 1.2 });
    this.animated.push({
      update: (dt, t) => {
        grp.rotation.z = Math.sin(t * 0.9) * 0.008;
        grp.rotation.x = Math.cos(t * 0.7) * 0.008;
      },
    });
    this.keepOut.push({ x: -42, z: 24, r: 9 });
  }

  /* ---------------- scattered rocks ---------------- */
  #rocks(M) {
    const spots = [
      [-8, -8, 1.6], [12, 6, 1.1], [-26, -12, 2.0], [26, -8, 1.3], [2, -26, 1.5],
      [-14, 22, 1.2], [33, 18, 1.4], [-33, 22, 1.7], [8, 30, 1.0], [20, -34, 1.3],
    ];
    for (const [x, z, s] of spots) {
      const grp = new THREE.Group();
      grp.position.set(x, 0, z);
      const n = 1 + Math.floor(this.rng() * 3);
      for (let i = 0; i < n; i++) {
        const g = new THREE.DodecahedronGeometry(s * this.rand(0.5, 1.0), 1);
        wobble(g, 0.35, 0.8, this.rng);
        g.scale(this.rand(0.8, 1.3), this.rand(0.55, 0.95), this.rand(0.8, 1.3));
        const m = new THREE.Mesh(g, this.rng() > 0.7 ? M.moss : M.stone);
        m.position.set(this.rand(-1, 1) * s, s * 0.35, this.rand(-1, 1) * s);
        m.rotation.set(this.rand(0, 0.4), this.rand(0, TAU), this.rand(0, 0.4));
        m.castShadow = true; m.receiveShadow = true;
        grp.add(m);
      }
      this.add(grp, { name: 'rock', kind: 'rock', hp: 2, mass: 30 * s, radius: s * 1.3 });
      this.keepOut.push({ x, z, r: s * 1.4 });
    }
  }

  /* ---------------- hedges + fence ---------------- */
  #hedges(M) {
    const rng = mulberry32(313);
    const hedgeGeos = [];
    const segs = [
      // [x, z, len, rotY]
      [-46, -40, 22, 0.28], [-24, -46, 26, 0.05], [6, -46, 30, -0.03],
      [40, -30, 24, 1.35], [46, 0, 26, 1.5], [44, 30, 22, 1.2],
      [-48, 0, 30, 1.62], [-44, 40, 20, 0.5], [24, 44, 26, -0.15],
    ];
    for (const [x, z, len, rot] of segs) {
      const g = new THREE.BoxGeometry(len, 2.2, 1.5, Math.max(2, Math.round(len / 2)), 2, 1);
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        p.setY(i, p.getY(i) + (rng() - 0.5) * 0.22);
        p.setX(i, p.getX(i) + (rng() - 0.5) * 0.1);
      }
      g.computeVertexNormals();
      g.rotateY(rot);
      g.translate(x, 1.05, z);
      hedgeGeos.push(g);
    }
    const hedges = new THREE.Mesh(mergeGeometries(hedgeGeos, false), M.leaf);
    hedges.castShadow = true; hedges.receiveShadow = true;
    this.root.add(hedges);

    // bamboo fence along the back
    const fenceGeos = [];
    for (let i = 0; i < 120; i++) {
      const t = i / 120;
      const x = -46 + t * 92;
      const z = -47 + Math.sin(t * 3) * 1.2;
      const g = new THREE.CylinderGeometry(0.09, 0.09, 2.4, 6);
      g.translate(x, 1.2, z);
      fenceGeos.push(g);
    }
    for (const y of [0.5, 1.9]) {
      const r = new THREE.CylinderGeometry(0.07, 0.07, 92, 6);
      r.rotateZ(Math.PI / 2);
      r.translate(0, y, -47);
      fenceGeos.push(r);
    }
    const fence = new THREE.Mesh(mergeGeometries(fenceGeos, false), M.bambooDry);
    fence.castShadow = true; fence.receiveShadow = true;
    this.root.add(fence);
  }

  /* ---------------- small props ---------------- */
  #props(M) {
    // tsukubai (water basin) with ladle
    {
      const grp = new THREE.Group();
      grp.position.set(18.5, 0, 20.5);
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.7, 0.8, 10), M.stone);
      body.position.y = 0.4; body.castShadow = true; body.receiveShadow = true;
      grp.add(body);
      const water = new THREE.Mesh(new THREE.CircleGeometry(0.5, 14), new THREE.MeshStandardMaterial({
        color: 0x2e5b60, roughness: 0.15, metalness:0.2,
      }));
      water.rotation.x = -Math.PI / 2;
      water.position.y = 0.78;
      grp.add(water);
      // ladle
      const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.5, 5), M.bambooDry);
      handle.rotation.z = 0.5;
      handle.position.set(0.5, 1.0, 0);
      grp.add(handle);
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.12, 0.14, 8), M.bambooDry);
      cup.position.set(1.05, 1.28, 0);
      grp.add(cup);
      this.add(grp, { name: 'tsukubai', kind: 'prop', hp: 1, mass: 8, radius: 0.9 });
      this.keepOut.push({ x: 18.5, z: 20.5, r: 1 });
    }

    // jizo statue
    {
      const grp = new THREE.Group();
      grp.position.set(12.5, 0, -6);
      grp.rotation.y = -0.5;
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.0, 0.4, 12), M.stoneDark);
      base.position.y = 0.2; base.castShadow = true; base.receiveShadow = true;
      grp.add(base);
      const robe = new THREE.Mesh(wobble(new THREE.CapsuleGeometry(0.45, 0.8, 6, 12), 0.1, 2, this.rng), M.stoneWarm);
      robe.position.y = 1.15; robe.scale.set(1, 1.1, 0.85);
      robe.castShadow = true;
      grp.add(robe);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.32, 14, 12), M.stoneWarm);
      head.position.y = 2.0; head.castShadow = true;
      grp.add(head);
      const staff = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.9, 6), M.stone);
      staff.position.set(0.5, 1.2, 0.15);
      grp.add(staff);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.04, 6, 12), M.gold);
      ring.position.set(0, 1.5, 0.42);
      grp.add(ring);
      this.add(grp, { name: 'jizo', kind: 'statue', hp: 1, mass: 12, radius: 1.0 });
      this.keepOut.push({ x: 12.5, z: -6, r: 1.2 });
    }

    // offering / bell rope tower near shrine
    {
      const grp = new THREE.Group();
      grp.position.set(11.5, 0, -10.5);
      for (const s of [-1, 1]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 2.6, 8), M.darkWood);
        post.position.set(s * 0.8, 1.3, 0);
        post.castShadow = true;
        grp.add(post);
      }
      const roof = new THREE.Mesh(curvedRoof(1.6, 0.7, { sides: 4, sag: 1.7 }), M.roofDark);
      roof.position.y = 2.6; roof.castShadow = true;
      grp.add(roof);
      const bell = new THREE.Mesh(new THREE.SphereGeometry(0.42, 14, 10, 0, TAU, 0, Math.PI * 0.6), new THREE.MeshStandardMaterial({ color: 0x6d5a34, roughness: 0.4, metalness: 0.7 }));
      bell.position.y = 2.0; bell.castShadow = true;
      grp.add(bell);
      const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.4, 5), M.paper);
      rope.position.y = 1.2;
      grp.add(rope);
      this.add(grp, { name: 'suzu-bell', kind: 'prop', hp: 1, mass: 10, radius: 1.2 });
      this.keepOut.push({ x: 11.5, z: -10.5, r: 1.4 });
    }

    // a fewfern/ moss clumps + flower beds (static decoration)
    const clumps = [];
    for (let i = 0; i < 60; i++) {
      const a = this.rng() * TAU, d = 6 + this.rng() * 38;
      const x = Math.cos(a) * d, z = Math.sin(a) * d;
      if (this.blocked(x, z, -1.5)) continue;
      const g = new THREE.IcosahedronGeometry(this.rand(0.25, 0.6), 0);
      g.scale(1.4, 0.5, 1.4);
      g.translate(x, 0.12, z);
      clumps.push(g);
    }
    if (clumps.length) this.mesh(mergeGeometries(clumps, false), M.moss, { shadow: false, noChunk: true });
  }

  /* ---------------- instanced grass tufts ---------------- */
  #grassTufts(M) {
    const blade = new THREE.PlaneGeometry(0.2, 0.42, 1, 2);
    blade.translate(0, 0.21, 0);
    const g = blade.clone();
    g.rotateY(Math.PI / 3);
    const g3 = blade.clone();
    g3.rotateY(-Math.PI / 3);
    const tuft = mergeGeometries([blade, g, g3], false);
    tuft.computeVertexNormals();

    const count = 4200;
    const mat = new THREE.MeshStandardMaterial({
      color: 0x6f9247, roughness: 1, side: THREE.DoubleSide,
    });
    const inst = new THREE.InstancedMesh(tuft, mat, count);
    inst.instanceMatrix.setUsage(THREE.StaticDrawUsage);
    inst.castShadow = false;
    inst.receiveShadow = false;

    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const v = new THREE.Vector3();
    const s = new THREE.Vector3();
    const col = new THREE.Color();
    let placed = 0, guard = 0;
    while (placed < count && guard < count * 12) {
      guard++;
      const a = this.rng() * TAU;
      const d = 3 + Math.sqrt(this.rng()) * 46;
      const x = Math.cos(a) * d, z = Math.sin(a) * d;
      if (this.blocked(x, z, 0.4)) continue;
      // avoid the sand garden + pond interior
      if (x > 10 && x < 36 && z > -32 && z < -12) continue;
      e.set(this.rand(-0.2, 0.2), this.rand(0, TAU), this.rand(-0.2, 0.2));
      q.setFromEuler(e);
      const sc = this.rand(0.55, 1.15);
      s.set(sc, sc * this.rand(0.6, 1.25), sc);
      v.set(x, 0, z);
      m.compose(v, q, s);
      inst.setMatrixAt(placed, m);
      col.setHSL(0.245 + this.rand(-0.025, 0.025), 0.40 + this.rand(-0.08, 0.08), 0.36 + this.rand(-0.06, 0.09));
      inst.setColorAt(placed, col);
      placed++;
    }
    inst.count = placed;
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    this.root.add(inst);
    this.grassInst = inst;
  }

  /* ---------------- queries ---------------- */
  /** All destructibles sorted by distance from a point (for area damage). */
  within(pos, radius, out = []) {
    out.length = 0;
    for (const d of this.destructibles) {
      if (d.destroyed) continue;
      const dx = d.base.x - pos.x, dz = d.base.z - pos.z;
      const r = radius + d.radius;
      if (dx * dx + dz * dz <= r * r) out.push(d);
    }
    return out;
  }

  /** Rough destruction ratio for the HUD. */
  stats() {
    let total = 0, dead = 0;
    for (const d of this.destructibles) { total++; if (d.destroyed) dead++; }
    return { total, dead, alive: total - dead };
  }
}
