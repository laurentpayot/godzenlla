import * as THREE from 'three';
import { mergeGeometries } from '../vendor/BufferGeometryUtils.js';

export { mergeGeometries };

/** Merge a list of geometries regardless of indexing, keeping only pos/normal/uv. */
export function mergeSafe(geos) {
  const list = [];
  for (const g of geos) {
    if (!g) continue;
    let n = g.index ? g.toNonIndexed() : g;
    const count = n.attributes.position.count;
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', n.attributes.position);
    out.setAttribute('normal', n.attributes.normal ||
      new THREE.BufferAttribute(new Float32Array(count * 3), 3));
    out.setAttribute('uv', n.attributes.uv ||
      new THREE.BufferAttribute(new Float32Array(count * 2), 2));
    list.push(out);
  }
  return list.length ? mergeGeometries(list, false) : new THREE.BufferGeometry();
}

/**
 * Build a tube along a curve whose radius varies with t (0..1).
 * Used for tree trunks / branches, Godzilla tail, neck, limbs.
 */
export function taperedTube(curve, radiusFn, tubularSegments = 24, radialSegments = 8, capEnds = true) {
  const frames = curve.computeFrenetFrames(tubularSegments, false);
  const positions = [];
  const normals = [];
  const uvs = [];
  const indices = [];

  const P = new THREE.Vector3();
  for (let i = 0; i <= tubularSegments; i++) {
    const t = i / tubularSegments;
    curve.getPointAt(t, P);
    const N = frames.normals[i];
    const B = frames.binormals[i];
    const r = radiusFn(t);
    for (let j = 0; j <= radialSegments; j++) {
      const v = (j / radialSegments) * Math.PI * 2;
      const sin = Math.sin(v), cos = -Math.cos(v);
      const nx = cos * N.x + sin * B.x;
      const ny = cos * N.y + sin * B.y;
      const nz = cos * N.z + sin * B.z;
      normals.push(nx, ny, nz);
      positions.push(P.x + r * nx, P.y + r * ny, P.z + r * nz);
      uvs.push(t * 3, j / radialSegments);
    }
  }
  const stride = radialSegments + 1;
  for (let i = 1; i <= tubularSegments; i++) {
    for (let j = 1; j <= radialSegments; j++) {
      const a = (stride) * (i - 1) + (j - 1);
      const b = (stride) * i + (j - 1);
      const c = (stride) * i + j;
      const d = (stride) * (i - 1) + j;
      indices.push(a, b, d);
      indices.push(b, c, d);
    }
  }
  if (capEnds) {
    // start cap (faces -tangent)
    const base = positions.length / 3;
    curve.getPointAt(0, P);
    positions.push(P.x, P.y, P.z);
    normals.push(-frames.tangents[0].x, -frames.tangents[0].y, -frames.tangents[0].z);
    uvs.push(0.5, 0.5);
    for (let j = 0; j < radialSegments; j++) indices.push(base, j + 1, j);
    // end cap (faces +tangent)
    const base2 = positions.length / 3;
    curve.getPointAt(1, P);
    positions.push(P.x, P.y, P.z);
    normals.push(frames.tangents[tubularSegments].x, frames.tangents[tubularSegments].y, frames.tangents[tubularSegments].z);
    uvs.push(0.5, 0.5);
    const ringBase = tubularSegments * stride;
    for (let j = 0; j < radialSegments; j++) indices.push(base2, ringBase + j, ringBase + j + 1);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

/** Curved japanese roof: revolve a sagging profile with `sides` segments. */
export function curvedRoof(radius, height, {
  sides = 4, phiStart = Math.PI / 4, steps = 12, sag = 1.9, flick = 0.12,
} = {}) {
  const pts = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const r = radius * t;
    let y = height * Math.pow(1 - t, sag);
    y += height * flick * Math.pow(t, 7);
    pts.push(new THREE.Vector2(Math.max(0.0001, r), y));
  }
  const g = new THREE.LatheGeometry(pts, sides, phiStart, Math.PI * 2);
  g.computeVertexNormals();
  return g;
}

/** Displace vertices with noise for organic rocks / moss / hills. */
export function wobble(geo, amount = 0.2, freq = 1.4, seedFn = Math.random) {
  const pos = geo.attributes.position;
  const v = new THREE.Vector3();
  const off = seedFn() * 100;
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const n =
      Math.sin(v.x * freq * 1.7 + off) * Math.cos(v.y * freq * 1.3 + off * 0.7) +
      Math.sin(v.z * freq * 2.1 + off * 1.3) * 0.7 +
      Math.sin((v.x + v.y + v.z) * freq * 0.9 + off * 2.1) * 0.5;
    const len = v.length() || 1;
    const s = 1 + (n / 2.2) * amount;
    pos.setXYZ(i, v.x * s, v.y * s, v.z * s);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

/** Box with slightly irregular silhouette (cheap "hand made" look). */
export function roughBox(w, h, d, amount = 0.03, seg = 2) {
  const g = new THREE.BoxGeometry(w, h, d, seg, seg, seg);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    pos.setXYZ(i,
      pos.getX(i) + (Math.random() - 0.5) * amount * w,
      pos.getY(i) + (Math.random() - 0.5) * amount * h,
      pos.getZ(i) + (Math.random() - 0.5) * amount * d);
  }
  g.computeVertexNormals();
  return g;
}

/** Pond surface: radial grid so we can shade a shore gradient. */
export function pondGeometry(radiusFn, rings = 14, slices = 64) {
  const positions = [], shore = [], indices = [], uvs = [];
  for (let r = 0; r <= rings; r++) {
    const t = r / rings;
    for (let s = 0; s <= slices; s++) {
      const a = (s / slices) * Math.PI * 2;
      const rad = radiusFn(a) * t;
      positions.push(Math.cos(a) * rad, 0, Math.sin(a) * rad);
      shore.push(t);
      uvs.push(s / slices, t);
    }
  }
  const stride = slices + 1;
  // wound counter-clockwise seen from +Y so the surface faces up
  for (let r = 0; r < rings; r++) {
    for (let s = 0; s < slices; s++) {
      const a = r * stride + s, b = a + stride, c = a + stride + 1, d = a + 1;
      if (r !== 0) indices.push(a, d, b);
      indices.push(b, d, c);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('aShore', new THREE.Float32BufferAttribute(shore, 1));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

/** A flat "island"/bed polygon from a radius function (for pond bottom, sand, gravel). */
export function discGeometry(radiusFn, rings = 6, slices = 64, y = 0) {
  const g = pondGeometry(radiusFn, rings, slices);
  g.translate(0, y, 0);
  return g;
}
