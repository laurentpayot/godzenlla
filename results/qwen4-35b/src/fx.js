import * as THREE from 'three';
import {
  softSprite, sparkTexture, smokeTexture, scorchTexture, mulberry32,
} from './textures.js';

const rnd = mulberry32(1337);
const rr = (a, b) => a + rnd() * (b - a);

/* ================================================================== *
 * 1. Rigid debris (chunk physics with ground bounce + settling)
 * ================================================================== */
export class DebrisSystem {
  constructor(scene, { max = 1400 } = {}) {
    this.scene = scene;
    this.max = max;
    this.group = new THREE.Group();
    this.group.name = 'debris';
    scene.add(this.group);

    this.boxGeo = new THREE.BoxGeometry(1, 1, 1);
    this.shardGeo = new THREE.DodecahedronGeometry(0.55, 0);
    this.matCache = new Map();
    this.items = [];
    this.free = [];
  }

  _mat(color, rough = 0.85, metal = 0.0) {
    const key = `${color}|${rough}|${metal}`;
    if (!this.matCache.has(key)) {
      this.matCache.set(key, new THREE.MeshStandardMaterial({
        color, roughness: rough, metalness: metal, flatShading: true,
      }));
    }
    return this.matCache.get(key);
  }

  /**
   * @param {THREE.Vector3} pos  world position
   * @param {THREE.Vector3} size full size of the chunk
   * @param {number|THREE.Color|THREE.Material} look colour / material
   */
  spawn(pos, size, look, { vel, spin = 6, geo = 'box', life = 26 } = {}) {
    if (this.items.length >= this.max) this._recycleOldest();
    const material = (look && look.isMaterial) ? look : this._mat(
      look && look.getHex ? look.getHex() : (look ?? 0x888888),
      look && look.roughness !== undefined ? look.roughness : 0.85,
      look && look.metalness !== undefined ? look.metalness : 0,
    );
    const mesh = new THREE.Mesh(geo === 'shard' ? this.shardGeo : this.boxGeo, material);
    mesh.position.copy(pos);
    mesh.scale.set(Math.max(size.x, 0.04), Math.max(size.y, 0.04), Math.max(size.z, 0.04));
    mesh.rotation.set(rr(0, 6.28), rr(0, 6.28), rr(0, 6.28));
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    mesh.matrixAutoUpdate = true;
    this.group.add(mesh);

    const it = {
      mesh,
      baseScale: mesh.scale.clone(),
      vel: vel ? vel.clone() : new THREE.Vector3(),
      spin: new THREE.Vector3(rr(-spin, spin), rr(-spin, spin), rr(-spin, spin)),
      r: 0.5 * Math.max(size.x, size.y, size.z) * 0.72,
      life,
      age: 0,
      settled: false,
      rest: 0,
    };
    this.items.push(it);
    return it;
  }

  _recycleOldest() {
    let idx = this.items.findIndex((i) => i.settled);
    if (idx < 0) idx = 0;
    const it = this.items.splice(idx, 1)[0];
    this.group.remove(it.mesh);
  }

  update(dt, onImpact) {
    const g = -26;
    for (let i = this.items.length - 1; i >= 0; i--) {
      const it = this.items[i];
      it.age += dt;
      if (it.age > it.life) {
        this.group.remove(it.mesh);
        this.items.splice(i, 1);
        continue;
      }
      if (it.settled) continue;

      it.vel.y += g * dt;
      it.mesh.position.addScaledVector(it.vel, dt);
      it.mesh.rotation.x += it.spin.x * dt;
      it.mesh.rotation.y += it.spin.y * dt;
      it.mesh.rotation.z += it.spin.z * dt;

      const floor = it.r;
      if (it.mesh.position.y < floor) {
        it.mesh.position.y = floor;
        if (it.vel.y < -3.2 && onImpact) onImpact(it.mesh.position, Math.min(1, -it.vel.y / 22), it);
        it.vel.y = -it.vel.y * 0.28;
        it.vel.x *= 0.62; it.vel.z *= 0.62;
        it.spin.multiplyScalar(0.5);
        if (Math.abs(it.vel.y) < 0.9) { it.vel.y = 0; it.settled = true; }
      }
      // gentle roll to rest
      if (it.settled && it.vel.lengthSq() > 0.0004) {
        it.vel.multiplyScalar(0.86);
        it.mesh.position.x += it.vel.x * dt;
        it.mesh.position.z += it.vel.z * dt;
      } else if (it.settled) {
        it.vel.set(0, 0, 0);
      }
      // sink + shrink away just before removal (materials are shared, so no opacity fade)
      if (it.age > it.life - 2.0) {
        const k = Math.max(0.001, (it.life - it.age) / 2.0);
        it.mesh.scale.copy(it.baseScale).multiplyScalar(k);
        it.mesh.position.y = it.r * k;
        it.settled = true;
      }
    }
  }

