import * as THREE from 'three';
import { seededRandom, material, addMesh, box, cylinder, beamBetween, makeGroundTexture, makeWaterNormal } from './utils.js';

const foliageGeometry = new THREE.IcosahedronGeometry(1, 1);
const rockGeometry = new THREE.DodecahedronGeometry(1, 0);

export class Garden {
  constructor(scene) {
    this.scene = scene;
    this.root = new THREE.Group();
    this.root.name = 'Japanese garden';
    scene.add(this.root);
    this.random = seededRandom(2407);
    this.destructibles = [];
    this.koi = [];
    this.mats = {
      wood: material(0x4b3528), darkWood: material(0x302a23), redWood: material(0x9e4936),
      stone: material(0x777a70), darkStone: material(0x555c55), paleStone: material(0xa6a493),
      roof: material(0x343d3b, { roughness: 0.72 }), moss: material(0x536348),
      bamboo: material(0x66794d), leaf: material(0x425b3c), trunk: material(0x554536),
      gravel: material(0xc1bba6), paper: material(0xe0d6b9), gold: material(0x9a8150, { metalness: 0.35, roughness: 0.5 })
    };
    this.buildTerrain();
    this.buildPond();
    this.buildKoi();
    this.buildBridge();
    this.buildPavilion();
    this.buildTorii();
    this.buildLanterns();
    this.buildTrees();
    this.buildBamboo();
    this.buildShrubs();
    this.buildRocks();
    this.buildPathAndGravel();
    this.buildDistantLandscape();
    this.buildFallenLeaves();
  }

  register(name, group, type, keep = false) {
    const item = { id: this.destructibles.length, name, group, type, keep, destroyed: false };
    group.name = name;
    group.userData.destructible = item;
    this.root.add(group);
    this.destructibles.push(item);
    return item;
  }

  buildTerrain() {
    const groundMat = new THREE.MeshStandardMaterial({ map: makeGroundTexture(), color: 0xc7c8ae, roughness: 1 });
    const ground = addMesh(this.root, new THREE.BoxGeometry(46, 0.5, 46), groundMat, [0, -0.27, 0]);
    ground.castShadow = false;
    const outer = addMesh(this.root, new THREE.CircleGeometry(110, 64), material(0x77816b), [0, -0.54, 0], [1, 1, 1], [-Math.PI / 2, 0, 0]);
    outer.castShadow = false;

    // Soft moss islands break up the gravel and soil.
    for (let i = 0; i < 36; i++) {
      const angle = this.random() * Math.PI * 2;
      const radius = 8 + this.random() * 12;
      const x = Math.cos(angle) * radius, z = Math.sin(angle) * radius;
      if (Math.abs(x) < 5 && Math.abs(z) < 5) continue;
      const patch = addMesh(this.root, new THREE.CircleGeometry(0.5 + this.random() * 1.4, 12), this.mats.moss,
        [x, 0.005 + i * 0.00001, z], [1, 0.55 + this.random(), 1], [-Math.PI / 2, 0, this.random() * Math.PI]);
      patch.castShadow = false;
    }
  }

  pondShape() {
    const shape = new THREE.Shape();
    shape.moveTo(-6, 0);
    shape.bezierCurveTo(-6, -2.8, -3.2, -4.1, -0.2, -3.7);
    shape.bezierCurveTo(3.2, -4.5, 6.1, -2.5, 6, -0.4);
    shape.bezierCurveTo(7.1, 2.1, 4.1, 4.1, 1, 3.6);
    shape.bezierCurveTo(-2.2, 4.8, -5.8, 2.8, -6, 0);
    return shape;
  }

