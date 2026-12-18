import * as THREE from 'three';
import { OrbitControls } from '../vendor/OrbitControls.js';
import { Garden } from './garden.js';
import { Godzilla } from './godzilla.js';
import { FX, DebrisSystem } from './fx.js';
import { Destruction } from './destruction.js';
import { Audio } from './audio.js';
import { skyTexture, softSprite } from './textures.js';

const TAU = Math.PI * 2;
const clamp = THREE.MathUtils.clamp;

/* ================================================================== *
 * App
 * ================================================================== */
class App {
  constructor() {
    this.canvas = document.getElementById('scene');
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas, antialias: true, powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.setSize(innerWidth, innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.scene = new THREE.Scene();
    this.scene.background = skyTexture();
    this.scene.fog = new THREE.Fog(0xbcd4e8, 90, 300);

    this.camera = new THREE.PerspectiveCamera(52, innerWidth / innerHeight, 0.5, 800);
    this.camera.position.set(46, 26, 54);

    this.controls = new OrbitControls(this.camera, this.canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.06;
    this.controls.target.set(0, 4, 0);
    this.controls.maxPolarAngle = Math.PI * 0.495;
    this.controls.minDistance = 8;
    this.controls.maxDistance = 190;
    this.controls.autoRotate = true;
    this.controls.autoRotateSpeed = 0.35;

    this.#lights();

    this.fx = new FX(this.scene, this.camera, 0);
    this.debris = new DebrisSystem(this.scene, { max: 1500 });
    this.garden = new Garden(this.scene, this.fx);
    this.garden.build();
    this.destroy = new Destruction(this.scene, this.garden, this.fx, this.debris);
    this.godzilla = new Godzilla(this.scene, this.fx);

    this.audio = new Audio();
    this.clock = new THREE.Clock();
    this.elapsed = 0;
    this.fps = 60;
    this.fpsAcc = 0;
    this.fpsFrames = 0;
    this.realAcc = 0;

    this.state = 'dormant';   // dormant | entering | rampage | idle
    this.followCam = true;
    this.petalTimer = 0;
    this.director = { state: 'wait', t: 0, target: null, attack: null, cooldown: 0 };
    this.destroyedTotal = 0;

    this.destroy.onShatter = (d) => {
      this.destroyedTotal++;
      this.audio.crumble(clamp(d.mass / 80, 0.3, 1.4));
      this.updateHud();
    };
    this.destroy.onCrack = () => this.audio.crumble(0.5);
    this.godzilla.onStep = (i) => {
      const p = this.godzilla.footWorld(i, new THREE.Vector3());
      this.fx.groundImpact(new THREE.Vector3(p.x, 0, p.z), 0.16);
      this.audio.step(0.7);
      // crush whatever is under the foot
      if (this.state !== 'dormant') {
        this.destroy.areaDamage(new THREE.Vector3(p.x, 0, p.z), 3.2, 1.1, { powerScale: 1 });
      }
      // splash if in the pond
      const pond = this.garden.pondShape;
      if (pond) {
        const dx = p.x - pond.cx, dz = p.z - pond.cz;
        const a = Math.atan2(dz, dx);
        if (Math.hypot(dx, dz) < pond.radiusFn(a)) {
          this.fx.splash(new THREE.Vector3(p.x, 0, p.z), 3);
          this.audio.splash();
        }
      }
    };

    this.#ui();
    addEventListener('resize', () => this.#resize());
    addEventListener('keydown', (e) => this.#key(e));
    this.updateHud();
    this.#showLanUrl();
    this.renderer.setAnimationLoop(() => this.#frame());
  }

  /* ------------------------------------------------------------ */
  #lights() {
    const hemi = new THREE.HemisphereLight(0xcfe4ff, 0x6b7a4a, 0.75);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xfff2d8, 2.5);
    sun.position.set(48, 62, 34);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    const s = 68;
    sun.shadow.camera.left = -s;
    sun.shadow.camera.right = s;
    sun.shadow.camera.top = s;
    sun.shadow.camera.bottom = -s;
    sun.shadow.camera.near = 1;
    sun.shadow.camera.far = 220;
    sun.shadow.bias = -0.0006;
    sun.shadow.normalBias = 0.035;
    this.scene.add(sun);
    this.sun = sun;

    const fill = new THREE.DirectionalLight(0x9fc4ff, 0.4);
    fill.position.set(-40, 30, -50);
    this.scene.add(fill);

    // subtle sun glow sprite
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: softSprite('rgba(255,248,220,1)', 'rgba(255,220,140,0)'),
      blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0.75,
    }));
    glow.position.set(150, 150, 100);
    glow.scale.setScalar(90);
    this.scene.add(glow);
  }

