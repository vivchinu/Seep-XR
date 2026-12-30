import * as THREE from 'three';
import { L, SIZE } from '../core/textures.js';

const v = new THREE.Vector3(), nv = new THREE.Vector3(), nm = new THREE.Matrix3();

class Chunk {
  constructor() { this.p = []; this.n = []; this.uv = []; this.fx = []; this.c = []; this.i = []; }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Int8BufferAttribute(this.n.map((x) => Math.round(x * 127)), 3, true));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('fx', new THREE.Uint8BufferAttribute(this.fx, 4)); // layer, emissive, wetness, goo allowed
    g.setAttribute('color', new THREE.Uint8BufferAttribute(this.c.map((x) => Math.min(255, Math.sqrt(Math.max(0, x)) * 180)), 3, true));
    g.setIndex(this.i);
    g.computeBoundingSphere();
    return g;
  }
}

/** Collects quads into chunks so the whole level draws in a few dozen calls. */
export class Builder {
  constructor(chunk = 0) { this.size = chunk; this.chunks = new Map(); this.m = new THREE.Matrix4(); this.d = { em: 0, wet: 0, goo: 1 }; }
  place(x = 0, y = 0, z = 0, ry = 0, s = 1) {
    this.m.makeRotationY(ry); this.m.scale(v.set(s, s, s)); this.m.setPosition(x, y, z); return this;
  }
  chunkFor(x, z) {
    const k = this.size ? `${Math.floor(x / this.size)},${Math.floor(z / this.size)}` : '0';
    let c = this.chunks.get(k);
    if (!c) this.chunks.set(k, (c = new Chunk()));
    return c;
  }
  // convex polygon, counter-clockwise from the front
  poly(pts, uvs, layer, col = [1, 1, 1], o = {}) {
    const [a, b, c] = pts;
    nv.set((b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]), (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]), (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]));
    nm.setFromMatrix4(this.m); nv.applyMatrix3(nm).normalize();
    v.set(...a).applyMatrix4(this.m);
    const ch = this.chunkFor(v.x, v.z), base = ch.p.length / 3;
    pts.forEach((q, k) => {
      v.set(...q).applyMatrix4(this.m);
      ch.p.push(v.x, v.y, v.z); ch.n.push(nv.x, nv.y, nv.z); ch.uv.push(uvs[k][0], uvs[k][1]);
      ch.fx.push(layer, Math.min(255, (o.em ?? 0) * 25), (o.wet ?? 0) * 255, (o.goo ?? 1) * 255); ch.c.push(...col);
    });
    for (let k = 2; k < pts.length; k++) ch.i.push(base, base + k - 1, base + k);
  }
  quad(a, b, c, d, layer, col, o = {}) { // a b c d counter-clockwise, uv from edge lengths
    const s = SIZE[layer], w = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / s, h = Math.hypot(d[0] - a[0], d[1] - a[1], d[2] - a[2]) / s;
    const u = o.fit ? [[0, 0], [1, 0], [1, 1], [0, 1]] : [[0, 0], [w, 0], [w, h], [0, h]].map(([x, y]) => [x + (o.u ?? 0), y + (o.v ?? 0)]);
    this.poly([a, b, c, d], u, layer, col, o);
  }
  box(x, y, z, sx, sy, sz, layer, col, o = {}) {
    const a = x - sx / 2, b = x + sx / 2, c = y - sy / 2, d = y + sy / 2, e = z - sz / 2, f = z + sz / 2, q = (...p) => this.quad(...p, layer, col, o);
    q([a, c, f], [b, c, f], [b, d, f], [a, d, f]); q([b, c, e], [a, c, e], [a, d, e], [b, d, e]);
    q([b, c, f], [b, c, e], [b, d, e], [b, d, f]); q([a, c, e], [a, c, f], [a, d, f], [a, d, e]);
    q([a, d, f], [b, d, f], [b, d, e], [a, d, e]); q([a, c, e], [b, c, e], [b, c, f], [a, c, f]);
    return this;
  }
  // tube between two points
  tube(p0, p1, r, layer, col, o = {}, seg = 8, r1 = r) {
    const A = new THREE.Vector3(...p0), B = new THREE.Vector3(...p1), ax = B.clone().sub(A), len = ax.length(); ax.normalize();
    const s = new THREE.Vector3(Math.abs(ax.y) > 0.9 ? 1 : 0, Math.abs(ax.y) > 0.9 ? 0 : 1, 0).cross(ax).normalize(), t = ax.clone().cross(s);
    const ring = (P, rr, k) => { const g = (k / seg) * Math.PI * 2; return P.clone().addScaledVector(s, Math.cos(g) * rr).addScaledVector(t, Math.sin(g) * rr).toArray(); };
    const cu = (2 * Math.PI * Math.max(r, 0.02)) / SIZE[layer];
    for (let k = 0; k < seg; k++) {
      this.poly([ring(A, r, k), ring(A, r, k + 1), ring(B, r1, k + 1), ring(B, r1, k)], [[(k / seg) * cu, 0], [((k + 1) / seg) * cu, 0], [((k + 1) / seg) * cu, len / SIZE[layer]], [(k / seg) * cu, len / SIZE[layer]]], layer, col, o);
    }
    if (o.caps !== false) {
      const all = [...Array(seg).keys()], uv = all.map((k) => [Math.cos((k / seg) * 6.283) * 0.1, Math.sin((k / seg) * 6.283) * 0.1]);
      this.poly(all.map((k) => ring(B, r1, k)), uv, layer, col, o); this.poly(all.map((k) => ring(A, r, seg - k)), uv, layer, col, o);
    }
    return this;
  }
  torus(x, y, z, R, r, layer, col, o = {}, seg = 20, axis = 'z') {
    const P = (a) => { const c = Math.cos(a) * R, s = Math.sin(a) * R; return axis === 'z' ? [x + c, y + s, z] : axis === 'y' ? [x + c, y, z - s] : [x, y + s, z - c]; };
    for (let k = 0; k < seg; k++) this.tube(P((k / seg) * 6.2832), P(((k + 1.04) / seg) * 6.2832), r, layer, col, { ...o, caps: false }, 6);
    return this;
  }
  sphere(x, y, z, r, layer, col, o = {}, seg = 12, sy = 1) {
    const P = (a, b) => [x + r * Math.sin(b) * Math.cos(a), y + r * Math.cos(b) * sy, z - r * Math.sin(b) * Math.sin(a)];
    for (let j = 0; j < seg / 2; j++) for (let i = 0; i < seg; i++) {
      const a0 = (i / seg) * 6.2832, a1 = ((i + 1) / seg) * 6.2832, b0 = (j / (seg / 2)) * Math.PI, b1 = ((j + 1) / (seg / 2)) * Math.PI;
      const pts = [P(a0, b1), P(a1, b1), P(a1, b0), P(a0, b0)];
      if (j === 0) pts.pop(); else if (j === seg / 2 - 1) pts.splice(1, 1);
      this.poly(pts, pts.map((q) => [q[0] / SIZE[layer], q[1] / SIZE[layer]]), layer, col, o);
    }
    return this;
  }
  meshes(material) {
    return [...this.chunks.values()].map((c) => { const m = new THREE.Mesh(c.geometry(), material); m.matrixAutoUpdate = false; return m; });
  }
  mesh(material) { const m = this.meshes(material)[0]; m.matrixAutoUpdate = true; return m; }
}
export { L };