  buildPond() {
    const group = new THREE.Group();
    group.position.set(1, 0, 0);
    const shape = this.pondShape();
    const border = addMesh(group, new THREE.ShapeGeometry(shape, 32), material(0x3d4b3d),
      [0, 0.018, 0], [1.055, 1.07, 1], [-Math.PI / 2, 0, 0]);
    border.castShadow = false;
    const normalMap = makeWaterNormal();
    const waterMat = new THREE.MeshPhysicalMaterial({
      color: 0x527f78, roughness: 0.19, metalness: 0.12, transparent: true, opacity: 0.91,
      clearcoat: 1, clearcoatRoughness: 0.16, normalMap, normalScale: new THREE.Vector2(0.28, 0.28),
      side: THREE.DoubleSide, depthWrite: false
    });
    const water = addMesh(group, new THREE.ShapeGeometry(shape, 40), waterMat, [0, 0.075, 0], [1, 1, 1], [-Math.PI / 2, 0, 0]);
    water.castShadow = false;
    water.receiveShadow = true;
    water.renderOrder = 2;
    group.userData.water = water;
    group.userData.normalMap = normalMap;

    const points = shape.getPoints(70);
    points.forEach((point, index) => {
      if (index % 3 !== 0) return;
      const scale = 0.35 + this.random() * 0.48;
      const rock = addMesh(group, rockGeometry, index % 4 === 0 ? this.mats.darkStone : this.mats.stone,
        [point.x * 1.04, 0.18, -point.y * 1.06], [scale * 1.3, scale * 0.65, scale], [this.random(), this.random() * 3, this.random()]);
      if (index % 5 === 0) {
        addMesh(group, new THREE.SphereGeometry(1, 8, 5, 0, Math.PI * 2, 0, Math.PI / 2), this.mats.moss,
          [rock.position.x, rock.position.y + scale * 0.42, rock.position.z], [scale * 1.05, scale * 0.18, scale * 0.85]);
      }
    });

    const lilyMat = material(0x527449, { side: THREE.DoubleSide });
    const lilyPositions = [[-3.5, 1.4], [-2.8, 1.9], [3.8, -1.5], [4.3, -0.8], [0.5, 2.4], [-4.1, -1.2]];
    lilyPositions.forEach(([x, z], i) => {
      addMesh(group, new THREE.CircleGeometry(0.28 + this.random() * 0.17, 18, 0.25, Math.PI * 1.82), lilyMat,
        [x, 0.095 + i * 0.0002, z], [1, 1, 1], [-Math.PI / 2, 0, this.random() * 6]);
      if (i === 1 || i === 4) {
        const flower = new THREE.Group();
        flower.position.set(x + 0.1, 0.16, z);
        for (let p = 0; p < 7; p++) {
          const angle = p / 7 * Math.PI * 2;
          addMesh(flower, new THREE.SphereGeometry(0.11, 7, 5), material(0xe4b6a3),
            [Math.cos(angle) * 0.09, 0.04, Math.sin(angle) * 0.09], [0.65, 1.8, 0.65], [Math.cos(angle) * 0.5, 0, Math.sin(angle) * 0.5]);
        }
        group.add(flower);
      }
    });
    this.register('Koi pond', group, 'pond', true);
  }

  buildKoi() {
    const group = new THREE.Group();
    group.position.set(1, 0, 0);
    const colors = [0xe36f35, 0xf0e3c9, 0xd84c2d, 0xe9a24d, 0xf2e8d4];
    for (let i = 0; i < 6; i++) {
      const fish = new THREE.Group();
      const mat = material(colors[i], { roughness: 0.55 });
      addMesh(fish, new THREE.SphereGeometry(1, 10, 7), mat, [0, 0, 0], [0.38, 0.09, 0.16]);
      addMesh(fish, new THREE.ConeGeometry(0.16, 0.3, 3), mat, [-0.43, 0, 0], [1, 0.35, 1], [0, 0, -Math.PI / 2]);
      addMesh(fish, new THREE.SphereGeometry(0.025, 5, 4), material(0x161814), [0.27, 0.07, 0.1]);
      addMesh(fish, new THREE.SphereGeometry(0.025, 5, 4), material(0x161814), [0.27, 0.07, -0.1]);
      fish.userData = { phase: i / 6 * Math.PI * 2, speed: 0.12 + this.random() * 0.06, radius: 1.3 + this.random() * 2.2, offset: this.random() * 2 - 1 };
      group.add(fish);
      this.koi.push(fish);
    }
    this.register('Koi', group, 'koi');
  }