  /* ------------------------------------------------------------ */
  #ui() {
    this.el = {
      release: document.getElementById('btn-release'),
      roar: document.getElementById('btn-roar'),
      breath: document.getElementById('btn-breath'),
      stomp: document.getElementById('btn-stomp'),
      reset: document.getElementById('btn-reset'),
      cam: document.getElementById('btn-cam'),
      sound: document.getElementById('btn-sound'),
      hud: document.getElementById('hud-stats'),
      banner: document.getElementById('banner'),
      loading: document.getElementById('loading'),
      lan: document.getElementById('lan-url'),
    };
    this.el.release.addEventListener('click', () => this.releaseGodzilla());
    this.el.roar.addEventListener('click', () => this.doRoar());
    this.el.breath.addEventListener('click', () => this.doBreath());
    this.el.stomp.addEventListener('click', () => this.doStomp());
    this.el.reset.addEventListener('click', () => this.reset());
    this.el.cam.addEventListener('click', () => {
      this.followCam = !this.followCam;
      this.el.cam.textContent = this.followCam ? '🎥 Camera: follow' : '🎥 Camera: free';
      this.controls.autoRotate = !this.followCam && this.state === 'dormant';
    });
    this.el.sound.addEventListener('click', () => {
      this.audio.init();
      this.audio.resume();
      this.audio.setMuted(!this.audio.muted);
      this.el.sound.textContent = this.audio.muted ? '🔇 Sound: off' : '🔊 Sound: on';
    });
    setTimeout(() => this.el.loading.classList.add('hidden'), 60);
  }

  #showLanUrl() {
    const host = location.hostname || 'localhost';
    const url = `${location.protocol}//${host}:${location.port || 8080}`;
    if (this.el.lan) this.el.lan.textContent = url;
  }

  #key(e) {
    if (e.repeat) return;
    const k = e.key.toLowerCase();
    if (k === ' ') { e.preventDefault(); this.state === 'dormant' ? this.releaseGodzilla() : this.doRoar(); }
    if (k === 'b') this.doBreath();
    if (k === 's') this.doStomp();
    if (k === 'r') this.reset();
    if (k === 'c') this.el.cam.click();
    if (k === 'm') this.el.sound.click();
  }

  #resize() {
    this.camera.aspect = innerWidth / innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(innerWidth, innerHeight);
  }

  updateHud() {
    const st = this.garden.stats();
    const pct = st.total ? Math.round((st.dead / st.total) * 100) : 0;
    this.el.hud.innerHTML = `
      <div><span>Structures standing</span><b>${st.alive} / ${st.total}</b></div>
      <div><span>Ruined</span><b>${st.dead} (${pct}%)</b></div>
      <div><span>Debris pieces</span><b>${this.debris.activeCount}</b></div>
      <div><span>FPS</span><b>${Math.round(this.fps)}</b></div>`;
    const bar = document.getElementById('ruin-bar');
    if (bar) bar.style.width = `${pct}%`;
  }

  /* ============================================================ *
   * Godzilla release
   * ============================================================ */
  releaseGodzilla() {
    if (this.state !== 'dormant') return;
    this.audio.init();
    this.audio.resume();
    this.state = 'entering';
    this.controls.autoRotate = false;
    this.el.release.disabled = true;
    this.el.release.textContent = '🦖 GODZILLA IS HERE';
    document.body.classList.add('alert');

    // march in from beyond the torii gate
    const spawn = new THREE.Vector3(2, 0, 47);
    spawn.y = this.garden.heightAt(spawn.x, spawn.z);
    this.godzilla.spawn(spawn, Math.PI);   // facing -Z, toward the garden
    this.director = { state: 'enter', t: 0, target: new THREE.Vector3(0, 0, 8), attack: null, cooldown: 0 };

    this.el.banner.classList.remove('hidden');
    this.fx.shake(0.25);
    this.audio.roar(0.6);
    // distant thunder-ish rumble as he approaches
    setTimeout(() => { if (this.state !== 'dormant') this.audio.boom(1.2); }, 900);
  }

  doRoar() {
    if (!this.godzilla.group.visible || this.godzilla.busy) return;
    this.godzilla.setAction('roar', 2.6);
    this.audio.roar(1);
    this.fx.shake(0.75);
    const p = this.godzilla.group.position;
    setTimeout(() => {
      this.fx.shockwave(new THREE.Vector3(p.x, 0, p.z), { radius: 34, life: 1.1, opacity: 0.7 });
      this.fx.scorch(new THREE.Vector3(p.x, 0, p.z), 4.4);
      for (let i = 0; i < 6; i++) {
        const a = Math.random() * Math.PI * 2, d = 4 + Math.random() * 10;
        this.fx.scorch(new THREE.Vector3(p.x + Math.cos(a) * d, 0, p.z + Math.sin(a) * d), 1.4 + Math.random() * 2);
      }
      this.destroy.areaDamage(new THREE.Vector3(p.x, 0, p.z), 16, 1.4, { powerScale: 0.8 });
      this.audio.boom(1.4);
      this.fx.shake(0.9);
    }, 700);
  }

  doStomp() {
    if (!this.godzilla.group.visible || this.godzilla.busy) return;
    this.godzilla.stompSide = Math.random() > 0.5 ? 1 : -1;
    this.godzilla.setAction('stomp', 1.15, () => this.#stompImpact());
  }

  #stompImpact() {
    const i = this.godzilla.stompSide > 0 ? 0 : 1;
    const p = this.godzilla.footWorld(i, new THREE.Vector3());
    const g = new THREE.Vector3(p.x, 0, p.z);
    this.fx.groundImpact(g, 1.15);
    this.audio.boom(1.1);
    this.destroy.areaDamage(g, 11, 2.4, { powerScale: 1.1 });
    this.fx.shake(0.8);
  }

  doBreath() {
    if (!this.godzilla.group.visible || this.godzilla.busy) return;
    const target = this.#pickTarget(14, 90);
    this.godzilla.headAim.copy(target ? target.center : new THREE.Vector3(
      this.godzilla.group.position.x + Math.sin(this.godzilla.group.rotation.y) * 40,
      1,
      this.godzilla.group.position.z + Math.cos(this.godzilla.group.rotation.y) * 40,
    ));
    this.godzilla.setAction('charge', 1.9, () => {
      this.godzilla.setAction('breath', 3.4);
      this.audio.beamStart();
      this.breathTime = 0;
    });
    this.audio.chargeStart();
    setTimeout(() => this.audio.chargeStop(), 1900);
  }

  #pickTarget(minD = 10, maxD = 1e9) {
    const gp = this.godzilla.group.position;
    const alive = this.garden.destructibles.filter((d) => !d.destroyed);
    if (!alive.length) return null;
    let best = null, bestScore = Infinity;
    for (const d of alive) {
      const dist = Math.hypot(d.base.x - gp.x, d.base.z - gp.z);
      if (dist < minD || dist > maxD) continue;
      const score = dist + Math.random() * 22 - (d.mass > 60 ? 26 : 0);
      if (score < bestScore) { bestScore = score; best = d; }
    }
    if (!best) {
      // fall back: nearest anything
      for (const d of alive) {
        const dist = Math.hypot(d.base.x - gp.x, d.base.z - gp.z);
        if (dist < bestScore) { bestScore = dist; best = d; }
      }
    }
    return best;
  }

  reset() {
    this.audio.beamStop();
    this.audio.chargeStop();
    this.godzilla.hide();
    this.destroy.beam.hide();
    this.destroy.reset();
    this.debris.clear();
    this.fx.clearDynamic();
    this.garden.dispose();
    this.garden.build();
    this.destroy.garden = this.garden;
    this.destroyedTotal = 0;
    this.state = 'dormant';
    this.director = { state: 'wait', t: 0, target: null, attack: null, cooldown: 0 };
    this.el.release.disabled = false;
    this.el.release.textContent = '🦖 RELEASE GODZILLA';
    document.body.classList.remove('alert');
    this.controls.target.set(0, 4, 0);
    this.controls.autoRotate = !this.followCam;
    this.updateHud();
  }

  /* ============================================================ *
   * Director: decides what the monster does next
   * ============================================================ */
  #director(dt) {
    const g = this.godzilla;
    const d = this.director;
    if (!g.group.visible) return;
    d.t += dt;
    d.cooldown = Math.max(0, d.cooldown - dt);

    if (this.state === 'entering') {
      const dist = g.moveTo(d.target, dt, 5.6);
      g.setAction('walk', 0);
      if (dist < 6) {
        this.state = 'rampage';
        this.doRoar();
        d.state = 'think';
        d.t = 0;
        d.cooldown = 2.9;
      }
      return;
    }

    if (this.state !== 'rampage') return;
    if (g.busy) return;

    if (d.state === 'think') {
      if (d.cooldown > 0) return;
      const target = this.#pickTarget(0, 1e9);
      if (!target) {
        // nothing left: roam the ruins
        if (Math.random() < 0.03) {
          const a = Math.random() * TAU, r = 6 + Math.random() * 26;
          const p = new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r);
          d.target = { base: p, center: p.clone(), radius: 1, kind: 'roam' };
          d.state = 'walk';
          d.t = 0;
        }
        return;
      }
      d.target = target;
      const dist = Math.hypot(target.base.x - g.group.position.x, target.base.z - g.group.position.z);
      d.state = 'think';
      d.cooldown = 1.2;
      if (dist > 24 && Math.random() < 0.5) {
        g.headAim.copy(target.center);
        g.setAction('charge', 1.7, () => {
          g.setAction('breath', 2.6 + Math.random() * 1.6);
          this.audio.beamStart();
          this.breathTime = 0;
        });
        this.audio.chargeStart();
        setTimeout(() => this.audio.chargeStop(), 1700);
      } else {
        d.state = 'walk';
      }
      return;
    }

    if (d.state === 'walk') {
      g.setAction('walk', 0);
      const t = d.target;
      const dist = g.moveTo(t.base, dt, 4.6);
      if (dist < 2.2 + (t.radius || 1)) {
        d.state = 'attack';
        d.t = 0;
      } else if (d.t > 26) {
        d.state = 'think'; d.t = 0; d.cooldown = 0;
      }
      return;
    }

    if (d.state === 'attack') {
      const t = d.target;
      const dist = Math.hypot(t.base.x - g.group.position.x, t.base.z - g.group.position.z);
      if (dist > 9 + t.radius) { d.state = 'walk'; d.t = 0; return; }
      const roll = Math.random();
      if (roll < 0.45) {
        g.stompSide = Math.random() > 0.5 ? 1 : -1;
        g.setAction('stomp', 1.15, () => this.#stompImpact());
      } else if (roll < 0.75) {
        // tail swipe knocks everything around
        g.swipeSide = Math.random() > 0.5 ? 1 : -1;
        g.setAction('swipe', 1.2, () => {
          const back = new THREE.Vector3(
            g.group.position.x - Math.sin(g.group.rotation.y) * 7 * g.swipeSide,
            0,
            g.group.position.z - Math.cos(g.group.rotation.y) * 7 * g.swipeSide,
          );
          this.fx.groundImpact(back, 0.7);
          this.destroy.areaDamage(back, 9, 1.8);
          this.audio.crumble(1);
          this.fx.shake(0.5);
        });
      } else {
        g.headAim.copy(t.center);
        g.setAction('charge', 1.5, () => {
          g.setAction('breath', 2.2);
          this.audio.beamStart();
          this.breathTime = 0;
        });
        this.audio.chargeStart();
        setTimeout(() => this.audio.chargeStop(), 1500);
      }
      d.state = 'think';
      d.t = 0;
      d.cooldown = 0.4;
      return;
    }
  }

  /* ============================================================ *
   * Frame
   * ============================================================ */
  #frame() {
    const raw = this.clock.getDelta();
    const dt = Math.min(0.05, raw);          // clamp so physics never explodes
    this.elapsed += dt;
    const t = this.elapsed;

    this.realAcc += raw; this.fpsFrames++;
    if (this.realAcc > 0.5) {
      this.fps = this.fpsFrames / this.realAcc;
      this.realAcc = 0; this.fpsFrames = 0;
      this.updateHud();
    }

    this.#director(dt);
    this.godzilla.update(dt, t);

    // keep the monster on the terrain
    if (this.godzilla.group.visible) {
      const p = this.godzilla.group.position;
      p.y += (this.garden.heightAt(p.x, p.z) - p.y) * Math.min(1, dt * 8);
    }

    // atomic breath rendering + damage
    if (this.godzilla.action === 'breath' && this.godzilla.group.visible) {
      this.breathTime = (this.breathTime || 0) + dt;
      const origin = this.godzilla.mouthWorld(new THREE.Vector3());
      const dir = this.godzilla.headForward(new THREE.Vector3()).normalize();
      const k = clamp(this.breathTime / 0.25, 0, 1);
      this.destroy.beamUpdate(origin, dir, dt, { maxLen: 170, intensity: 0.7 + k * 0.6 });
      if (Math.random() < dt * 6) this.audio.boom(0.25);
    } else if (this.destroy.beam.active) {
      this.destroy.beam.hide();
      this.audio.beamStop();
    }

    // animated props (koi, chimes, lanterns, water)
    for (const a of this.garden.animated) a.update(dt, t);

    // ambient cherry petals
    this.petalTimer -= dt;
    if (this.petalTimer <= 0) {
      this.petalTimer = 0.05;
      const srcs = this.garden.petalSources.filter((s) => !s.dest.destroyed);
      if (srcs.length) {
        const s = srcs[(Math.random() * srcs.length) | 0];
        const p = s.points[(Math.random() * s.points.length) | 0];
        this.fx.petal(p);
      }
    }

    this.destroy.update(dt);
    this.debris.update(dt, (pos, power) => {
      if (power > 0.45 && Math.random() < 0.25) {
        this.fx.soft.emit({
          x: pos.x, y: 0.1, z: pos.z,
          vx: (Math.random() - 0.5) * 2, vy: 0.6 + Math.random(), vz: (Math.random() - 0.5) * 2,
          life: 0.7, size: 0.6, sizeEnd: 2.2,
          color: new THREE.Color().setHSL(0.09, 0.15, 0.5), alpha: 0.3, gravity: 1, drag: 2,
        });
      }
    });
    this.fx.update(dt, t);

    // camera: follow the monster
    if (this.followCam && this.godzilla.group.visible && this.state !== 'dormant') {
      const gp = this.godzilla.group.position;
      const want = new THREE.Vector3(gp.x, 6, gp.z);
      this.controls.target.lerp(want, Math.min(1, dt * 1.6));
    }
    this.controls.update();
    // shake is applied only for the render, then restored so OrbitControls never drifts
    this.fx.applyShake(dt, t);
    this.renderer.render(this.scene, this.camera);
    this.fx.restoreShake();
  }
}

/* boot */
const app = new App();
window.__garden = app;
window.__THREE = THREE;