  get activeCount() { return this.items.length; }

  clear() {
    for (const it of this.items) this.group.remove(it.mesh);
    this.items.length = 0;
  }
}

/* ================================================================== *
 * 2. GPU point particles (dust / smoke / sparks / petals / vapor)
 * ================================================================== */
const P_VERT = /* glsl */`
  attribute float aSize;
  attribute vec3 aColor;
  attribute float aAlpha;
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    vColor = aColor;
    vAlpha = aAlpha;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = aSize * (320.0 / max(0.001, -mv.z));
    gl_Position = projectionMatrix * mv;
  }
`;
const P_FRAG = /* glsl */`
  uniform sampler2D uMap;
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    vec4 t = texture2D(uMap, gl_PointCoord);
    if (t.a < 0.01) discard;
    gl_FragColor = vec4(vColor * t.rgb, t.a * vAlpha);
  }
`;

class ParticlePool {
  constructor(scene, { max, texture, blending = THREE.NormalBlending, depthWrite = false }) {
    this.max = max;
    this.count = 0;
    const pos = new Float32Array(max * 3);
    const col = new Float32Array(max * 3);
    const size = new Float32Array(max);
    const alpha = new Float32Array(max);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
    geo.setAttribute('aAlpha', new THREE.BufferAttribute(alpha, 1));
    geo.setDrawRange(0, 0);
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 400);

    const mat = new THREE.ShaderMaterial({
      uniforms: { uMap: { value: texture } },
      vertexShader: P_VERT,
      fragmentShader: P_FRAG,
      transparent: true,
      depthWrite,
      depthTest: true,
      blending,
    });
    this.points = new THREE.Points(geo, mat);
    this.points.frustumCulled = false;
    scene.add(this.points);
    this.geo = geo;
    this.pos = pos; this.col = col; this.size = size; this.alpha = alpha;

    this.p = [];
    for (let i = 0; i < max; i++) {
      this.p.push({
        alive: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0,
        life: 0, age: 0, s0: 1, s1: 2, r: 1, g: 1, b: 1, a0: 1,
        grav: 0, drag: 0, bounce: false, turb: 0, floor: 0,
      });
    }
    this.cursor = 0;
  }

  emit(o) {
    // find a free slot (round robin)
    let tries = 0;
    while (tries < this.max) {
      const it = this.p[this.cursor];
      this.cursor = (this.cursor + 1) % this.max;
      tries++;
      if (!it.alive) {
        it.alive = true;
        it.x = o.x; it.y = o.y; it.z = o.z;
        it.vx = o.vx || 0; it.vy = o.vy || 0; it.vz = o.vz || 0;
        it.life = o.life; it.age = 0;
        it.s0 = o.size ?? 1; it.s1 = o.sizeEnd ?? it.s0;
        const c = o.color || new THREE.Color(1, 1, 1);
        it.r = c.r; it.g = c.g; it.b = c.b;
        it.a0 = o.alpha ?? 1;
        it.grav = o.gravity ?? 0;
        it.drag = o.drag ?? 0;
        it.turb = o.turb ?? 0;
        it.floor = o.floor ?? 0;
        return it;
      }
    }
    return null;
  }

  update(dt) {
    let n = 0;
    for (let i = 0; i < this.max; i++) {
      const it = this.p[i];
      if (!it.alive) continue;
      it.age += dt;
      if (it.age >= it.life) { it.alive = false; continue; }
      it.vy -= it.grav * dt;
      if (it.drag) {
        const d = Math.max(0, 1 - it.drag * dt);
        it.vx *= d; it.vy *= d; it.vz *= d;
      }
      if (it.turb) {
        it.vx += Math.sin(it.age * 3.1 + i) * it.turb * dt;
        it.vz += Math.cos(it.age * 2.7 + i * 1.7) * it.turb * dt;
      }
      it.x += it.vx * dt; it.y += it.vy * dt; it.z += it.vz * dt;
      if (it.y < it.floor) { it.y = it.floor; it.vy = Math.abs(it.vy) * 0.2; it.vx *= 0.7; it.vz *= 0.7; }

      const t = it.age / it.life;
      const k = n * 3;
      this.pos[k] = it.x; this.pos[k + 1] = it.y; this.pos[k + 2] = it.z;
      this.col[k] = it.r; this.col[k + 1] = it.g; this.col[k + 2] = it.b;
      this.size[n] = it.s0 + (it.s1 - it.s0) * t;
      // quick fade in, slow fade out
      const fin = Math.min(1, t * 8), fout = 1 - t * t;
      this.alpha[n] = it.a0 * fin * fout;
      n++;
    }
    this.geo.setDrawRange(0, n);
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.aColor.needsUpdate = true;
    this.geo.attributes.aSize.needsUpdate = true;
    this.geo.attributes.aAlpha.needsUpdate = true;
  }

  clear() { for (const it of this.p) it.alive = false; this.count = 0; }
}