  buildBridge() {
    const group = new THREE.Group();
    group.position.set(1, 0, 1.1);
    const count = 13;
    const deckY = (x) => 0.28 + 0.68 * (1 - Math.pow(x / 3.5, 2));
    for (let i = 0; i < count; i++) {
      const x = -3.3 + i * (6.6 / (count - 1));
      const y = deckY(x);
      const slope = -1.36 * x / (3.5 * 3.5);
      box(group, i % 2 ? this.mats.redWood : material(0xa85540), [0.55, 0.14, 2.15], [x, y, 0], [0, 0, Math.atan(slope)]);
    }
    for (const z of [-1.04, 1.04]) {
      for (let i = 0; i < 7; i++) {
        const x = -3.3 + i * 1.1;
        const y = deckY(x);
        box(group, this.mats.redWood, [0.12, 1.05, 0.12], [x, y + 0.53, z]);
        addMesh(group, new THREE.SphereGeometry(0.11, 7, 5), this.mats.redWood, [x, y + 1.08, z]);
      }
      for (let i = 0; i < 6; i++) {
        const x1 = -3.3 + i * 1.1, x2 = x1 + 1.1;
        beamBetween(group, [x1, deckY(x1) + 0.91, z], [x2, deckY(x2) + 0.91, z], 0.065, this.mats.redWood, 6);
        beamBetween(group, [x1, deckY(x1) + 0.46, z], [x2, deckY(x2) + 0.46, z], 0.045, this.mats.redWood, 6);
      }
    }
    this.register('Arched bridge', group, 'bridge');
  }

  buildPavilion() {
    const group = new THREE.Group();
    group.position.set(-10, 0, -5);
    box(group, this.mats.darkStone, [6.1, 0.35, 4.8], [0, 0.18, 0]);
    box(group, this.mats.wood, [5.7, 0.18, 4.35], [0, 0.44, 0]);
    for (const x of [-2.35, 2.35]) {
      for (const z of [-1.65, 1.65]) {
        cylinder(group, this.mats.darkWood, [0.14, 0.17], 3.25, [x, 2.08, z], 8);
        cylinder(group, this.mats.stone, [0.24, 0.28], 0.22, [x, 0.58, z], 8);
      }
    }
    // Shoji screen and its fine wooden lattice.
    box(group, this.mats.paper, [4.35, 2.35, 0.07], [0, 1.78, -1.68]);
    for (let x = -2.15; x <= 2.16; x += 0.54) box(group, this.mats.darkWood, [0.035, 2.4, 0.06], [x, 1.78, -1.61]);
    for (let y = 0.68; y <= 2.95; y += 0.38) box(group, this.mats.darkWood, [4.4, 0.035, 0.06], [0, y, -1.61]);
    box(group, this.mats.redWood, [5.25, 0.24, 0.24], [0, 3.58, 1.65]);
    box(group, this.mats.redWood, [5.25, 0.24, 0.24], [0, 3.58, -1.65]);
    const roof = addMesh(group, new THREE.ConeGeometry(4.15, 1.65, 4), this.mats.roof, [0, 4.02, 0], [1, 1, 0.83], [0, Math.PI / 4, 0]);
    roof.castShadow = true;
    addMesh(group, new THREE.ConeGeometry(1.1, 0.35, 4), this.mats.darkStone, [0, 4.98, 0], [1, 1, 0.83], [0, Math.PI / 4, 0]);
    for (const x of [-2.1, 0, 2.1]) {
      box(group, this.mats.wood, [0.75, 0.16, 1.15], [x, 0.66, -1.05]);
    }
    this.register('Tea pavilion', group, 'pavilion');
  }

