import * as THREE from 'three';
import { skinTexture, skinBump } from './textures.js';
import { taperedTube, wobble } from './geom.js';

const TAU = Math.PI * 2;
const DEG = Math.PI / 180;

/* ================================================================== *
 * Dorsal plate shape (map-like spines)
 * ================================================================== */
function plateGeometry(s = 1) {
  const sh = new THREE.Shape();
  sh.moveTo(-0.50 * s, 0);
  sh.lineTo(-0.40 * s, 0.42 * s);
  sh.lineTo(-0.24 * s, 0.30 * s);
  sh.lineTo(-0.10 * s, 0.86 * s);
  sh.lineTo(0.02 * s, 0.40 * s);
  sh.lineTo(0.16 * s, 0.62 * s);
  sh.lineTo(0.30 * s, 0.34 * s);
  sh.lineTo(0.48 * s, 0.50 * s);
  sh.lineTo(0.52 * s, 0);
  sh.closePath();
  const g = new THREE.ExtrudeGeometry(sh, {
    depth: 0.09 * s, bevelEnabled: true, bevelThickness: 0.02 * s,
    bevelSize: 0.02 * s, bevelSegments: 1, curveSegments: 2,
  });
  g.rotateY(Math.PI / 2);
  g.translate(0, 0, 0);
  g.computeVertexNormals();
  return g;
}

function toothGeo(r, h) {
  const g = new THREE.ConeGeometry(r, h, 6);
  g.translate(0, h / 2, 0);
  return g;
}

function clawGeo(r, h) {
  const g = new THREE.ConeGeometry(r, h, 7);
  g.translate(0, h / 2, 0);
  g.rotateX(-0.35);
  return g;
}

/* ================================================================== *
 * Godzilla
 * ================================================================== */
export class Godzilla {
  constructor(scene, fx) {
    this.scene = scene;
    this.fx = fx;
    this.group = new THREE.Group();
    this.group.name = 'godzilla';
    this.group.visible = false;
    scene.add(this.group);

    this.plates = [];
    this.tailSegs = [];
    this.action = 'idle';
    this.actionT = 0;
    this.actionDur = 0;
    this.onActionEnd = null;
    this._poseEuler = new THREE.Euler();
    this._poseQuat = new THREE.Quaternion();
    this.walkPhase = 0;
    this.charge = 0;         // 0..1 atomic charge
    this.beamOn = false;
    this.headAim = new THREE.Vector3(0, 6, 20);
    this.targetVel = new THREE.Vector3();
    this.speed = 0;
    this.footPlant = 0;
    this.roarAmount = 0;
    this.stepFlag = [false, false];

    this.#build();
  }