/* ================================================================== *
 * 3. Effects manager
 * ================================================================== */
export class FX {
  constructor(scene, camera, groundY = 0) {
    this.scene = scene;
    this.camera = camera;
    this.groundY = groundY;

    this.soft = new ParticlePool(scene, { max: 2600, texture: softSprite(), blending: THREE.NormalBlending });
    this.smoke = new ParticlePool(scene, { max: 900, texture: smokeTexture(), blending: THREE.NormalBlending });
    this.spark = new ParticlePool(scene, { max: 900, texture: sparkTexture(), blending: THREE.AdditiveBlending, depthWrite: false });

    this.trauma = 0;
    this.shakeOffset = new THREE.Vector3();

    // shockwave rings
    this.rings = [];
    this.ringGeo = new THREE.RingGeometry(0.86, 1.0, 72);
    this.ringGeo.rotateX(-Math.PI / 2);

    // scorch decals
    this.decalGeo = new THREE.PlaneGeometry(1, 1);
    this.decalGeo.rotateX(-Math.PI / 2);
    this.decalTex = scorchTexture();
    this.decalMat = new THREE.MeshBasicMaterial({
      map: this.decalTex, transparent: true, opacity: 0.85,
      depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
      color: 0x1a1512,
    });
    this.decalGroup = new THREE.Group();
    scene.add(this.decalGroup);
    this.decals = [];

    this._tmpV = new THREE.Vector3();
    this._tmpC = new THREE.Color();
  }

  /* ---------------- camera shake ---------------- */
  shake(amount) { this.trauma = Math.min(1, this.trauma + amount); }

  /** Applies a shake offset to the camera; call restoreShake() after rendering. */
  applyShake(dt, t) {
    if (this.trauma <= 0) return;
    this.trauma = Math.max(0, this.trauma - dt * 0.85);
    const s = this.trauma * this.trauma;
    const cam = this.camera;
    const f = 26;
    this.shakeOffset.set(
      Math.sin(t * f * 1.7) * s * 0.6 + (Math.random() - 0.5) * s * 0.4,
      Math.sin(t * f * 2.3 + 1.7) * s * 0.5 + (Math.random() - 0.5) * s * 0.4,
      Math.cos(t * f * 1.9 + 0.4) * s * 0.6 + (Math.random() - 0.5) * s * 0.4,
    );
    cam.position.add(this.shakeOffset);
    cam.rotateZ(Math.sin(t * f * 1.3) * s * 0.014);
  }

  restoreShake() {
    if (this.trauma <= 0 && !this.shakeOffset.lengthSq()) return;
    this.camera.position.sub(this.shakeOffset);
    this.shakeOffset.set(0, 0, 0);
  }