  buildTorii() {
    const group = new THREE.Group();
    group.position.set(1, 0, -12);
    for (const x of [-2.15, 2.15]) {
      cylinder(group, this.mats.redWood, [0.24, 0.32], 4.4, [x, 2.2, 0], 10, [0, 0, x * 0.012]);
      cylinder(group, this.mats.darkStone, [0.38, 0.42], 0.25, [x, 0.12, 0], 10);
    }
    box(group, this.mats.redWood, [5.25, 0.28, 0.38], [0, 3.72, 0]);
    box(group, this.mats.redWood, [5.95, 0.34, 0.52], [0, 4.48, 0], [0, 0, -0.018]);
    box(group, this.mats.darkWood, [6.25, 0.12, 0.62], [0, 4.7, 0]);
    box(group, this.mats.gold, [0.72, 0.72, 0.16], [0, 4.08, 0.12]);
    box(group, this.mats.darkWood, [0.48, 0.48, 0.18], [0, 4.08, 0.22]);
    this.register('Vermilion torii', group, 'torii');
  }

  buildLanterns() {
    const positions = [[-5, -4], [6, -3], [-4, 6], [7, 7], [-11, 5], [10, -6]];
    positions.forEach(([x, z], index) => {
      const group = new THREE.Group();
      group.position.set(x, 0, z);
      cylinder(group, this.mats.darkStone, [0.55, 0.65], 0.25, [0, 0.13, 0], 6);
      cylinder(group, this.mats.stone, [0.18, 0.24], 1.05, [0, 0.75, 0], 6);
      cylinder(group, this.mats.stone, [0.48, 0.36], 0.25, [0, 1.34, 0], 6);
      box(group, this.mats.darkStone, [0.62, 0.58, 0.62], [0, 1.72, 0]);
      const glowMat = material(0xe8b96c, { emissive: 0xffa43b, emissiveIntensity: 1.25, flatShading: false });
      box(group, glowMat, [0.4, 0.35, 0.64], [0, 1.72, 0]);
      for (const side of [-1, 1]) {
        box(group, this.mats.darkStone, [0.07, 0.48, 0.67], [side * 0.29, 1.72, 0]);
        box(group, this.mats.darkStone, [0.67, 0.48, 0.07], [0, 1.72, side * 0.29]);
      }
      addMesh(group, new THREE.ConeGeometry(0.67, 0.36, 4), this.mats.darkStone, [0, 2.15, 0], [1, 1, 1], [0, Math.PI / 4, 0]);
      addMesh(group, new THREE.SphereGeometry(0.13, 7, 5), this.mats.stone, [0, 2.42, 0]);
      if (index < 3) {
        const light = new THREE.PointLight(0xffb65c, 0.65, 4.5, 2);
        light.position.set(0, 1.75, 0);
        group.add(light);
      }
      this.register(`Stone lantern ${index + 1}`, group, 'lantern');
    });
  }

