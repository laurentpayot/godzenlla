import * as THREE from 'three';

const TAU = Math.PI * 2;

/* ================================================================== *
 * Atomic breath beam
 * ================================================================== */
export class Beam {
  constructor(scene, fx) {
    this.fx = fx;
    const b = fx.buildBeam();
    this.parts = b;
    this.group = b.group;
    scene.add(this.group);
    scene.add(b.impact);
    this.impactWorld = new THREE.Vector3();
    this.active = false;
    this.t = 0;
    this.len = 0;
    this.up = new THREE.Vector3(0, 1, 0);
    this._q = new THREE.Quaternion();
    this._m = new THREE.Matrix4();
  }

  show(origin, dir, length, intensity) {
    const { group, core, glow, flare, light, coreMat, glowMat } = this.parts;
    group.visible = true;
    group.position.copy(origin);
    this._m.lookAt(new THREE.Vector3(0, 0, 0), dir.clone().negate(), this.up);
    this._q.setFromRotationMatrix(this._m);
    group.quaternion.copy(this._q);

    const w = 0.85 + intensity * 0.3;
    core.scale.set(w, w, length);
    glow.scale.set(1 + intensity * 0.25, 1 + intensity * 0.25, length * 1.02);
    this.t += 0.016;
    coreMat.uniforms.uTime.value = this.t;
    glowMat.uniforms.uTime.value = this.t * 0.7;
    coreMat.uniforms.uIntensity.value = intensity;
    glowMat.uniforms.uIntensity.value = intensity * 0.4;
    flare.scale.setScalar(2.4 + intensity * 3.2 + Math.sin(this.t * 40) * 0.4);
    light.intensity = 45 * intensity;
    light.distance = 60 + intensity * 60;
    this.len = length;
    this.active = true;
  }

  impactAt(pos, intensity) {
    const { impact, impactMat } = this.parts;
    impact.visible = true;
    impact.position.copy(pos);
    impact.scale.setScalar(0.9 + intensity * 1.5 + Math.random() * 0.35);
    impactMat.opacity = 0.4 + intensity * 0.3;
    this.impactWorld.copy(pos);
  }

  hide() {
    this.group.visible = false;
    this.parts.impact.visible = false;
    this.parts.light.intensity = 0;
    this.active = false;
  }
}

/* ================================================================== *
 * Destruction manager
 * ================================================================== */
export class Destruction {
  /**
   * @param {THREE.Scene} scene
   * @param {import('./garden.js').Garden} garden
   * @param {import('./fx.js').FX} fx
   * @param {import('./fx.js').DebrisSystem} debris
   */
  constructor(scene, garden, fx, debris) {
    this.scene = scene;
    this.garden = garden;
    this.fx = fx;
    this.debris = debris;
    this.toppling = [];
    this.destroyedCount = 0;
    this.onShatter = null;
    this.onCrack = null;
    this._v = new THREE.Vector3();
    this._v2 = new THREE.Vector3();
    this._q = new THREE.Quaternion();
    this.beam = new Beam(scene, fx);
  }

  get remaining() {
    let n = 0;
    for (const d of this.garden.destructibles) if (!d.destroyed) n++;
    return n;
  }

  /* -------------------------------------------------------------- *
   * Apply damage. Returns 'hit' | 'destroyed' | null
   * -------------------------------------------------------------- */
  damage(dest, impactPos, power = 1, opts = {}) {
    if (!dest || dest.destroyed) return null;
    // already collapsing: a second hit just finishes it off (never queue twice)
    if (dest.toppling) {
      this.shatter(dest, impactPos, power, opts.vapor);
      return 'destroyed';
    }
    dest.hp -= power;
    const vapor = !!opts.vapor;

    if (dest.hp > 0) {
      // chip a couple of pieces off without toppling
      this.#chip(dest, impactPos, Math.min(4, Math.ceil(power * 2)), vapor);
      this.fx.debrisBurst(dest.center, 0.5 + power * 0.3, vapor ? 0xbfe0ff : 0x8a7a63);
      this.fx.shake(0.06 * power);
      return 'hit';
    }

    const tall = ['tower', 'tree', 'building', 'bamboo'].includes(dest.kind) || dest.height > 6;
    if (tall && !opts.instant && this.toppling.length < 6) {
      this.#startTopple(dest, impactPos, power, vapor);
      return 'hit';
    }
    this.shatter(dest, impactPos, power, vapor);
    return 'destroyed';
  }