  /* ---------------- shockwave ---------------- */
  shockwave(pos, { radius = 18, life = 0.85, color = 0xfff0d0, opacity = 0.75, thickness = 1 } = {}) {
    const mat = new THREE.MeshBasicMaterial({
      color, transparent: true, opacity, side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending, depthWrite: false,
    });
    const mesh = new THREE.Mesh(this.ringGeo, mat);
    mesh.position.set(pos.x, this.groundY + 0.25, pos.z);
    mesh.scale.setScalar(0.5);
    this.scene.add(mesh);
    this.rings.push({ mesh, mat, t: 0, life, radius, thickness, opacity });

    // dust ring
    const n = Math.min(90, Math.round(radius * 5));
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + rnd() * 0.3;
      const sp = radius * rr(0.55, 1.05) / life * 0.55;
      this.soft.emit({
        x: pos.x + Math.cos(a) * radius * 0.12,
        y: this.groundY + rr(0.2, 1.4),
        z: pos.z + Math.sin(a) * radius * 0.12,
        vx: Math.cos(a) * sp, vy: rr(1.5, 6.5), vz: Math.sin(a) * sp,
        life: rr(1.1, 2.4), size: rr(1.4, 3.2), sizeEnd: rr(5, 11),
        color: this._tmpC.setHSL(0.09, 0.20, rr(0.42, 0.66)),
        alpha: 0.55, gravity: 2.2, drag: 1.5, turb: 2.4, floor: this.groundY + 0.1,
      });
    }
  }

  /* ---------------- ground impact (stomp / crash) ---------------- */
  groundImpact(pos, power = 1) {
    const p = this._tmpV.set(pos.x, this.groundY, pos.z);
    const radius = 7 + power * 16;
    this.shockwave(p, { radius, life: 0.7 + power * 0.25, opacity: 0.55 + power * 0.3 });
    this.scorch(p, 1.1 + power * 2.4);

    const n = Math.round(40 + power * 70);
    for (let i = 0; i < n; i++) {
      const a = rnd() * Math.PI * 2;
      const sp = rr(3, 16) * power;
      this.soft.emit({
        x: p.x + Math.cos(a) * rr(0, 2), y: this.groundY + rr(0.2, 2.5), z: p.z + Math.sin(a) * rr(0, 2),
        vx: Math.cos(a) * sp, vy: rr(4, 17) * power, vz: Math.sin(a) * sp,
        life: rr(1.2, 2.8), size: rr(1, 2.6), sizeEnd: rr(4, 10),
        color: this._tmpC.setHSL(0.08, 0.22, rr(0.36, 0.62)),
        alpha: 0.6, gravity: 6, drag: 1.1, turb: 3, floor: this.groundY + 0.1,
      });
    }
    for (let i = 0; i < Math.round(10 + power * 16); i++) {
      const a = rnd() * Math.PI * 2;
      this.smoke.emit({
        x: p.x, y: this.groundY + rr(0.5, 3), z: p.z,
        vx: Math.cos(a) * rr(1, 5), vy: rr(3, 8), vz: Math.sin(a) * rr(1, 5),
        life: rr(2.5, 5), size: rr(3, 7), sizeEnd: rr(12, 22),
        color: this._tmpC.setHSL(0.08, 0.05, rr(0.22, 0.42)),
        alpha: 0.42, gravity: -0.6, drag: 0.7, turb: 1.6,
      });
    }
    this.shake(0.22 + power * 0.4);
  }

  /* ---------------- destruction puff ---------------- */
  debrisBurst(pos, scale = 1, color = 0x8a7a63) {
    this._tmpC.set(color);
    for (let i = 0; i < Math.round(14 * scale); i++) {
      const a = rnd() * Math.PI * 2;
      this.soft.emit({
        x: pos.x + rr(-1, 1) * scale, y: pos.y + rr(-0.5, 1.5) * scale, z: pos.z + rr(-1, 1) * scale,
        vx: Math.cos(a) * rr(1, 7) * scale, vy: rr(1, 7), vz: Math.sin(a) * rr(1, 7) * scale,
        life: rr(0.9, 2.1), size: rr(0.8, 2.2) * scale, sizeEnd: rr(3, 7) * scale,
        color: this._tmpC.clone().offsetHSL(0, 0, rr(-0.12, 0.12)),
        alpha: 0.5, gravity: 3.5, drag: 1.4, turb: 2.6, floor: this.groundY + 0.1,
      });
    }
    for (let i = 0; i < Math.round(4 * scale); i++) {
      this.smoke.emit({
        x: pos.x, y: pos.y + rr(0, 2) * scale, z: pos.z,
        vx: rr(-2, 2), vy: rr(1.5, 4), vz: rr(-2, 2),
        life: rr(1.8, 3.6), size: rr(2, 4) * scale, sizeEnd: rr(7, 13) * scale,
        color: this._tmpC.setHSL(0.08, 0.04, rr(0.28, 0.45)).clone(),
        alpha: 0.35, gravity: -0.4, drag: 0.9, turb: 1.4,
      });
    }
  }

  /* ---------------- scorch decal ---------------- */
  scorch(pos, radius) {
    const r = THREE.MathUtils.clamp(radius, 0.8, 4.6);   // half-width, metres
    const m = new THREE.Mesh(this.decalGeo, this.decalMat.clone());
    m.material.opacity = rr(0.26, 0.46);
    m.position.set(pos.x, this.groundY + 0.03 + this.decals.length * 0.0009, pos.z);
    m.rotation.y = rnd() * Math.PI * 2;
    m.scale.setScalar(r * 2);
    m.renderOrder = 1;
    this.decalGroup.add(m);
    this.decals.push(m);
    if (this.decals.length > 90) {
      const old = this.decals.shift();
      this.decalGroup.remove(old);
      old.material.dispose();
    }
  }

  /* ---------------- water splash ---------------- */
  splash(pos, scale = 1) {
    for (let i = 0; i < Math.round(40 * scale); i++) {
      const a = rnd() * Math.PI * 2;
      const sp = rr(1, 7) * scale;
      this.soft.emit({
        x: pos.x, y: 0.1, z: pos.z,
        vx: Math.cos(a) * sp, vy: rr(4, 13) * scale, vz: Math.sin(a) * sp,
        life: rr(0.7, 1.7), size: rr(0.5, 1.4) * scale, sizeEnd: rr(2, 4) * scale,
        color: this._tmpC.setHSL(0.52, 0.35, rr(0.72, 0.92)),
        alpha: 0.85, gravity: 12, drag: 0.4, floor: -0.2,
      });
    }
    for (let i = 0; i < Math.round(8 * scale); i++) {
      const a = rnd() * Math.PI * 2;
      this.smoke.emit({
        x: pos.x, y: 0.2, z: pos.z,
        vx: Math.cos(a) * rr(1, 4), vy: rr(1, 3), vz: Math.sin(a) * rr(1, 4),
        life: rr(1, 2.2), size: rr(1.5, 3) * scale, sizeEnd: rr(5, 9) * scale,
        color: this._tmpC.setHSL(0.5, 0.15, 0.85).clone(),
        alpha: 0.3, gravity: -0.5, drag: 1.2, turb: 1.5,
      });
    }
  }

  /* ---------------- fire / embers ---------------- */
  fire(pos, scale = 1, life = 1.4) {
    for (let i = 0; i < Math.round(20 * scale); i++) {
      const a = rnd() * Math.PI * 2;
      this.spark.emit({
        x: pos.x, y: pos.y, z: pos.z,
        vx: Math.cos(a) * rr(1, 8) * scale, vy: rr(3, 13), vz: Math.sin(a) * rr(1, 8) * scale,
        life: rr(0.4, life), size: rr(0.4, 1.4) * scale, sizeEnd: 0.1,
        color: this._tmpC.setHSL(rr(0.02, 0.12), 1, rr(0.5, 0.72)),
        alpha: 1, gravity: 7, drag: 0.5, floor: this.groundY,
      });
    }
    for (let i = 0; i < Math.round(6 * scale); i++) {
      this.smoke.emit({
        x: pos.x + rr(-1, 1), y: pos.y + rr(0, 2), z: pos.z + rr(-1, 1),
        vx: rr(-1.5, 1.5), vy: rr(3, 7), vz: rr(-1.5, 1.5),
        life: rr(2, 4.5), size: rr(2, 5) * scale, sizeEnd: rr(9, 16) * scale,
        color: this._tmpC.setHSL(0.06, 0.15, rr(0.12, 0.3)).clone(),
        alpha: 0.5, gravity: -1.2, drag: 0.8, turb: 1.8,
      });
    }
  }

  /* ---------------- ambient petals ---------------- */
  petal(pos) {
    this.soft.emit({
      x: pos.x, y: pos.y, z: pos.z,
      vx: rr(-0.6, 1.4), vy: rr(-0.9, -0.3), vz: rr(-0.6, 1.4),
      life: rr(6, 11), size: rr(0.28, 0.5), sizeEnd: 0.3,
      color: this._tmpC.setHSL(rr(0.93, 0.98), rr(0.5, 0.85), rr(0.72, 0.88)),
      alpha: 0.95, gravity: 0.35, drag: 0.35, turb: 1.5, floor: this.groundY + 0.05,
    });
  }

  /* ---------------- atomic breath ---------------- */
  buildBeam() {
    const group = new THREE.Group();
    group.visible = false;

    const coreMat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uIntensity: { value: 0 } },
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: /* glsl */`
        varying vec2 vUv; varying vec3 vN; varying vec3 vView;
        void main(){
          vUv = uv;
          vec4 mv = modelViewMatrix * vec4(position,1.0);
          vN = normalize(normalMatrix * normal);
          vView = normalize(-mv.xyz);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */`
        uniform float uTime; uniform float uIntensity;
        varying vec2 vUv; varying vec3 vN; varying vec3 vView;
        float h(vec2 p){ return fract(sin(dot(p, vec2(41.3,289.1)))*43758.5453); }
        float n2(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
          return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
        void main(){
          float fres = pow(1.0 - abs(dot(normalize(vN), normalize(vView))), 1.6);
          float flow = n2(vec2(vUv.y*7.0 - uTime*9.0, vUv.x*4.0 + uTime*2.0));
          float flow2 = n2(vec2(vUv.y*17.0 - uTime*20.0, vUv.x*9.0));
          float body = 0.35 + flow*0.5 + flow2*0.35;
          vec3 col = mix(vec3(0.16,0.52,1.0), vec3(0.72,0.93,1.0), body*0.42 + fres*0.3);
          float a = (0.30 + fres*0.8) * body * uIntensity;
          gl_FragColor = vec4(col * (0.85 + uIntensity*0.45), clamp(a,0.0,1.0));
        }`,
    });

    const coreGeo = new THREE.CylinderGeometry(0.30, 0.85, 1, 20, 1, true);
    coreGeo.translate(0, 0.5, 0);
    coreGeo.rotateX(Math.PI / 2);
    const core = new THREE.Mesh(coreGeo, coreMat);
    group.add(core);

    const glowGeo = new THREE.CylinderGeometry(0.85, 2.1, 1, 18, 1, true);
    glowGeo.translate(0, 0.5, 0);
    glowGeo.rotateX(Math.PI / 2);
    const glowMat = coreMat.clone();
    glowMat.uniforms = { uTime: { value: 0 }, uIntensity: { value: 0 } };
    const glow = new THREE.Mesh(glowGeo, glowMat);
    group.add(glow);

    // muzzle flare
    const flareMat = new THREE.SpriteMaterial({
      map: softSprite('rgba(210,245,255,1)', 'rgba(40,120,255,0)'),
      blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, color: 0x9fdcff,
    });
    const flare = new THREE.Sprite(flareMat);
    flare.scale.setScalar(6);
    group.add(flare);

    const light = new THREE.PointLight(0x86c9ff, 0, 90, 2);
    group.add(light);

    // impact ball (renderOrder above the ground decals so scorch never punches a hole in it)
    const impactMat = new THREE.MeshBasicMaterial({
      color: 0xa9dcff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending,
      depthWrite: false, side: THREE.BackSide,
    });
    const impact = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 16), impactMat);
    impact.visible = false;
    impact.renderOrder = 6;

    return { group, core, glow, flare, light, impact, impactMat, coreMat, glowMat };
  }

  update(dt, t) {
    this.soft.update(dt);
    this.smoke.update(dt);
    this.spark.update(dt);

    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.t += dt;
      const k = r.t / r.life;
      if (k >= 1) {
        this.scene.remove(r.mesh); r.mat.dispose(); this.rings.splice(i, 1); continue;
      }
      const e = 1 - Math.pow(1 - k, 3);
      r.mesh.scale.setScalar(0.5 + e * r.radius);
      r.mat.opacity = r.opacity * (1 - k) * (1 - k);
    }
  }

  clearDynamic() {
    this.soft.clear(); this.smoke.clear(); this.spark.clear();
    for (const r of this.rings) { this.scene.remove(r.mesh); r.mat.dispose(); }
    this.rings.length = 0;
    for (const d of this.decals) { this.decalGroup.remove(d); d.material.dispose(); }
    this.decals.length = 0;
    this.trauma = 0;
  }
}