  createTree(type, x, z, index) {
    const group = new THREE.Group();
    group.position.set(x, 0, z);
    const trunkHeight = type === 'pine' ? 4.1 : 3.5;
    cylinder(group, this.mats.trunk, [0.24, 0.48], trunkHeight, [0, trunkHeight / 2, 0], 7, [0.04, 0, index % 2 ? 0.08 : -0.06]);
    const branchEnds = [];
    for (let b = 0; b < 5; b++) {
      const angle = b / 5 * Math.PI * 2 + index;
      const start = [0, 2.1 + b * 0.25, 0];
      const end = [Math.cos(angle) * (1.25 + this.random()), 3.4 + b * 0.43, Math.sin(angle) * (1.25 + this.random())];
      beamBetween(group, start, end, 0.12 + this.random() * 0.06, this.mats.trunk, 6);
      branchEnds.push(end);
    }
    let palette;
    if (type === 'maple') palette = [0x9d4936, 0xb85b3d, 0xc77848, 0x884333, 0xd09255];
    else if (type === 'cherry') palette = [0xd7a2a0, 0xe2b4ad, 0xc98f91, 0xe8c3b8, 0xbf8588];
    else palette = [0x304c3b, 0x3e5b42, 0x4c6748, 0x2b4234];
    const clusters = type === 'pine' ? 15 : 18;
    for (let i = 0; i < clusters; i++) {
      const angle = this.random() * Math.PI * 2;
      const radius = 0.5 + this.random() * 2.1;
      const y = 3.4 + this.random() * (type === 'pine' ? 3.3 : 2.7);
      const scale = 0.65 + this.random() * 0.75;
      const leafMat = material(palette[i % palette.length], { roughness: 0.95 });
      const scaleY = type === 'pine' ? 0.42 : 0.72 + this.random() * 0.35;
      addMesh(group, foliageGeometry, leafMat,
        [Math.cos(angle) * radius, y, Math.sin(angle) * radius], [scale * 1.25, scale * scaleY, scale], [this.random(), this.random(), this.random()]);
    }
    // Exposed roots and a mossy base.
    for (let r = 0; r < 4; r++) {
      const a = r / 4 * Math.PI * 2;
      beamBetween(group, [0, 0.35, 0], [Math.cos(a) * 0.85, 0.06, Math.sin(a) * 0.85], 0.1, this.mats.trunk, 6);
    }
    this.register(`${type === 'maple' ? 'Japanese maple' : type === 'cherry' ? 'Cherry tree' : 'Pine'} ${index + 1}`, group, 'tree');
  }

  buildTrees() {
    const trees = [
      ['maple', 17, 5], ['pine', -12, -11], ['cherry', 8, -14], ['pine', 14, -2],
      ['cherry', -7, -14], ['maple', -18, 18], ['pine', -18, -10], ['cherry', 15, -8]
    ];
    trees.forEach(([type, x, z], i) => this.createTree(type, x, z, i));
  }

  buildBamboo() {
    const group = new THREE.Group();
    group.position.set(11, 0, -9);
    for (let i = 0; i < 24; i++) {
      const x = (this.random() - 0.5) * 5, z = (this.random() - 0.5) * 4;
      const height = 4.5 + this.random() * 3.2;
      const stalkMat = material(i % 3 === 0 ? 0x7e8c55 : 0x5f7848);
      cylinder(group, stalkMat, [0.045, 0.065], height, [x, height / 2, z], 6, [(this.random() - 0.5) * 0.08, 0, (this.random() - 0.5) * 0.08]);
      for (let y = 1; y < height; y += 0.65) {
        cylinder(group, this.mats.darkWood, [0.072, 0.072], 0.035, [x, y, z], 6);
      }
      for (let l = 0; l < 4; l++) {
        const angle = this.random() * Math.PI * 2;
        addMesh(group, foliageGeometry, this.mats.leaf,
          [x + Math.cos(angle) * 0.35, height * (0.55 + l * 0.1), z + Math.sin(angle) * 0.35],
          [0.12, 0.05, 0.65], [this.random(), angle, this.random()]);
      }
    }
    this.register('Bamboo grove', group, 'bamboo');
  }

  buildShrubs() {
    const positions = [[-5, 8], [5, -8], [10, 2], [-10, 1]];
    const colors = [0x4a6243, 0x5d704b, 0x354f39, 0x6d7950];
    positions.forEach(([x, z], index) => {
      const group = new THREE.Group();
      group.position.set(x, 0, z);
      for (let i = 0; i < 11; i++) {
        const a = this.random() * Math.PI * 2, r = this.random() * 1.3;
        const s = 0.35 + this.random() * 0.55;
        addMesh(group, foliageGeometry, material(colors[(i + index) % colors.length]),
          [Math.cos(a) * r, 0.3 + this.random() * 0.45, Math.sin(a) * r], [s * 1.3, s, s], [this.random(), this.random(), this.random()]);
      }
      this.register(`Shrub bed ${index + 1}`, group, 'shrub');
    });
  }

