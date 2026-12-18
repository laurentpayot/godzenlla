import * as THREE from 'three';
import { seededRandom, material, addMesh, box } from './utils.js';

function dorsalPlateGeometry() {
  const shape = new THREE.Shape();
  shape.moveTo(-0.5, 0);
  shape.lineTo(-0.38, 0.55);
  shape.lineTo(-0.12, 0.82);
  shape.lineTo(0.02, 1);
  shape.lineTo(0.25, 0.72);
  shape.lineTo(0.5, 0);
  shape.closePath();
  return new THREE.ExtrudeGeometry(shape, { depth: 0.14, bevelEnabled: true, bevelSize: 0.025, bevelThickness: 0.025, bevelSegments: 1 });
}

export class Godzilla {
  constructor(scene) {
    this.scene = scene;
    this.root = new THREE.Group();
    this.root.name = 'Godzilla — 10 meters';
    this.model = new THREE.Group();
    this.root.add(this.model);
    scene.add(this.root);
    this.random = seededRandom(666);
    this.build();
    this.normalizeHeight();
    this.root.visible = false;
    this.root.position.set(0, 0, -28);
  }

  build() {
    this.skin = material(0x30493a, { roughness: 0.82 });
    this.skinLight = material(0x405744, { roughness: 0.88 });
    this.skinDark = material(0x20332b, { roughness: 0.9 });
    this.belly = material(0x85866a, { roughness: 0.95 });
    this.plates = material(0x693f31, { roughness: 0.8 });
    this.claw = material(0xc0b48f, { roughness: 0.72 });
    this.mouth = material(0x351d1b, { roughness: 0.8 });
    this.eye = material(0xffb52e, { emissive: 0xff8a16, emissiveIntensity: 3, flatShading: false });

    this.torso = addMesh(this.model, new THREE.SphereGeometry(1, 16, 12), this.skin,
      [0, 5.55, 0], [1.35, 2.0, 0.88]);
    addMesh(this.model, new THREE.SphereGeometry(1, 14, 10), this.skinLight,
      [0, 6.55, 0.05], [1.48, 1.25, 0.92]);
    addMesh(this.model, new THREE.SphereGeometry(1, 12, 9), this.skinDark,
      [0, 4.25, -0.05], [1.15, 0.85, 0.82]);
    addMesh(this.model, new THREE.CylinderGeometry(0.72, 0.9, 1.25, 12), this.skin,
      [0, 7.25, 0.12], [1, 1, 1], [0.12, 0, 0]);

    // Overlapping ventral scutes make the silhouette distinctly reptilian.
    for (let i = 0; i < 7; i++) {
      const width = 0.92 - Math.abs(i - 3) * 0.055;
      addMesh(this.model, new THREE.SphereGeometry(1, 10, 6), this.belly,
        [0, 4.25 + i * 0.43, 0.77 + Math.sin(i * 0.5) * 0.08], [width, 0.25, 0.11]);
    }

    this.head = new THREE.Group();
    this.head.position.set(0, 8.05, 0.28);
    this.model.add(this.head);
    addMesh(this.head, new THREE.SphereGeometry(1, 14, 10), this.skin, [0, 0.12, 0], [1.02, 0.82, 0.88]);
    addMesh(this.head, new THREE.SphereGeometry(1, 12, 8), this.skinLight, [0, -0.12, 0.78], [0.88, 0.43, 0.72]);
    addMesh(this.head, new THREE.BoxGeometry(1.25, 0.18, 0.85), this.skinDark, [0, 0.25, 0.74], [1, 1, 1], [-0.08, 0, 0]);
    // Heavy brow ridges and glowing eyes.
    for (const side of [-1, 1]) {
      addMesh(this.head, new THREE.SphereGeometry(0.13, 8, 6), this.eye, [side * 0.55, 0.18, 0.72], [1, 0.62, 0.5]);
      box(this.head, this.skinDark, [0.58, 0.18, 0.28], [side * 0.52, 0.34, 0.72], [0, 0, side * -0.18]);
      addMesh(this.head, new THREE.SphereGeometry(0.055, 6, 4), this.mouth, [side * 0.28, -0.04, 1.39], [1.2, 0.55, 0.35]);
      // Cheek spikes.
      addMesh(this.head, new THREE.ConeGeometry(0.13, 0.65, 5), this.plates,
        [side * 0.93, -0.1, 0.05], [1, 1, 1], [0, 0, side * -Math.PI / 2]);
    }
    addMesh(this.head, new THREE.SphereGeometry(1, 10, 7), this.mouth, [0, -0.38, 0.82], [0.72, 0.16, 0.62]);

    this.jaw = new THREE.Group();
    this.jaw.position.set(0, -0.35, 0.18);
    this.head.add(this.jaw);
    addMesh(this.jaw, new THREE.SphereGeometry(1, 12, 8), this.skinDark, [0, -0.16, 0.65], [0.8, 0.25, 0.75]);
    addMesh(this.jaw, new THREE.SphereGeometry(1, 10, 6), this.mouth, [0, -0.02, 0.72], [0.67, 0.09, 0.59]);
    // Individual upper and lower teeth.
    for (let i = 0; i < 6; i++) {
      const x = -0.58 + i * 0.232;
      const z = 1.22 - Math.abs(x) * 0.18;
      addMesh(this.head, new THREE.ConeGeometry(0.065, 0.28 + (i % 2) * 0.08, 5), this.claw,
        [x, -0.39, z], [1, 1, 1], [0, 0, Math.PI]);
      addMesh(this.jaw, new THREE.ConeGeometry(0.055, 0.24, 5), this.claw,
        [x * 0.9, 0.08, z - 0.12]);
    }

    this.tail = new THREE.Group();
    this.tail.position.set(0, 4.35, -0.55);
    this.model.add(this.tail);
    for (let i = 0; i < 8; i++) {
      const s = 1 - i * 0.095;
      addMesh(this.tail, new THREE.SphereGeometry(1, 10, 7), i % 2 ? this.skin : this.skinDark,
        [Math.sin(i * 0.45) * 0.12, -i * 0.39, -i * 0.62], [s, s * 0.72, 0.72]);
      if (i > 1 && i < 6) {
        addMesh(this.tail, new THREE.ConeGeometry(0.14 * s, 0.5 * s, 4), this.plates,
          [0, -i * 0.39 + 0.45 * s, -i * 0.62], [1, 1, 1], [0.35, 0, 0]);
      }
    }
    addMesh(this.tail, new THREE.ConeGeometry(0.24, 1.1, 7), this.skinDark,
      [0, -3.25, -5.15], [1, 0.7, 1], [-Math.PI / 2, 0, 0]);

    this.legs = [];
    for (const side of [-1, 1]) {
      const leg = new THREE.Group();
      leg.position.set(side * 0.72, 3.85, 0);
      this.model.add(leg);
      addMesh(leg, new THREE.SphereGeometry(1, 12, 9), this.skin, [side * 0.12, -0.95, 0], [0.58, 1.22, 0.62]);
      addMesh(leg, new THREE.SphereGeometry(1, 10, 8), this.skinLight, [side * 0.18, -2.25, 0.18], [0.43, 0.95, 0.48]);
      addMesh(leg, new THREE.SphereGeometry(1, 10, 7), this.skinDark, [side * 0.18, -3.35, 0.55], [0.62, 0.28, 0.95]);
      for (let toe = -1; toe <= 1; toe++) {
        addMesh(leg, new THREE.ConeGeometry(0.09, 0.42, 5), this.claw,
          [side * 0.18 + toe * 0.25, -3.38, 1.35], [1, 1, 1], [Math.PI / 2, 0, 0]);
      }
      this.legs.push(leg);
    }

    this.arms = [];
    for (const side of [-1, 1]) {
      const arm = new THREE.Group();
      arm.position.set(side * 1.25, 6.45, 0.15);
      this.model.add(arm);
      addMesh(arm, new THREE.SphereGeometry(1, 10, 8), this.skin, [side * 0.18, -0.65, 0.08], [0.36, 0.9, 0.38], [0, 0, side * -0.25]);
      addMesh(arm, new THREE.SphereGeometry(1, 10, 8), this.skinLight, [side * 0.38, -1.42, 0.32], [0.28, 0.72, 0.3], [0.35, 0, side * -0.2]);
      addMesh(arm, new THREE.SphereGeometry(1, 8, 6), this.skinDark, [side * 0.45, -1.95, 0.55], [0.3, 0.22, 0.38]);
      for (let c = -1; c <= 1; c++) {
        addMesh(arm, new THREE.ConeGeometry(0.045, 0.35, 5), this.claw,
          [side * 0.45 + c * 0.13, -2.05, 0.82], [1, 1, 1], [Math.PI / 2, 0, 0]);
      }
      this.arms.push(arm);
    }

    // Large, jagged dorsal plates running from tail to crown.
    const plateGeo = dorsalPlateGeometry();
    const plateData = [
      [4.0, -0.72, 0.65, 0.72], [4.85, -0.88, 0.82, 1.0], [5.75, -0.96, 0.95, 1.18],
      [6.65, -0.88, 0.92, 1.18], [7.5, -0.68, 0.76, 1.0]
    ];
    plateData.forEach(([y, z, width, height]) => {
      addMesh(this.model, plateGeo, this.plates, [0, y, z], [width, height, width], [0, Math.PI / 2, 0]);
    });
    [[0.55, -0.42, 0.6, 0.65], [0.72, 0.05, 0.52, 0.52]].forEach(([y, z, width, height]) => {
      addMesh(this.head, plateGeo, this.plates, [0, y, z], [width, height, width], [0, Math.PI / 2, 0]);
    });

    // Instanced scales add close-up surface detail without hundreds of draw calls.
    const scaleGeo = new THREE.DodecahedronGeometry(0.095, 0);
    const scales = new THREE.InstancedMesh(scaleGeo, this.skinLight, 110);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < 110; i++) {
      const y = (this.random() - 0.5) * 3.2;
      const theta = this.random() * Math.PI * 2;
      const ring = Math.sqrt(Math.max(0.05, 1 - Math.pow(y / 1.9, 2)));
      dummy.position.set(Math.cos(theta) * 1.31 * ring, 5.55 + y, Math.sin(theta) * 0.87 * ring);
      dummy.rotation.set(this.random() * 3, this.random() * 3, this.random() * 3);
      dummy.scale.setScalar(0.65 + this.random() * 0.8);
      dummy.updateMatrix();
      scales.setMatrixAt(i, dummy.matrix);
    }
    scales.castShadow = true;
    this.model.add(scales);
  }

  normalizeHeight() {
    this.model.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(this.model);
    const height = bounds.max.y - bounds.min.y;
    const scale = 10 / height;
    this.model.scale.setScalar(scale);
    this.model.position.y = -bounds.min.y * scale;
    this.baseModelY = this.model.position.y;
    this.height = 10;
  }

  reset() {
    this.root.visible = false;
    this.root.position.set(0, 0, -28);
    this.root.rotation.set(0, 0, 0);
    this.model.position.y = this.baseModelY;
    this.model.rotation.set(0, 0, 0);
    this.jaw.rotation.x = 0;
    this.head.rotation.set(0, 0, 0);
    this.tail.rotation.set(0, 0, 0);
    this.legs.forEach((leg) => leg.rotation.set(0, 0, 0));
    this.arms.forEach((arm) => arm.rotation.set(0, 0, 0));
  }

  update(time, delta, walking = false, roar = 0, rampage = false) {
    if (!this.root.visible) return;
    const stride = walking ? Math.sin(time * 5.2) : Math.sin(time * 1.4) * 0.08;
    this.legs[0].rotation.x = stride * (walking ? 0.48 : 0.03);
    this.legs[1].rotation.x = -stride * (walking ? 0.48 : 0.03);
    this.arms[0].rotation.x = -stride * 0.22 + roar * -0.8;
    this.arms[1].rotation.x = stride * 0.22 + roar * -0.8;
    this.arms[0].rotation.z = -roar * 0.35;
    this.arms[1].rotation.z = roar * 0.35;
    this.model.position.y = this.baseModelY + (walking ? Math.abs(Math.sin(time * 5.2)) * 0.11 : Math.sin(time * 1.4) * 0.025);
    this.model.rotation.z = walking ? Math.sin(time * 2.6) * 0.018 : 0;
    this.tail.rotation.y = Math.sin(time * (rampage ? 3.2 : 1.5)) * (rampage ? 0.22 : 0.1);
    this.tail.rotation.x = rampage ? Math.sin(time * 2.1) * 0.06 : 0;
    this.jaw.rotation.x = roar * 0.68;
    this.head.rotation.x = -roar * 0.16;
    this.head.rotation.y = rampage ? Math.sin(time * 0.8) * 0.12 : Math.sin(time * 0.4) * 0.035;
    this.torso.scale.y = 2 + Math.sin(time * 1.5) * 0.018;
  }
}
