import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { Garden } from './garden.js';
import { Godzilla } from './godzilla.js';
import { seededRandom, material } from './utils.js';

export class GardenExperience {
  constructor(container, callbacks = {}) {
    this.container = container;
    this.callbacks = callbacks;
    this.random = seededRandom(707);
    this.phase = 'idle';
    this.elapsed = 0;
    this.falling = [];
    this.debris = [];
    this.particles = [];
    this.ripples = [];
    this.debrisMaterials = new Map();
    this.shake = 0;
    this.roarTime = 0;
    this.nextRoar = 0;
    this.stepTime = 0;

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.Fog(0xc2c5b2, 38, 92);
    this.camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.1, 180);
    this.initialCamera = new THREE.Vector3(25, 18, 31);
    this.initialTarget = new THREE.Vector3(0, 2, -2);
    this.camera.position.copy(this.initialCamera);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.8));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    container.appendChild(this.renderer.domElement);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.copy(this.initialTarget);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.055;
    this.controls.enablePan = false;
    this.controls.minDistance = 13;
    this.controls.maxDistance = 62;
    this.controls.minPolarAngle = 0.3;
    this.controls.maxPolarAngle = Math.PI / 2.42;
    this.controls.rotateSpeed = 0.55;
    this.controls.zoomSpeed = 0.7;
    this.controls.update();

    this.buildSky();
    this.buildLights();
    this.garden = new Garden(this.scene);
    this.garden.prepareResetState();
    this.godzilla = new Godzilla(this.scene);

    this.clock = new THREE.Clock();
    this.onResize = this.onResize.bind(this);
    window.addEventListener('resize', this.onResize);
    this.animate = this.animate.bind(this);
    this.renderer.setAnimationLoop(this.animate);
  }

  buildSky() {
    const skyGeo = new THREE.SphereGeometry(130, 32, 16);
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        topColor: { value: new THREE.Color(0x829da3) },
        bottomColor: { value: new THREE.Color(0xe6d7b8) },
        offset: { value: 12 }, exponent: { value: 0.72 }
      },
      vertexShader: `varying vec3 vWorldPosition;
        void main() {
          vec4 worldPosition = modelMatrix * vec4(position, 1.0);
          vWorldPosition = worldPosition.xyz;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: `uniform vec3 topColor; uniform vec3 bottomColor; uniform float offset; uniform float exponent;
        varying vec3 vWorldPosition;
        void main() {
          float h = normalize(vWorldPosition + vec3(0.0, offset, 0.0)).y;
          float mixAmount = pow(max(h, 0.0), exponent);
          gl_FragColor = vec4(mix(bottomColor, topColor, mixAmount), 1.0);
        }`
    });
    this.scene.add(new THREE.Mesh(skyGeo, skyMat));

    // A hazy sun disc, kept subtle behind the garden.
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 128;
    const ctx = canvas.getContext('2d');
    const gradient = ctx.createRadialGradient(64, 64, 4, 64, 64, 64);
    gradient.addColorStop(0, 'rgba(255,244,205,1)');
    gradient.addColorStop(0.18, 'rgba(255,235,184,.8)');
    gradient.addColorStop(0.45, 'rgba(255,225,170,.18)');
    gradient.addColorStop(1, 'rgba(255,225,170,0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 128, 128);
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(canvas), transparent: true, depthWrite: false, fog: false }));
    sprite.position.set(-48, 38, -70);
    sprite.scale.set(18, 18, 1);
    this.scene.add(sprite);
  }

  buildLights() {
    const hemisphere = new THREE.HemisphereLight(0xe8eee4, 0x69725a, 2.35);
    this.scene.add(hemisphere);
    const sun = new THREE.DirectionalLight(0xffe2b0, 2.85);
    sun.position.set(-16, 28, 18);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.left = -27;
    sun.shadow.camera.right = 27;
    sun.shadow.camera.top = 27;
    sun.shadow.camera.bottom = -27;
    sun.shadow.camera.near = 1;
    sun.shadow.camera.far = 75;
    sun.shadow.bias = -0.00035;
    sun.shadow.normalBias = 0.035;
    this.scene.add(sun);
    const fill = new THREE.DirectionalLight(0xb8d0cd, 0.65);
    fill.position.set(18, 12, -20);
    this.scene.add(fill);
  }

  start() {
    if (this.phase !== 'idle') return;
    this.phase = 'approach';
    this.elapsed = 0;
    this.nextDestroy = 0;
    this.nextRoar = 0;
    this.roarTime = 0;
    this.destroyQueue = [...this.garden.destructibles].sort((a, b) => a.group.position.z - b.group.position.z);
    this.godzilla.reset();
    this.godzilla.root.visible = true;
    this.godzilla.root.position.set(0, 0, -28);
    this.cameraStart = this.camera.position.clone();
    this.targetStart = this.controls.target.clone();
    this.cameraEnd = new THREE.Vector3(21, 11.5, 25);
    this.targetEnd = new THREE.Vector3(0, 4, -3);
    this.controls.enabled = false;
    this.callbacks.onPhase?.('approach', this.garden.destructibles.length);
  }

  reset() {
    this.phase = 'idle';
    this.elapsed = 0;
    this.falling.length = 0;
    this.clearEffects();
    this.garden.reset();
    this.godzilla.reset();
    this.camera.position.copy(this.initialCamera);
    this.controls.target.copy(this.initialTarget);
    this.controls.enabled = true;
    this.controls.update();
    this.shake = 0;
    this.callbacks.onPhase?.('idle', this.garden.destructibles.length);
  }

  onResize() {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.8));
  }

  animate() {
    const delta = Math.min(this.clock.getDelta(), 0.05);
    const time = this.clock.elapsedTime;
    this.elapsed += delta;
    this.garden.update(time, delta, this.phase !== 'idle');

    if (this.phase === 'approach') this.updateApproach(delta);
    else if (this.phase === 'rampage') this.updateRampage(delta);
    else if (this.phase === 'aftermath') this.updateAftermath(delta);
    else this.controls.update();

    this.updateFalling(delta);
    this.updateEffects(delta);
    this.roarTime = Math.max(0, this.roarTime - delta);
    const roarProgress = 1 - this.roarTime / 1.15;
    const roar = this.roarTime > 0 ? Math.sin(THREE.MathUtils.clamp(roarProgress, 0, 1) * Math.PI) : 0;
    const walking = this.phase === 'approach' || this.phase === 'rampage';
    this.godzilla.update(time, delta, walking, roar, this.phase === 'rampage' || this.phase === 'aftermath');

    this.shake = Math.max(0, this.shake - delta * 1.8);
    const originalPosition = this.camera.position.clone();
    const originalQuaternion = this.camera.quaternion.clone();
    if (this.shake > 0) {
      this.camera.position.x += (this.random() - 0.5) * this.shake;
      this.camera.position.y += (this.random() - 0.5) * this.shake * 0.6;
      this.camera.rotateZ((this.random() - 0.5) * this.shake * 0.012);
    }
    this.renderer.render(this.scene, this.camera);
    this.camera.position.copy(originalPosition);
    this.camera.quaternion.copy(originalQuaternion);
  }

  updateApproach(delta) {
    const t = THREE.MathUtils.clamp(this.elapsed / 3.4, 0, 1);
    const eased = t * t * (3 - 2 * t);
    this.godzilla.root.position.z = THREE.MathUtils.lerp(-28, -9, t);
    this.camera.position.lerpVectors(this.cameraStart, this.cameraEnd, eased);
    this.controls.target.lerpVectors(this.targetStart, this.targetEnd, eased);
    this.camera.lookAt(this.controls.target);
    this.stepTime -= delta;
    if (this.stepTime <= 0 && t > 0.35) {
      this.spawnRipple(this.godzilla.root.position, 0.7, 0xb8ad91, 1.2);
      this.stepTime = 0.62;
      this.callbacks.onStep?.();
    }
    if (t >= 1) {
      this.phase = 'rampage';
      this.elapsed = 0;
      this.triggerRoar();
      this.nextRoar = 4.1;
      this.callbacks.onPhase?.('rampage', this.garden.destructibles.length);
    }
  }

  updateRampage(delta) {
    const t = this.elapsed;
    this.godzilla.root.position.z = -9 + Math.min(t * 1.18, 12);
    this.godzilla.root.position.x = Math.sin(t * 0.58) * 1.6;
    this.godzilla.root.rotation.y = Math.sin(t * 0.42) * 0.1;
    const targetZ = this.godzilla.root.position.z * 0.32;
    this.camera.position.set(21 + Math.sin(t * 0.18) * 0.7, 11.5 + Math.sin(t * 0.25) * 0.25, 25);
    this.controls.target.set(0, 4, targetZ);
    this.camera.lookAt(this.controls.target);

    while (this.nextDestroy < this.destroyQueue.length && t >= 0.65 + this.nextDestroy * 0.38) {
      this.destroyObject(this.destroyQueue[this.nextDestroy]);
      this.nextDestroy++;
    }
    if (t >= this.nextRoar && this.nextRoar < 13) {
      this.triggerRoar();
      this.nextRoar += 4.1;
    }
    this.stepTime -= delta;
    if (this.stepTime <= 0) {
      this.spawnRipple(this.godzilla.root.position, 0.8, 0xb8ad91, 1.4);
      this.shake = Math.max(this.shake, 0.12);
      this.stepTime = 0.58;
      this.callbacks.onStep?.();
    }
    if (this.nextDestroy >= this.destroyQueue.length && t > 12.2 && this.falling.length === 0) {
      this.phase = 'aftermath';
      this.elapsed = 0;
      this.controls.enabled = true;
      this.controls.target.set(0, 3.5, 1);
      this.triggerRoar();
      this.callbacks.onPhase?.('aftermath', this.garden.destructibles.length);
      this.callbacks.onComplete?.();
    }
  }

  updateAftermath(delta) {
    this.godzilla.root.rotation.y = Math.sin(this.elapsed * 0.35) * 0.12;
    this.controls.update();
  }

  triggerRoar() {
    this.roarTime = 1.15;
    this.shake = Math.max(this.shake, 0.32);
    this.callbacks.onRoar?.();
  }

  destroyObject(item) {
    if (item.destroyed) return;
    item.destroyed = true;
    const direction = this.random() > 0.5 ? 1 : -1;
    this.falling.push({ item, age: 0, duration: 1.25 + this.random() * 0.45, direction });
    const counts = { pavilion: 22, tree: 17, bridge: 18, torii: 15, bamboo: 20, pond: 9, koi: 6 };
    this.spawnDebris(item, counts[item.type] || 11);
    this.spawnDust(item.group.position, item.type === 'tree' || item.type === 'bamboo' ? 0x829063 : 0xb4a78e, item.type === 'tree' ? 30 : 20);
    if (item.type === 'pond') {
      this.spawnRipple(item.group.position, 2.5, 0xc4d2c2, 3.5);
      item.group.userData.water.material.color.set(0x596553);
      item.group.userData.water.material.opacity = 0.68;
    }
    this.shake = Math.max(this.shake, item.type === 'pavilion' || item.type === 'tree' ? 0.28 : 0.15);
    this.callbacks.onDestroy?.(item, this.garden.destructibles.filter((entry) => entry.destroyed).length, this.garden.destructibles.length);
  }

  updateFalling(delta) {
    for (let i = this.falling.length - 1; i >= 0; i--) {
      const fall = this.falling[i];
      const { item } = fall;
      fall.age += delta;
      const t = THREE.MathUtils.clamp(fall.age / fall.duration, 0, 1);
      const eased = t * t;
      const group = item.group;
      const original = group.userData.originalPosition;
      if (item.type === 'pond') {
        group.position.y = original.y - eased * 0.055;
      } else if (item.type === 'path' || item.type === 'gravel') {
        group.scale.y = 1 - eased * 0.88;
      } else {
        group.rotation.z = fall.direction * eased * (item.type === 'tree' || item.type === 'bamboo' ? 1.32 : 0.72);
        group.rotation.x = eased * 0.18;
        group.position.y = original.y - eased * 0.32;
        group.scale.setScalar(1 - eased * 0.08);
      }
      if (t >= 1) {
        if (!item.keep) group.visible = false;
        this.falling.splice(i, 1);
      }
    }
  }

  debrisMaterial(color) {
    if (!this.debrisMaterials.has(color)) this.debrisMaterials.set(color, material(color, { roughness: 0.95 }));
    return this.debrisMaterials.get(color);
  }

  spawnDebris(item, count) {
    const palettes = {
      tree: [0x6b4934, 0x9d4936, 0x425b3c, 0xb85b3d], bamboo: [0x66794d, 0x425b3c, 0x7e8c55],
      pavilion: [0x4b3528, 0x343d3b, 0x777a70, 0xe0d6b9], bridge: [0x9e4936, 0x4b3528],
      torii: [0x9e4936, 0x302a23], pond: [0x555c55, 0x777a70, 0x527f78],
      koi: [0xe36f35, 0xf0e3c9, 0xd84c2d], gravel: [0xc1bba6, 0xa9a493]
    };
    const palette = palettes[item.type] || [0x777a70, 0x555c55, 0x536348];
    const center = item.group.position.clone();
    center.y += item.type === 'tree' || item.type === 'bamboo' ? 2.2 : item.type === 'pavilion' ? 1.8 : 0.5;
    for (let i = 0; i < count; i++) {
      const size = 0.12 + this.random() * (item.type === 'pavilion' ? 0.55 : 0.35);
      const geometry = this.random() > 0.45 ? new THREE.BoxGeometry(size, size * 0.45, size * 1.4) : new THREE.DodecahedronGeometry(size * 0.65, 0);
      const mesh = new THREE.Mesh(geometry, this.debrisMaterial(palette[i % palette.length]));
      mesh.position.copy(center).add(new THREE.Vector3((this.random() - 0.5) * 2, this.random() * 1.5, (this.random() - 0.5) * 2));
      mesh.rotation.set(this.random() * 3, this.random() * 3, this.random() * 3);
      mesh.castShadow = true;
      this.scene.add(mesh);
      const angle = this.random() * Math.PI * 2;
      const speed = 1.5 + this.random() * 4;
      this.debris.push({
        mesh, velocity: new THREE.Vector3(Math.cos(angle) * speed, 2 + this.random() * 5, Math.sin(angle) * speed),
        angular: new THREE.Vector3((this.random() - 0.5) * 8, (this.random() - 0.5) * 8, (this.random() - 0.5) * 8),
        age: 0
      });
    }
  }

  spawnDust(position, color, count = 24) {
    const positions = new Float32Array(count * 3);
    const velocities = [];
    for (let i = 0; i < count; i++) {
      positions[i * 3] = position.x + (this.random() - 0.5) * 2;
      positions[i * 3 + 1] = 0.3 + this.random() * 1.2;
      positions[i * 3 + 2] = position.z + (this.random() - 0.5) * 2;
      velocities.push(new THREE.Vector3((this.random() - 0.5) * 1.8, 0.5 + this.random() * 1.8, (this.random() - 0.5) * 1.8));
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({ color, size: 0.24, transparent: true, opacity: 0.62, depthWrite: false, sizeAttenuation: true });
    const points = new THREE.Points(geometry, mat);
    this.scene.add(points);
    this.particles.push({ points, velocities, age: 0, duration: 2.2 });
  }

  spawnRipple(position, radius = 1, color = 0xc4d2c2, duration = 2) {
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.45, side: THREE.DoubleSide, depthWrite: false });
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.85, 1, 48), mat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(position.x, 0.12, position.z);
    ring.scale.setScalar(radius * 0.2);
    this.scene.add(ring);
    this.ripples.push({ ring, age: 0, duration, radius });
  }

  updateEffects(delta) {
    for (let i = this.debris.length - 1; i >= 0; i--) {
      const piece = this.debris[i];
      piece.age += delta;
      piece.velocity.y -= 9.8 * delta;
      piece.mesh.position.addScaledVector(piece.velocity, delta);
      piece.mesh.rotation.x += piece.angular.x * delta;
      piece.mesh.rotation.y += piece.angular.y * delta;
      piece.mesh.rotation.z += piece.angular.z * delta;
      if (piece.mesh.position.y < 0.13) {
        piece.mesh.position.y = 0.13;
        piece.velocity.y *= -0.28;
        piece.velocity.x *= 0.72;
        piece.velocity.z *= 0.72;
        piece.angular.multiplyScalar(0.72);
      }
    }
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const particle = this.particles[i];
      particle.age += delta;
      const positions = particle.points.geometry.attributes.position;
      for (let p = 0; p < particle.velocities.length; p++) {
        const velocity = particle.velocities[p];
        positions.array[p * 3] += velocity.x * delta;
        positions.array[p * 3 + 1] += velocity.y * delta;
        positions.array[p * 3 + 2] += velocity.z * delta;
        velocity.y -= delta * 0.25;
        velocity.multiplyScalar(0.985);
      }
      positions.needsUpdate = true;
      particle.points.material.opacity = 0.62 * (1 - particle.age / particle.duration);
      if (particle.age >= particle.duration) {
        this.scene.remove(particle.points);
        particle.points.geometry.dispose();
        particle.points.material.dispose();
        this.particles.splice(i, 1);
      }
    }
    for (let i = this.ripples.length - 1; i >= 0; i--) {
      const ripple = this.ripples[i];
      ripple.age += delta;
      const t = ripple.age / ripple.duration;
      ripple.ring.scale.setScalar(ripple.radius * (0.2 + t * 1.8));
      ripple.ring.material.opacity = 0.45 * (1 - t);
      if (t >= 1) {
        this.scene.remove(ripple.ring);
        ripple.ring.geometry.dispose();
        ripple.ring.material.dispose();
        this.ripples.splice(i, 1);
      }
    }
  }

  clearEffects() {
    this.debris.forEach((piece) => {
      this.scene.remove(piece.mesh);
      piece.mesh.geometry.dispose();
    });
    this.debris.length = 0;
    this.particles.forEach((particle) => {
      this.scene.remove(particle.points);
      particle.points.geometry.dispose();
      particle.points.material.dispose();
    });
    this.particles.length = 0;
    this.ripples.forEach((ripple) => {
      this.scene.remove(ripple.ring);
      ripple.ring.geometry.dispose();
      ripple.ring.material.dispose();
    });
    this.ripples.length = 0;
  }
}