  buildRocks() {
    const positions = [[-6, 1], [7, 1], [-7, -8], [8, 9]];
    positions.forEach(([x, z], index) => {
      const group = new THREE.Group();
      group.position.set(x, 0, z);
      for (let i = 0; i < 4; i++) {
        const s = 0.45 + this.random() * 0.75;
        const rock = addMesh(group, rockGeometry, i % 2 ? this.mats.stone : this.mats.darkStone,
          [(this.random() - 0.5) * 1.5, s * 0.5, (this.random() - 0.5) * 1.3], [s * 1.2, s * 1.25, s], [this.random(), this.random(), this.random()]);
        if (i === 0) {
          addMesh(group, new THREE.SphereGeometry(1, 8, 5, 0, Math.PI * 2, 0, Math.PI / 2), this.mats.moss,
            [rock.position.x, rock.position.y + s * 0.85, rock.position.z], [s, s * 0.16, s]);
        }
      }
      this.register(`Garden rock ${index + 1}`, group, 'rock');
    });
  }

  buildPathAndGravel() {
    const path = new THREE.Group();
    for (let i = 0; i < 8; i++) {
      const z = 12.8 - i * 1.05;
      const x = Math.sin(i * 0.65) * 0.65;
      addMesh(path, new THREE.CylinderGeometry(0.55 + this.random() * 0.15, 0.6, 0.1, 7), this.mats.paleStone,
        [x, 0.055, z], [1, 1, 0.72], [0, this.random(), 0]);
    }
    for (let i = 0; i < 5; i++) {
      addMesh(path, new THREE.CylinderGeometry(0.48, 0.55, 0.1, 7), this.mats.paleStone,
        [-1.2 - i * 1.15, 0.055, 6.5 - i * 0.65], [1, 1, 0.75], [0, this.random(), 0]);
    }
    this.register('Stepping stone path', path, 'path', true);

    const gravel = new THREE.Group();
    gravel.position.set(10, 0, 4);
    box(gravel, this.mats.gravel, [7, 0.09, 6], [0, 0.045, 0]);
    for (let i = 0; i < 20; i++) {
      box(gravel, material(0xa9a493), [6.6, 0.012, 0.025], [0, 0.1, -2.75 + i * 0.29]);
    }
    for (const x of [-3.5, 3.5]) for (const z of [-3, 3]) {
      addMesh(gravel, rockGeometry, this.mats.stone, [x, 0.22, z], [0.35, 0.25, 0.35], [0, this.random(), 0]);
    }
    this.register('Raked gravel garden', gravel, 'gravel', true);
  }