  #chip(dest, impactPos, n, vapor) {
    const chunks = dest.chunks;
    if (!chunks.length) return;
    const root = dest.root;
    root.updateWorldMatrix(true, false);
    for (let i = 0; i < n; i++) {
      const c = chunks[(Math.random() * chunks.length) | 0];
      const wp = this._v.copy(c.c).applyMatrix4(root.matrixWorld);
      const dir = this._v2.copy(wp).sub(impactPos).normalize();
      const vel = new THREE.Vector3(
        dir.x * 4 + (Math.random() - 0.5) * 3,
        3 + Math.random() * 5,
        dir.z * 4 + (Math.random() - 0.5) * 3,
      );
      this.debris.spawn(wp, c.s, c.material || c.color, {
        vel, spin: 9, geo: c.shape, life: 12 + Math.random() * 6,
      });
    }
  }

  /* -------------------------------------------------------------- */
  #startTopple(dest, impactPos, power, vapor) {
    const axis = new THREE.Vector3();
    if (impactPos) {
      axis.copy(dest.base).sub(impactPos);
      axis.y = 0;
      if (axis.lengthSq() < 0.001) axis.set(1, 0, 0);
      axis.normalize();
    } else {
      axis.set(Math.random() - 0.5, 0, Math.random() - 0.5).normalize();
    }
    // rotate away from the impact: axis = up x awayDir
    const away = axis.clone().negate();
    const rotAxis = new THREE.Vector3(0, 1, 0).cross(away).normalize();
    if (rotAxis.lengthSq() < 0.01) rotAxis.set(1, 0, 0);

    dest.toppling = {
      t: 0,
      dur: THREE.MathUtils.clamp(0.55 + dest.height * 0.055, 0.6, 1.9),
      rotAxis,
      maxAngle: Math.PI * 0.52,
      baseQuat: dest.root.quaternion.clone(),
      vapor,
      power,
      dustTimer: 0,
    };
    this.toppling.push(dest);
    if (this.onCrack) this.onCrack(dest);
  }

  #updateToppling(dt) {
    for (let i = this.toppling.length - 1; i >= 0; i--) {
      const d = this.toppling[i];
      const tp = d.toppling;
      if (!tp) { this.toppling.splice(i, 1); continue; }
      tp.t += dt;
      const k = Math.min(1, tp.t / tp.dur);
      // accelerate like a real collapse
      const e = k * k * (0.35 + 0.65 * k);
      const ang = tp.maxAngle * e;
      this._q.setFromAxisAngle(tp.rotAxis, ang);
      d.root.quaternion.copy(this._q).multiply(tp.baseQuat);

      // grinding dust at the base
      tp.dustTimer -= dt;
      if (tp.dustTimer <= 0) {
        tp.dustTimer = 0.05;
        const p = this._v.copy(d.base);
        this.fx.soft.emit({
          x: p.x + (Math.random() - 0.5) * d.radius * 2,
          y: 0.3 + Math.random() * 1.5,
          z: p.z + (Math.random() - 0.5) * d.radius * 2,
          vx: (Math.random() - 0.5) * 3, vy: 1 + Math.random() * 3, vz: (Math.random() - 0.5) * 3,
          life: 1.6 + Math.random() * 2, size: 1.5 + Math.random() * 2, sizeEnd: 6 + Math.random() * 6,
          color: new THREE.Color().setHSL(0.09, 0.16, 0.4 + Math.random() * 0.2),
          alpha: 0.45, gravity: 2, drag: 1.3, turb: 2.4, floor: 0.1,
        });
      }

      if (k >= 1) {
        this.toppling.splice(i, 1);
        d.toppling = null;
        // slam into the ground
        const land = this._v.copy(d.base);
        this.fx.groundImpact(land, 0.5 + Math.min(1, d.mass / 120));
        this.shatter(d, land, tp.power, tp.vapor);
      }
    }
  }

  /* -------------------------------------------------------------- *
   * Turn a destructible into flying debris
   * -------------------------------------------------------------- */
  shatter(dest, impactPos, power = 1, vapor = false) {
    if (dest.destroyed) return;
    dest.destroyed = true;
    this.destroyedCount++;
    const root = dest.root;
    root.updateWorldMatrix(true, false);
    const mw = root.matrixWorld;

    const chunks = dest.chunks;
    const budget = Math.min(chunks.length, 70);
    for (let i = 0; i < budget; i++) {
      const c = chunks[(i * chunks.length / budget) | 0] || chunks[i];
      const wp = this._v.copy(c.c).applyMatrix4(mw).clone();
      const away = wp.clone().sub(impactPos || dest.center);
      if (away.lengthSq() < 0.01) away.set(Math.random() - 0.5, 0.4, Math.random() - 0.5);
      away.normalize();
      const heightFactor = THREE.MathUtils.clamp((wp.y - dest.base.y) / Math.max(1, dest.height), 0, 1);
      const spread = 3 + power * 7 + heightFactor * 6;
      const vel = new THREE.Vector3(
        away.x * spread + (Math.random() - 0.5) * 4,
        2.5 + Math.random() * 7 + heightFactor * 5,
        away.z * spread + (Math.random() - 0.5) * 4,
      );
      this.debris.spawn(wp, c.s, c.material || c.color, {
        vel, spin: 4 + power * 8, geo: c.shape,
        life: 20 + Math.random() * 18,
      });
    }

    // dust / vapour
    const scale = THREE.MathUtils.clamp(dest.radius * 0.6, 0.8, 4);
    if (vapor) {
      for (let i = 0; i < 18; i++) {
        this.fx.soft.emit({
          x: dest.center.x + (Math.random() - 0.5) * dest.radius * 2,
          y: dest.center.y + (Math.random() - 0.5) * dest.height * 0.8,
          z: dest.center.z + (Math.random() - 0.5) * dest.radius * 2,
          vx: (Math.random() - 0.5) * 5, vy: 2 + Math.random() * 6, vz: (Math.random() - 0.5) * 5,
          life: 1.4 + Math.random() * 1.8, size: 1.5 + Math.random() * 2.5, sizeEnd: 8 + Math.random() * 8,
          color: new THREE.Color().setHSL(0.55, 0.5, 0.75 + Math.random() * 0.2),
          alpha: 0.6, gravity: -1, drag: 1.2, turb: 3,
        });
      }
      for (let i = 0; i < 26; i++) {
        this.fx.spark.emit({
          x: dest.center.x, y: dest.center.y + Math.random() * dest.height, z: dest.center.z,
          vx: (Math.random() - 0.5) * 14, vy: Math.random() * 10, vz: (Math.random() - 0.5) * 14,
          life: 0.4 + Math.random() * 0.9, size: 0.5 + Math.random(), sizeEnd: 0.05,
          color: new THREE.Color().setHSL(0.55 + Math.random() * 0.08, 1, 0.7),
          alpha: 1, gravity: 4, drag: 0.6,
        });
      }
    } else {
      this.fx.debrisBurst(dest.center, scale, 0x8a7a63);
      if (dest.kind === 'tree' || dest.kind === 'bamboo') {
        // leaf / petal explosion
        for (let i = 0; i < 40; i++) {
          this.fx.petal(new THREE.Vector3(
            dest.center.x + (Math.random() - 0.5) * dest.radius * 3,
            1 + Math.random() * dest.height,
            dest.center.z + (Math.random() - 0.5) * dest.radius * 3));
        }
      }
    }
    if (dest.mass > 60) {
      this.fx.scorch(dest.base, Math.min(4.2, dest.radius * 0.75));
      this.fx.shake(0.12);
    }

    root.visible = false;
    if (this.onShatter) this.onShatter(dest);
  }

  /* -------------------------------------------------------------- *
   * Area damage (stomp / swipe / beam)
   * -------------------------------------------------------------- */
  areaDamage(pos, radius, power, opts = {}) {
    const hits = this.garden.within(pos, radius).slice();
    let destroyed = 0;
    for (const d of hits) {
      const dist = Math.hypot(d.base.x - pos.x, d.base.z - pos.z);
      const falloff = THREE.MathUtils.clamp(1 - dist / (radius + d.radius), 0.25, 1);
      const res = this.damage(d, pos, power * falloff * (opts.powerScale ?? 1), opts);
      if (res === 'destroyed') destroyed++;
    }
    return destroyed;
  }

  /* -------------------------------------------------------------- *
   * Atomic beam sweep
   * -------------------------------------------------------------- */
  beamUpdate(origin, dir, dt, { maxLen = 160, intensity = 1, vapor = true } = {}) {
    // find where the beam ends: ground intersection or max range
    let len = maxLen;
    if (dir.y < -0.02) {
      const tGround = (0.05 - origin.y) / dir.y;
      if (tGround > 0 && tGround < maxLen) len = tGround;
    } else if (dir.y > 0.02) {
      len = Math.min(maxLen, (60 - origin.y) / dir.y);
    }
    len = Math.max(4, len);

    const end = this._v.copy(origin).addScaledVector(dir, len).clone();
    this.beam.show(origin, dir, len, intensity);
    this.beam.impactAt(end, intensity);

    // damage everything inside the corridor
    const corridorR = 1.6 + intensity * 1.9;
    const a = this._v2.copy(dir);
    const tmp = new THREE.Vector3();
    const list = this.garden.destructibles;
    for (const d of list) {
      if (d.destroyed) continue;
      tmp.copy(d.center).sub(origin);
      const proj = tmp.dot(a);
      if (proj < 0 || proj > len + d.radius) continue;
      const perp = Math.sqrt(Math.max(0, tmp.lengthSq() - proj * proj));
      if (perp > corridorR + d.radius * 0.85) continue;
      const hitPoint = origin.clone().addScaledVector(a, proj);
      const power = 3.2 * dt * 60 * (1 - proj / (len + 1)) * intensity;
      const res = this.damage(d, hitPoint, Math.max(0.35, power), { vapor, instant: false });
      if (res === 'hit' && Math.random() < 0.25) {
        this.fx.fire(hitPoint, 0.5, 0.7);
      }
    }

    // ground scorch + sparks along the impact point
    if (end.y < 1.2) {
      if (Math.random() < 0.35) this.fx.scorch(new THREE.Vector3(end.x, 0, end.z), 1.2 + intensity * 1.6);
      this.fx.fire(end, 1.2 * intensity, 1.2);
      this.fx.shake(0.05);
    }
    for (let i = 0; i < 3; i++) {
      const p = origin.clone().addScaledVector(dir, len * (0.3 + Math.random() * 0.7));
      this.fx.spark.emit({
        x: p.x, y: p.y, z: p.z,
        vx: (Math.random() - 0.5) * 6, vy: (Math.random() - 0.2) * 6, vz: (Math.random() - 0.5) * 6,
        life: 0.25 + Math.random() * 0.5, size: 0.6 + Math.random(), sizeEnd: 0.05,
        color: new THREE.Color().setHSL(0.56, 1, 0.72),
        alpha: 1, gravity: 2, drag: 1,
      });
    }
    return { end, len };
  }

  update(dt) {
    this.#updateToppling(dt);
  }

  reset() {
    this.toppling.length = 0;
    this.destroyedCount = 0;
    this.beam.hide();
  }
}
