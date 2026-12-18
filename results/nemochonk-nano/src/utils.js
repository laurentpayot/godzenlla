import * as THREE from 'three';

export function seededRandom(seed = 12345) {
  return function random() {
    seed |= 0;
    seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function material(color, options = {}) {
  return new THREE.MeshStandardMaterial({
    color, roughness: options.roughness ?? 0.88, metalness: options.metalness ?? 0,
    flatShading: options.flatShading ?? true,
    transparent: options.transparent ?? false,
    opacity: options.opacity ?? 1,
    side: options.side ?? THREE.FrontSide,
    emissive: options.emissive ?? 0x000000,
    emissiveIntensity: options.emissiveIntensity ?? 0
  });
}

export function addMesh(parent, geometry, mat, position = [0, 0, 0], scale = [1, 1, 1], rotation = [0, 0, 0]) {
  const mesh = new THREE.Mesh(geometry, mat);
  mesh.position.set(...position);
  mesh.scale.set(...scale);
  mesh.rotation.set(...rotation);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

export function box(parent, mat, size, position, rotation = [0, 0, 0]) {
  return addMesh(parent, new THREE.BoxGeometry(...size), mat, position, [1, 1, 1], rotation);
}

export function cylinder(parent, mat, radii, height, position, segments = 8, rotation = [0, 0, 0]) {
  return addMesh(parent, new THREE.CylinderGeometry(radii[0], radii[1], height, segments), mat, position, [1, 1, 1], rotation);
}

export function beamBetween(parent, start, end, radius, mat, segments = 7) {
  const a = new THREE.Vector3(...start);
  const b = new THREE.Vector3(...end);
  const direction = b.clone().sub(a);
  const mesh = addMesh(parent, new THREE.CylinderGeometry(radius, radius * 1.08, direction.length(), segments), mat);
  mesh.position.copy(a.add(b).multiplyScalar(0.5));
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize());
  return mesh;
}

export function makeGroundTexture() {
  const random = seededRandom(81);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#77806a';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 9000; i++) {
    const light = random() > 0.5;
    ctx.fillStyle = light ? `rgba(190,190,145,${random() * 0.12})` : `rgba(30,48,31,${random() * 0.16})`;
    const size = 1 + random() * 4;
    ctx.fillRect(random() * 256, random() * 256, size, size);
  }
  for (let i = 0; i < 60; i++) {
    const x = random() * 256, y = random() * 256, r = 5 + random() * 18;
    const gradient = ctx.createRadialGradient(x, y, 0, x, y, r);
    gradient.addColorStop(0, 'rgba(45,70,42,.15)');
    gradient.addColorStop(1, 'rgba(45,70,42,0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(9, 9);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

export function makeWaterNormal() {
  const random = seededRandom(991);
  const size = 128;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      const waveX = Math.sin(x * 0.22 + Math.sin(y * 0.12) * 2) * 0.5;
      const waveY = Math.cos(y * 0.19 + Math.sin(x * 0.1) * 2) * 0.5;
      data[i] = 128 + waveX * 45 + (random() - 0.5) * 10;
      data[i + 1] = 128 + waveY * 45 + (random() - 0.5) * 10;
      data[i + 2] = 245;
      data[i + 3] = 255;
    }
  }
  const texture = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(3, 2);
  texture.needsUpdate = true;
  return texture;
}

export function disposeObject(root) {
  root.traverse((child) => {
    if (child.geometry) child.geometry.dispose();
    // Materials are shared throughout the garden and intentionally retained.
  });
}