  buildDistantLandscape() {
    // Layered ridge meshes keep the horizon quiet instead of competing with the garden.
    const makeRidge = (z, baseY, color, seed, amplitude) => {
      const random = seededRandom(seed);
      const vertices = [];
      const indices = [];
      const segments = 42;
      for (let i = 0; i <= segments; i++) {
        const x = -65 + i * (130 / segments);
        const peak = Math.sin(i * 0.72 + seed) * amplitude * 0.28 + random() * amplitude;
        vertices.push(x, baseY, z, x, baseY + 2.5 + peak, z);
        if (i < segments) {
          const n = i * 2;
          indices.push(n, n + 2, n + 1, n + 2, n + 3, n + 1);
        }
      }
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
      geometry.setIndex(indices);
      geometry.computeVertexNormals();
      const ridge = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, fog: false, toneMapped: false }));
      ridge.castShadow = false;
      ridge.receiveShadow = false;
      this.root.add(ridge);
    };
    makeRidge(-48, -0.5, 0xa1afa2, 18, 10);
    makeRidge(-37, -0.5, 0x829788, 42, 7);

    // Rounded forest silhouettes form an enclosed, natural horizon.
    const forest = new THREE.Group();
    for (let i = 0; i < 58; i++) {
      const angle = Math.PI + this.random() * Math.PI;
      const radius = 26 + this.random() * 7;
      const h = 2.5 + this.random() * 3.5;
      const x = Math.cos(angle) * radius, z = Math.sin(angle) * radius;
      addMesh(forest, new THREE.CylinderGeometry(0.12, 0.2, h * 0.58, 5), this.mats.trunk, [x, h * 0.29, z]);
      const forestMat = material(i % 3 ? 0x42594a : 0x536a52);
      addMesh(forest, foliageGeometry, forestMat,
        [x, h * 0.72, z], [1.1 + this.random(), h * 0.42, 1.1 + this.random()], [0, this.random() * 3, 0]);
      addMesh(forest, foliageGeometry, forestMat,
        [x + (this.random() - 0.5) * 1.2, h * 0.62, z + (this.random() - 0.5) * 1.2],
        [0.8 + this.random(), h * 0.3, 0.8 + this.random()], [0, this.random() * 3, 0]);
    }
    forest.traverse((child) => { if (child.isMesh) child.castShadow = false; });
    this.root.add(forest);
  }

  buildFallenLeaves() {
    const count = 42;
    const leafMat = material(0xb37a4c, { side: THREE.DoubleSide });
    this.leaves = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.11, 0.24), leafMat, count);
    this.leaves.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.leafData = [];
    for (let i = 0; i < count; i++) {
      this.leafData.push({ x: (this.random() - 0.5) * 30, y: this.random() * 9, z: (this.random() - 0.5) * 30, speed: 0.15 + this.random() * 0.25, phase: this.random() * 6 });
    }
    this.root.add(this.leaves);
  }

  update(time, delta, rampage = false) {
    const pond = this.destructibles.find((item) => item.type === 'pond');
    if (pond?.group.userData.normalMap) {
      pond.group.userData.normalMap.offset.x = time * 0.012;
      pond.group.userData.normalMap.offset.y = time * 0.008;
    }
    this.koi.forEach((fish) => {
      const d = fish.userData;
      const a = d.phase + time * d.speed;
      const x = Math.cos(a) * d.radius;
      const z = Math.sin(a) * d.radius * 0.55 + d.offset;
      fish.position.set(x, 0.13 + Math.sin(time * 2 + d.phase) * 0.015, z);
      fish.rotation.y = -a - Math.PI / 2;
    });
    const dummy = new THREE.Object3D();
    this.leafData.forEach((leaf, i) => {
      leaf.y -= delta * leaf.speed * (rampage ? 3 : 1);
      if (leaf.y < 0.05) leaf.y = 7 + this.random() * 3;
      dummy.position.set(leaf.x + Math.sin(time * 0.5 + leaf.phase) * 0.8, leaf.y, leaf.z + Math.cos(time * 0.35 + leaf.phase) * 0.5);
      dummy.rotation.set(time + leaf.phase, leaf.phase + time * 0.4, Math.sin(time + leaf.phase));
      dummy.scale.setScalar(0.8 + (i % 4) * 0.1);
      dummy.updateMatrix();
      this.leaves.setMatrixAt(i, dummy.matrix);
    });
    this.leaves.instanceMatrix.needsUpdate = true;
  }

  reset() {
    this.destructibles.forEach((item) => {
      item.destroyed = false;
      item.group.visible = true;
      item.group.position.copy(item.group.userData.originalPosition || item.group.position);
      item.group.rotation.set(0, 0, 0);
      item.group.scale.set(1, 1, 1);
      if (item.group.userData.water) {
        item.group.userData.water.material.color.set(0x527f78);
        item.group.userData.water.material.opacity = 0.91;
      }
    });
  }

  prepareResetState() {
    this.destructibles.forEach((item) => {
      item.group.userData.originalPosition = item.group.position.clone();
      item.group.userData.originalRotation = item.group.rotation.clone();
      item.group.userData.originalScale = item.group.scale.clone();
    });
  }
}