  /* ------------------------------------------------------------ */
  #mat() {
    if (this._mats) return this._mats;
    const skinTex = skinTexture();
    const bump = skinBump();
    this._mats = {
      skin: new THREE.MeshStandardMaterial({
        map: skinTex, bumpMap: bump, bumpScale: 0.9,
        color: 0xa9b69b, roughness: 0.92, metalness: 0.04,
      }),
      skinDark: new THREE.MeshStandardMaterial({
        map: skinTex, bumpMap: bump, bumpScale: 1.1,
        color: 0x7e8b71, roughness: 0.95,
      }),
      belly: new THREE.MeshStandardMaterial({
        map: skinTex, bumpMap: bump, bumpScale: 0.5,
        color: 0xccd0ba, roughness: 0.88,
      }),
      teeth: new THREE.MeshStandardMaterial({ color: 0xe8e2cf, roughness: 0.5 }),
      claw: new THREE.MeshStandardMaterial({ color: 0x2b2b26, roughness: 0.45, metalness: 0.1 }),
      eye: new THREE.MeshStandardMaterial({
        color: 0x120c04, emissive: 0xffb340, emissiveIntensity: 2.4, roughness: 0.3,
      }),
      mouth: new THREE.MeshStandardMaterial({ color: 0x5c2230, roughness: 0.7 }),
      plate: new THREE.MeshStandardMaterial({
        color: 0x9aa189, roughness: 0.6, metalness: 0.05,
        emissive: 0x2f7fd8, emissiveIntensity: 0,
      }),
      gum: new THREE.MeshStandardMaterial({ color: 0x7d3a44, roughness: 0.6 }),
    };
    return this._mats;
  }

  #build() {
    const M = this.#mat();
    const G = this.group;

    /* ---- rig roots ---- */
    this.hips = new THREE.Group();
    this.hips.position.set(0, 4.5, 0.05);
    G.add(this.hips);

    this.spine = new THREE.Group();
    this.hips.add(this.spine);

    this.chest = new THREE.Group();
    this.chest.position.set(0, 1.75, 0.05);
    this.spine.add(this.chest);

    /* ---- torso ---- */
    const torsoCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, -0.45, -0.1),
      new THREE.Vector3(0, 0.55, 0.14),
      new THREE.Vector3(0, 1.55, 0.12),
      new THREE.Vector3(0, 2.55, -0.18),
    ]);
    const torso = new THREE.Mesh(
      taperedTube(torsoCurve, (t) => 1.38 + Math.sin(t * Math.PI) * 0.5 - t * 0.36, 18, 14, true),
      M.skin,
    );
    torso.scale.set(1.06, 1, 0.86);
    torso.castShadow = true; torso.receiveShadow = true;
    this.spine.add(torso);

    // belly / chest plate (pale)
    const belly = new THREE.Mesh(new THREE.SphereGeometry(1.16, 18, 14), M.belly);
    belly.position.set(0, 1.15, 0.66);
    belly.scale.set(1.0, 1.4, 0.66);
    belly.castShadow = true;
    this.spine.add(belly);
    for (let i = 0; i < 5; i++) {
      const seg = new THREE.Mesh(new THREE.TorusGeometry(0.7 - i * 0.05, 0.08, 6, 14, Math.PI), M.belly);
      seg.rotation.set(Math.PI / 2, 0, 0);
      seg.position.set(0, 0.5 + i * 0.44, 1.02 - i * 0.05);
      seg.scale.set(1, 1, 0.7);
      this.spine.add(seg);
    }

    // shoulder humps
    for (const s of [-1, 1]) {
      const hump = new THREE.Mesh(wobble(new THREE.SphereGeometry(0.86, 14, 12), 0.12, 2, Math.random), M.skin);
      hump.position.set(s * 1.2, 2.32, 0.05);
      hump.scale.set(0.92, 0.88, 1.0);
      hump.castShadow = true;
      this.chest.add(hump);
    }

    /* ---- neck + head ---- */
    this.neck = new THREE.Group();
    this.neck.position.set(0, 2.6, -0.1);
    this.chest.add(this.neck);

    const neckMesh = new THREE.Mesh(
      taperedTube(new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, -0.4, 0.1), new THREE.Vector3(0, 0.2, 0.24), new THREE.Vector3(0, 0.78, 0.36),
      ]), (t) => 1.12 - t * 0.26, 8, 12, true), M.skin);
    neckMesh.castShadow = true;
    this.neck.add(neckMesh);

    this.head = new THREE.Group();
    this.head.position.set(0, 0.76, 0.32);
    this.head.scale.setScalar(1.16);
    this.neck.add(this.head);

    // cranium
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.84, 18, 14), M.skin);
    skull.position.set(0, 0.28, 0.35);
    skull.scale.set(0.98, 0.94, 1.2);
    skull.castShadow = true; skull.receiveShadow = true;
    this.head.add(skull);

    // brow ridges
    for (const s of [-1, 1]) {
      const brow = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.2, 0.6), M.skinDark);
      brow.position.set(s * 0.44, 0.55, 0.78);
      brow.rotation.z = s * 0.22;
      brow.rotation.x = -0.15;
      brow.castShadow = true;
      this.head.add(brow);
      // cheek plate
      const cheek = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.42, 0.7), M.skinDark);
      cheek.position.set(s * 0.62, 0.1, 0.45);
      cheek.rotation.z = s * 0.16;
      this.head.add(cheek);
      // eye
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 10), M.eye);
      eye.position.set(s * 0.44, 0.4, 0.86);
      this.head.add(eye);
      const eyeLight = new THREE.PointLight(0xff9a2e, 0.8, 5, 2);
      eyeLight.position.copy(eye.position);
      this.head.add(eyeLight);
      // head spurs
      const spur = new THREE.Mesh(plateGeometry(0.5), M.plate);
      spur.position.set(s * 0.5, 0.5, -0.15);
      spur.rotation.set(0.3, 0, s * 0.5);
      this.head.add(spur);
      this.plates.push({ mesh: spur, order: -1 });
    }

    // snout (upper jaw)
    const snoutCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.24, 0.55),
      new THREE.Vector3(0, 0.2, 1.25),
      new THREE.Vector3(0, 0.1, 1.95),
    ]);
    const snout = new THREE.Mesh(
      taperedTube(snoutCurve, (t) => 0.52 - t * 0.2, 10, 12, true), M.skin);
    snout.scale.set(1.12, 0.86, 1);
    snout.castShadow = true; snout.receiveShadow = true;
    this.head.add(snout);

    // nose + nostrils
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 10), M.skinDark);
    nose.position.set(0, 0.1, 1.98);
    nose.scale.set(1.2, 0.8, 0.9);
    this.head.add(nose);

    // upper teeth
    const upperTeeth = new THREE.Group();
    for (let i = 0; i < 9; i++) {
      const t = i / 8;
      const z = 0.75 + t * 1.15;
      const w = 0.4 * (1 - t * 0.35);
      for (const s of [-1, 1]) {
        const h = 0.15 + Math.sin((1 - t) * 1.6) * 0.09 + (i % 3 === 0 ? 0.07 : 0);
        const tooth = new THREE.Mesh(toothGeo(0.055, h), M.teeth);
        tooth.position.set(s * w, 0.02, z);
        tooth.rotation.x = Math.PI;
        tooth.rotation.z = s * 0.1;
        upperTeeth.add(tooth);
      }
    }
    this.head.add(upperTeeth);

    // mouth interior
    const palate = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.1, 1.3), M.mouth);
    palate.position.set(0, 0.08, 1.2);
    this.head.add(palate);

    // lower jaw (hinged)
    this.jaw = new THREE.Group();
    this.jaw.position.set(0, 0.02, 0.42);
    this.head.add(this.jaw);
    const jawMesh = new THREE.Mesh(
      taperedTube(new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, -0.05, -0.15),
        new THREE.Vector3(0, -0.08, 0.6),
        new THREE.Vector3(0, -0.12, 1.4),
      ]), (t) => 0.44 - t * 0.18, 8, 12, true), M.skin);
    jawMesh.scale.set(1.1, 0.72, 1);
    jawMesh.castShadow = true;
    this.jaw.add(jawMesh);
    const tongue = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.08, 1.1), M.gum);
    tongue.position.set(0, -0.02, 0.6);
    this.jaw.add(tongue);
    for (let i = 0; i < 9; i++) {
      const t = i / 8;
      const z = 0.05 + t * 1.15;
      const w = 0.34 * (1 - t * 0.3);
      for (const s of [-1, 1]) {
        const h = 0.13 + Math.sin(t * 1.9) * 0.07;
        const tooth = new THREE.Mesh(toothGeo(0.05, h), M.teeth);
        tooth.position.set(s * w, 0.03, z);
        tooth.rotation.z = -s * 0.1;
        this.jaw.add(tooth);
      }
    }
    // chin spur
    const chin = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.3, 6), M.claw);
    chin.position.set(0, -0.16, 1.3);
    chin.rotation.x = 0.6;
    this.jaw.add(chin);

    /* ---- arms ---- */
    this.arms = [];
    for (const s of [-1, 1]) {
      const shoulder = new THREE.Group();
      shoulder.position.set(s * 1.32, 2.26, 0.18);
      this.chest.add(shoulder);
      const upper = new THREE.Mesh(
        taperedTube(new THREE.CatmullRomCurve3([
          new THREE.Vector3(0, 0, 0), new THREE.Vector3(s * 0.14, -0.6, 0.05), new THREE.Vector3(s * 0.18, -1.15, 0.12),
        ]), (t) => 0.5 - t * 0.11, 8, 10, true), M.skin);
      upper.castShadow = true;
      shoulder.add(upper);

      const elbow = new THREE.Group();
      elbow.position.set(s * 0.18, -1.15, 0.12);
      shoulder.add(elbow);
      const fore = new THREE.Mesh(
        taperedTube(new THREE.CatmullRomCurve3([
          new THREE.Vector3(0, 0, 0), new THREE.Vector3(s * 0.07, -0.55, 0.14), new THREE.Vector3(s * 0.09, -1.0, 0.3),
        ]), (t) => 0.38 - t * 0.11, 8, 10, true), M.skin);
      fore.castShadow = true;
      elbow.add(fore);

      const hand = new THREE.Group();
      hand.position.set(s * 0.09, -1.0, 0.3);
      elbow.add(hand);
      const palm = new THREE.Mesh(new THREE.SphereGeometry(0.3, 10, 8), M.skinDark);
      palm.scale.set(0.85, 1, 1.1);
      hand.add(palm);
      for (let f = 0; f < 3; f++) {
        const claw = new THREE.Mesh(clawGeo(0.09, 0.5), M.claw);
        claw.position.set((f - 1) * 0.17, -0.2, 0.18);
        claw.rotation.x = 2.5 + (f - 1) * 0.12;
        claw.rotation.z = (f - 1) * 0.2;
        claw.castShadow = true;
        hand.add(claw);
      }
      this.arms.push({ shoulder, elbow, hand, side: s });
    }

    /* ---- legs ---- */
    this.legs = [];
    for (const s of [-1, 1]) {
      const hip = new THREE.Group();
      hip.position.set(s * 1.12, -0.15, 0);
      this.hips.add(hip);

      const thigh = new THREE.Mesh(
        taperedTube(new THREE.CatmullRomCurve3([
          new THREE.Vector3(0, 0, 0), new THREE.Vector3(s * 0.1, -0.9, 0.16), new THREE.Vector3(s * 0.12, -1.95, 0.1),
        ]), (t) => 0.94 - t * 0.28, 10, 12, true), M.skin);
      thigh.castShadow = true; thigh.receiveShadow = true;
      hip.add(thigh);

      const knee = new THREE.Group();
      knee.position.set(s * 0.12, -1.95, 0.1);
      hip.add(knee);
      const shin = new THREE.Mesh(
        taperedTube(new THREE.CatmullRomCurve3([
          new THREE.Vector3(0, 0, 0), new THREE.Vector3(s * 0.04, -0.85, -0.1), new THREE.Vector3(0, -1.7, 0.02),
        ]), (t) => 0.62 - t * 0.18, 10, 12, true), M.skin);
      shin.castShadow = true; shin.receiveShadow = true;
      knee.add(shin);

      const ankle = new THREE.Group();
      ankle.position.set(0, -1.7, 0.02);
      knee.add(ankle);
      const foot = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.55, 1.85), M.skin);
      foot.position.set(0, -0.26, 0.42);
      foot.castShadow = true; foot.receiveShadow = true;
      ankle.add(foot);
      const heel = new THREE.Mesh(new THREE.SphereGeometry(0.46, 10, 8), M.skin);
      heel.position.set(0, -0.24, -0.42);
      heel.scale.set(1, 0.8, 1);
      ankle.add(heel);
      // toes + claws
      for (let t = 0; t < 3; t++) {
        const toe = new THREE.Mesh(new THREE.CapsuleGeometry(0.18, 0.48, 4, 8), M.skin);
        toe.rotation.x = Math.PI / 2;
        toe.position.set((t - 1) * 0.34, -0.36, 1.32);
        toe.castShadow = true;
        ankle.add(toe);
        const cl = new THREE.Mesh(clawGeo(0.13, 0.5), M.claw);
        cl.position.set((t - 1) * 0.34, -0.38, 1.58);
        cl.rotation.x = 1.9;
        cl.castShadow = true;
        ankle.add(cl);
      }
      // back spur on the ankle
      const spur = new THREE.Mesh(plateGeometry(0.42), M.plate);
      spur.position.set(0, -0.1, -0.55);
      spur.rotation.x = -0.5;
      ankle.add(spur);
      this.plates.push({ mesh: spur, order: 40 });

      this.legs.push({ hip, knee, ankle, side: s });
    }

    /* ---- tail ---- */
    this.tailRoot = new THREE.Group();
    this.tailRoot.position.set(0, -0.25, -0.95);
    this.hips.add(this.tailRoot);

    const SEG = 18;
    let parent = this.tailRoot;
    for (let i = 0; i < SEG; i++) {
      const t = i / SEG;
      const segLen = 0.88 - t * 0.3;
      const r0 = Math.pow(1 - t, 0.85) * 1.02 + 0.06;
      const r1 = Math.pow(1 - (i + 1) / SEG, 0.85) * 1.02 + 0.05;
      const g = new THREE.Group();
      g.position.set(0, i === 0 ? 0 : -0.02, i === 0 ? 0 : -segLen);
      parent.add(g);

      const mesh = new THREE.Mesh(
        taperedTube(new THREE.CatmullRomCurve3([
          new THREE.Vector3(0, 0, 0.05), new THREE.Vector3(0, -0.01, -segLen * 0.5), new THREE.Vector3(0, -0.02, -segLen),
        ]), (u) => THREE.MathUtils.lerp(r0, r1, u), 6, 10, false), M.skin);
      mesh.castShadow = true; mesh.receiveShadow = true;
      g.add(mesh);

      // dorsal plate on the upper tail
      if (i < SEG - 1) {
        const ps = (1.0 - t * 0.8) * 1.0;
        const plate = new THREE.Mesh(plateGeometry(ps), M.plate.clone());
        plate.position.set(0, r0 * 0.86, -segLen * 0.5);
        plate.rotation.z = 0;
        g.add(plate);
        this.plates.push({ mesh: plate, order: i, mat: plate.material });
      }
      // small ventral scutes
      if (i < SEG - 2) {
        const sc = new THREE.Mesh(new THREE.BoxGeometry(r0 * 1.1, 0.08, segLen * 0.6), M.belly);
        sc.position.set(0, -r0 * 0.85, -segLen * 0.5);
        g.add(sc);
      }

      this.tailSegs.push(g);
      parent = g;
    }
    // tail tip plate
    const tip = new THREE.Mesh(plateGeometry(0.4), this.plates[this.plates.length - 1].mat || M.plate);
    tip.position.set(0, 0.1, -0.5);
    this.tailSegs[this.tailSegs.length - 1].add(tip);

    /* ---- glow sprite in the chest (atomic charge) ---- */
    this.coreLight = new THREE.PointLight(0x4aa8ff, 0, 40, 2);
    this.coreLight.position.set(0, 5.5, 1.2);
    this.group.add(this.coreLight);

    this.mouthAnchor = new THREE.Object3D();
    this.mouthAnchor.position.set(0, 0.02, 1.75);
    this.head.add(this.mouthAnchor);
  }

  /* ------------------------------------------------------------ */
  get height() { return 10; }

  spawn(pos, heading = 0) {
    this.group.visible = true;
    this.group.position.copy(pos);
    this.group.rotation.y = heading;
    this.action = 'idle';
    this.charge = 0;
    this.beamOn = false;
    this.walkPhase = 0;
    this.speed = 0;
  }

  hide() {
    this.group.visible = false;
    this.beamOn = false;
  }

  /* ---- action helpers ---- */
  setAction(name, dur = 1, cb = null) {
    this.action = name;
    this.actionT = 0;
    this.actionDur = dur;
    this.onActionEnd = cb;
  }

  get busy() { return this.action !== 'idle' && this.action !== 'walk'; }

  mouthWorld(out = new THREE.Vector3()) {
    return this.mouthAnchor.getWorldPosition(out);
  }

  headForward(out = new THREE.Vector3()) {
    return out.set(0, 0, 1).applyQuaternion(this.head.getWorldQuaternion(new THREE.Quaternion()));
  }

  footWorld(i, out = new THREE.Vector3()) {
    return this.legs[i].ankle.getWorldPosition(out);
  }

  /* ============================================================ *
   * POSE / ANIMATION
   * ============================================================ */
  update(dt, t) {
    if (!this.group.visible) return;
    this.actionT += dt;

    const lerp = (a, b, k) => a + (b - a) * Math.min(1, k);
    const breathe = Math.sin(t * 1.6) * 0.5 + 0.5;

    /* defaults every frame */
    let bodyBob = 0, lean = 0.02, twist = 0;
    let hipL = 0, hipR = 0, kneeL = 0.22, kneeR = 0.22, ankL = 0, ankR = 0;
    let armL = 0, armR = 0, elbowL = 0.35, elbowR = 0.35;
    let headPitch = 0, headYaw = 0, jawOpen = 0.04;
    let tailAmp = 0.05, tailSpeed = 1.6;
    let spineLean = 0;

    const phase = this.walkPhase;
    const walking = this.action === 'walk';

    if (walking) {
      const sw = Math.sin(phase), cw = Math.cos(phase);
      hipL = sw * 0.62;
      hipR = -sw * 0.62;
      kneeL = 0.28 + Math.max(0, -sw) * 0.85;
      kneeR = 0.28 + Math.max(0, sw) * 0.85;
      ankL = -0.2 + Math.max(0, sw) * 0.35;
      ankR = -0.2 + Math.max(0, -sw) * 0.35;
      bodyBob = Math.abs(Math.sin(phase)) * 0.16;
      lean = 0.1;
      twist = sw * 0.06;
      armL = -sw * 0.35;
      armR = sw * 0.35;
      tailAmp = 0.13;
      tailSpeed = 3.0;
      headPitch = -0.05;
    } else {
      // idle breathing
      bodyBob = breathe * 0.06;
      armL = breathe * 0.05;
      armR = breathe * 0.05;
    }

    switch (this.action) {
      case 'roar': {
        const k = this.actionDur > 0 ? this.actionT / this.actionDur : 1;
        const open = Math.sin(Math.min(1, k * 1.35) * Math.PI);
        jawOpen = 0.15 + open * 0.85;
        headPitch = -0.55 * open + 0.1;
        lean = -0.16 * open;
        armL = -0.9 * open; armR = -0.9 * open;
        elbowL = 0.9 * open; elbowR = 0.9 * open;
        bodyBob = open * 0.18;
        tailAmp = 0.2 * open;
        this.roarAmount = open;
        break;
      }
      case 'stomp': {
        const k = this.actionT / this.actionDur;
        const s = this.stompSide ?? 1;
        const idx = s > 0 ? 0 : 1;
        if (k < 0.42) {
          const e = k / 0.42;
          const e2 = e * e * (3 - 2 * e);
          hipL = idx === 0 ? -1.5 * e2 : 0.12 * e2;
          hipR = idx === 1 ? -1.5 * e2 : 0.12 * e2;
          if (idx === 0) { kneeL = 1.5 * e2; ankL = -0.7 * e2; }
          else { kneeR = 1.5 * e2; ankR = -0.7 * e2; }
          lean = -0.1 * e2;
          bodyBob = 0.25 * e2;
          jawOpen = 0.4 * e2;
        } else {
          const e = Math.min(1, (k - 0.42) / 0.2);
          const e2 = e * e;
          hipL = idx === 0 ? THREE.MathUtils.lerp(-1.5, 0.25, e2) : 0.12;
          hipR = idx === 1 ? THREE.MathUtils.lerp(-1.5, 0.25, e2) : 0.12;
          if (idx === 0) { kneeL = THREE.MathUtils.lerp(1.5, 0.1, e2); ankL = THREE.MathUtils.lerp(-0.7, 0.3, e2); }
          else { kneeR = THREE.MathUtils.lerp(1.5, 0.1, e2); ankR = THREE.MathUtils.lerp(-0.7, 0.3, e2); }
          lean = THREE.MathUtils.lerp(-0.1, 0.22, e2);
          bodyBob = THREE.MathUtils.lerp(0.25, -0.3, e2);
          jawOpen = 0.5;
          tailAmp = 0.25;
        }
        break;
      }
      case 'swipe': {
        const k = this.actionT / this.actionDur;
        const dir = this.swipeSide ?? 1;
        const swing = Math.sin(Math.min(1, k * 1.15) * Math.PI) * dir;
        twist = swing * 0.55;
        lean = 0.12;
        tailAmp = 0.1;
        hipL = -0.2 * swing; hipR = -0.2 * swing;
        jawOpen = 0.3 + Math.abs(swing) * 0.4;
        headYaw = -swing * 0.5;
        break;
      }
      case 'charge': {
        const k = Math.min(1, this.actionT / Math.max(0.01, this.actionDur));
        this.charge = k;
        jawOpen = 0.25 + k * 0.4;
        lean = -0.12 - k * 0.06;
        bodyBob = -0.1 * k;
        armL = -0.5 * k; armR = -0.5 * k;
        headPitch = -0.18 * k;
        tailAmp = 0.16;
        break;
      }
      case 'breath': {
        this.charge = 1;
        jawOpen = 0.85;
        lean = -0.06;
        armL = -0.55; armR = -0.55;
        elbowL = 0.7; elbowR = 0.7;
        tailAmp = 0.22;
        bodyBob = Math.sin(t * 22) * 0.03;
        break;
      }
      default:
        this.charge = Math.max(0, this.charge - dt * 0.8);
        this.roarAmount = Math.max(0, this.roarAmount - dt * 2);
    }

    if (this.actionDur > 0 && this.actionT >= this.actionDur) {
      const cb = this.onActionEnd;
      this.setAction('idle', 0);
      if (cb) cb();
    }

    /* apply pose */
    this.group.updateMatrixWorld();
    const groundY = this.group.position.y;

    this.hips.position.y = 4.5 + bodyBob;
    this.hips.rotation.y = twist * 0.35;
    this.spine.rotation.x = lean + spineLean;
    this.spine.rotation.y = twist;
    this.chest.rotation.x = -lean * 0.5 + breathe * 0.02;
    this.chest.scale.setScalar(1 + breathe * 0.012);

    this.legs[0].hip.rotation.x = hipL;
    this.legs[1].hip.rotation.x = hipR;
    this.legs[0].knee.rotation.x = kneeL;
    this.legs[1].knee.rotation.x = kneeR;
    this.legs[0].ankle.rotation.x = ankL;
    this.legs[1].ankle.rotation.x = ankR;

    this.arms[0].shoulder.rotation.x = armL;
    this.arms[1].shoulder.rotation.x = armR;
    this.arms[0].shoulder.rotation.z = 0.16 + (this.action === 'roar' ? this.roarAmount * 0.5 : 0);
    this.arms[1].shoulder.rotation.z = -0.16 - (this.action === 'roar' ? this.roarAmount * 0.5 : 0);
    this.arms[0].elbow.rotation.x = elbowL;
    this.arms[1].elbow.rotation.x = elbowR;

    // head aim (blend between the pose and a look-at target)
    const aiming = (this.action === 'breath' || this.action === 'charge');
    this.neck.rotation.x = headPitch * 0.5 * (aiming ? 0.3 : 1);
    this._poseEuler.set(headPitch * 0.6, headYaw, 0);
    this._poseQuat.setFromEuler(this._poseEuler);
    // slerp instead of assigning: assigning resets the quaternion every frame and
    // would cancel the aim we applied on the previous frame
    this.head.quaternion.slerp(this._poseQuat, aiming ? 0.0 : 0.22);
    this.jaw.rotation.x = jawOpen * 0.62;

    if (aiming) {
      // aim the head at the target
      const mouth = this.mouthWorld(new THREE.Vector3());
      const dir = this.headAim.clone().sub(mouth).normalize();
      const worldQuat = new THREE.Quaternion().setFromRotationMatrix(
        new THREE.Matrix4().lookAt(new THREE.Vector3(0, 0, 0), dir.clone().negate(), new THREE.Vector3(0, 1, 0)),
      );
      // convert the desired world orientation into the head's parent (neck) space
      const parentQuat = this.neck.getWorldQuaternion(new THREE.Quaternion()).invert();
      const local = parentQuat.multiply(worldQuat);
      this.head.quaternion.slerp(local, 0.45);
      this.neck.rotation.x *= 0.3;
    }

    // tail wave
    for (let i = 0; i < this.tailSegs.length; i++) {
      const seg = this.tailSegs[i];
      const k = i / this.tailSegs.length;
      const w = Math.sin(t * tailSpeed - i * 0.42) * tailAmp * (0.4 + k);
      seg.rotation.y = w + twist * 0.25;
      seg.rotation.x = Math.sin(t * tailSpeed * 0.7 - i * 0.35) * tailAmp * 0.22 - 0.032;
    }

    /* dorsal plate glow (traveling wave while charging) */
    const glow = this.charge;
    for (const p of this.plates) {
      const mat = p.mat || p.mesh.material;
      if (!mat || !mat.emissive) continue;
      const wave = 0.5 + 0.5 * Math.sin(t * 9 - p.order * 0.7);
      mat.emissiveIntensity = glow * (0.6 + wave * 2.6) + this.roarAmount * 0.35;
      mat.emissive.setRGB(
        0.18 + glow * 0.1,
        0.45 + glow * 0.25,
        0.95,
      );
    }
    this.coreLight.intensity = glow * 26 + this.roarAmount * 4;

    /* footstep detection */
    if (walking) {
      for (let i = 0; i < 2; i++) {
        const lifted = (i === 0 ? hipL : hipR) < -0.25;
        if (!lifted && this.stepFlag[i]) {
          this.stepFlag[i] = false;
          if (this.onStep) this.onStep(i);
        } else if (lifted) this.stepFlag[i] = true;
      }
    }
  }

  /* ---- movement ---- */
  moveTo(target, dt, speed = 3.4) {
    const p = this.group.position;
    const dx = target.x - p.x, dz = target.z - p.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.4) { this.speed = 0; return 0; }
    const desired = Math.atan2(dx, dz);
    let diff = desired - this.group.rotation.y;
    while (diff > Math.PI) diff -= TAU;
    while (diff < -Math.PI) diff += TAU;
    const turn = THREE.MathUtils.clamp(diff, -1.1 * dt, 1.1 * dt);
    this.group.rotation.y += turn;
    const align = Math.max(0, Math.cos(diff));
    const step = Math.min(dist, speed * align * dt);
    p.x += Math.sin(this.group.rotation.y) * step;
    p.z += Math.cos(this.group.rotation.y) * step;
    this.walkPhase += step * 1.35;
    this.speed = step / Math.max(dt, 1e-4);
    return dist;
  }
}
