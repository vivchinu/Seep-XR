import * as THREE from 'three';
import { generateMap, bake, occlusion, OCC_W, bfs, rng, idx, roomBounds, cellCenter, N, Z, CELLS, VOL_W, VOL_H, NOPATH } from './map.js';
import { Builder, L } from './builder.js';
import { SIZE } from '../core/textures.js';
import { worldMaterial, waterMaterial } from '../core/materials.js';
import { Signs } from './signs.js';
import * as P from './props.js';
import { hallFaces, pickSites, depthOf } from './sites.js';
import { hideLocker } from './things.js';
import { U } from '../core/gl.js';

const W1 = [1, 1, 1];
// wall, floor, ceiling: [layer, tint]
export const SKIN = {
  [Z.HALL]: [[L.WALLPAPER, W1], [L.CARPET, W1], [L.CEILING, W1]],
  [Z.START]: [[L.CONCRETE, W1], [L.CONCRETE, [0.8, 0.8, 0.8]], [L.CEILING, W1]],
  [Z.BREAKER]: [[L.CONCRETE, [0.8, 0.75, 0.72]], [L.CONCRETE, [0.6, 0.58, 0.56]], [L.RUST, [0.7, 0.7, 0.7]]],
  [Z.ARCADE]: [[L.CONCRETE, [0.62, 0.4, 0.75]], [L.NEON, W1], [L.CEILING, [0.35, 0.3, 0.4]]],
  [Z.CARNIVAL]: [[L.CIRCUS, W1], [L.PLANKS, W1], [L.CIRCUS, [0.4, 0.36, 0.36]]],
  [Z.DRAIN]: [[L.TILE, W1], [L.TILE, [0.4, 0.4, 0.4]], [L.CONCRETE, [0.6, 0.62, 0.6]]],
  [Z.SOURCE]: [[L.RUST, W1], [L.CONCRETE, [0.5, 0.42, 0.42]], [L.RUST, [0.6, 0.6, 0.6]]],
  [Z.SAFE]: [[L.TILE, [1.1, 1.1, 1.1]], [L.CONCRETE, W1], [L.CEILING, W1]],
  [Z.DOOR]: [[L.CONCRETE, [0.6, 0.58, 0.55]], [L.CONCRETE, [0.6, 0.6, 0.6]], [L.CONCRETE, [0.5, 0.5, 0.5]]],
  [Z.LIFT]: [[L.RUST, [0.9, 0.9, 0.95]], [L.RUST, [0.5, 0.5, 0.5]], [L.PAINT, [0.2, 0.2, 0.22]]],
};
const GPX = 4; // goo map texels per metre
// trims along the foot and the top of the walls: [height, thickness, layer, tint]
const FOOT = { [Z.HALL]: [0.095, 0.016, L.PAINT, [0.17, 0.115, 0.065]], [Z.ARCADE]: [0.11, 0.012, L.RUBBER, [0.018, 0.016, 0.022]], [Z.START]: [0.1, 0.012, L.RUBBER, [0.035, 0.034, 0.032]], [Z.BREAKER]: [0.1, 0.012, L.RUBBER, [0.03, 0.028, 0.026]] };
const TOP = { [Z.HALL]: 1, [Z.START]: 1, [Z.SAFE]: 1, [Z.ARCADE]: 1 }; // the metal angle a tile ceiling rests on
const TILE = 0.6; // ceiling tiles

export class Level {
  constructor(scene, seed) {
    this.scene = scene; this.group = new THREE.Group(); scene.add(this.group);
    this.seed = seed; this.map = generateMap(seed); this.R = rng(seed ^ 0x5eed);
    this.code = Array.from({ length: 4 }, () => 1 + ((this.R() * 9) | 0)); this.boxes = []; this.blocked = new Uint8Array(N * N);
    this.zoneGain = new Float32Array(12).fill(1); this.zoneGain[Z.ARCADE] = 0.28; // arcade is dark until the power is on
    this.pulse = { field: this.map.distSource, amp: 1, tint: null };
    this.blackout = 0; this.alarm = 0; this.darkness = []; // {x,z,r,k}: pools of dark carried by monsters
    this.material = worldMaterial();
    this.buildLight(); this.buildGoo(); this.buildGeometry();
    for (const t of this.map.gateTiles) this.blocked[t] = 1; // shut
    this.gateShut = true;
  }

  // ---- lighting ----
  buildLight() {
    const { light, dir } = bake(this.map), t = new THREE.Data3DTexture(light, VOL_W, VOL_W, VOL_H);
    t.format = THREE.RGBAFormat; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; U.uVol.value = t;
    const w = new THREE.DataTexture(dir, VOL_W, VOL_W); w.minFilter = w.magFilter = THREE.LinearFilter; w.needsUpdate = true; U.uDir.value = w;
    this.gain = new Uint8Array(N * N * 4).fill(128);
    this.gainTex = new THREE.DataTexture(this.gain, N, N); this.gainTex.minFilter = this.gainTex.magFilter = THREE.LinearFilter; this.gainTex.needsUpdate = true; U.uGain.value = this.gainTex;
    this.lampState = this.map.lamps.map((l, i) => ({ v: 1, t: 1, next: (i * 0.37) % 3, seed: i * 12.9898 }));
    const cv = document.createElement('canvas'), K = 8; cv.width = cv.height = N * K; const g = cv.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, cv.width, cv.height);
    for (const l of this.map.lamps) {
      const c = l.color.map((v) => Math.min(255, Math.sqrt(v * Math.min(1, l.I)) * 235) | 0); g.fillStyle = `rgb(${c})`;
      const [w, d] = l.kind === 'panel' ? [1.2, 0.6] : l.kind === 'strip' ? [2.6, 0.25] : [0.35, 0.35]; g.fillRect((l.x - w / 2) * K, (l.z - d / 2) * K, w * K, d * K);
    }
    const lt = new THREE.CanvasTexture(cv); lt.flipY = false; lt.minFilter = THREE.LinearMipmapLinearFilter; U.uLamp.value = lt;
  }
  buildGoo() {
    const S = N * GPX; this.gooBase = new Float32Array(S * S); this.gooLive = new Float32Array(S * S); this.goo = new Uint8Array(S * S);
    for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
      const d = this.map.distSource[idx((i / GPX) | 0, (j / GPX) | 0)];
      // the infection thickens towards the source: another way to navigate
      this.gooBase[j * S + i] = d === NOPATH ? 0 : Math.max(0, 0.6 - d / 46) + (d < 9 ? 0.12 : 0);
    }
    this.gooTex = new THREE.DataTexture(this.goo, S, S, THREE.RedFormat); this.gooTex.minFilter = this.gooTex.magFilter = THREE.LinearFilter; this.gooTex.unpackAlignment = 1;
    U.uGoo.value = this.gooTex; this.gooDirty = true; this.gooT = 0; this.flushGoo(0);
  }
  splat(x, z, r, a) { // paint living goo
    const S = N * GPX, x0 = Math.max(0, ((x - r) * GPX) | 0), x1 = Math.min(S - 1, ((x + r) * GPX) | 0), z0 = Math.max(0, ((z - r) * GPX) | 0), z1 = Math.min(S - 1, ((z + r) * GPX) | 0);
    for (let j = z0; j <= z1; j++) for (let i = x0; i <= x1; i++) {
      const d = Math.hypot((i + 0.5) / GPX - x, (j + 0.5) / GPX - z) / r; if (d < 1) { const k = j * S + i; this.gooLive[k] = Math.max(this.gooLive[k], a * (1 - d * d)); }
    }
    this.gooDirty = true;
  }
  flushGoo(dt) {
    const f = Math.exp(-dt / 16), a = this.gooLive, b = this.gooBase, o = this.goo; let any = false;
    for (let k = 0; k < o.length; k++) { if (a[k] > 0.004) { a[k] *= f; any = true; } else a[k] = 0; o[k] = Math.min(1, b[k] + a[k]) * 255; }
    this.gooDirty = any; this.gooTex.needsUpdate = true;
  }

  update(dt, time, calm) {
    const { lamps, lampOf, zone, open } = this.map, g = this.gain, f = this.pulse.field;
    lamps.forEach((l, i) => {
      const s = this.lampState[i];
      if (time > s.next) {
        const wild = l.f > 0.5 || this.alarm > 0.6; s.t = wild && Math.random() < 0.5 ? 0.08 + Math.random() * 0.4 : 1;
        s.next = time + (s.t < 1 ? (calm ? 0.4 : 0.06) : calm ? 1.2 : 0.12) + Math.random() * (wild ? 1.3 : 6);
      }
      s.v += (s.t - s.v) * Math.min(1, dt * (calm ? 4 : 26));
    });
    const al = this.alarm, beat = 0.5 + 0.5 * Math.sin(time * 5.2), tr = 1 + al * (0.25 + 0.55 * beat), tg = 1 - al * 0.8;
    const live = 1 - this.blackout, T = this.pulse.tint;
    for (let k = 0, o = 0; k < N * N; k++, o += 4) {
      if (!open[k]) { g[o] = g[o + 1] = g[o + 2] = 0; continue; }
      const li = lampOf[k]; let v = (li < 0 ? 0.7 : this.lampState[li].v) * this.zoneGain[zone[k]];
      // a red heartbeat rolls through the halls, outwards from the source
      const ph = (f[k] - time * 8.5) / 34, w = ph - Math.floor(ph) - 0.5, wave = Math.exp(-w * w * 160) * this.pulse.amp;
      const safe = zone[k] === Z.SAFE || zone[k] === Z.LIFT; if (!safe) v *= 0.7 + wave * 1.25;
      const x = k % N + 0.5, z = ((k / N) | 0) + 0.5;
      if (!safe) for (const d of this.darkness) { const q = Math.hypot(x - d.x, z - d.z) / d.r; if (q < 1) v *= 1 - d.k * (1 - q * q); }
      if (!safe) v *= live;
      let r = v * (safe ? 1 : tr), gg = v * (safe ? 1 : tg), b = gg;
      if (T && !safe) { r += wave * T[0] * live; gg += wave * T[1] * live; b += wave * T[2] * live; }
      g[o] = Math.min(255, Math.sqrt(r * 0.25) * 255); g[o + 1] = Math.min(255, Math.sqrt(gg * 0.25) * 255); g[o + 2] = Math.min(255, Math.sqrt(b * 0.25) * 255);
    }
    this.gainTex.needsUpdate = true;
    this.gooT += dt; if (this.gooDirty && this.gooT > 0.1) { this.flushGoo(this.gooT); this.gooT = 0; }
  }
  lightAt(x, z) { return this.gain[idx(x | 0, z | 0) * 4] / 255; }
  cull(cam) { for (const m of this.chunkMeshes) { const s = m.geometry.boundingSphere; m.visible = Math.hypot(s.center.x - cam.x, s.center.z - cam.z) - s.radius < 34; } for (const m of this.fineMeshes) { const s = m.geometry.boundingSphere; m.visible = Math.hypot(s.center.x - cam.x, s.center.z - cam.z) - s.radius < 9; } }

  // ---- collision ----
  solid(x0, z0, x1, z1, h = 1, block = true) {
    this.boxes.push({ x0, z0, x1, z1, h });
    if (block) for (let j = Math.floor(z0 + 0.3); j < z1 - 0.3; j++) for (let i = Math.floor(x0 + 0.3); i < x1 - 0.3; i++) this.blocked[idx(i, j)] = 1;
  }
  collide(p, r) { // pushes p {x,z} out of walls and props
    const m = this.map; let hit = false;
    for (let pass = 0; pass < 2; pass++) {
      const i0 = Math.floor(p.x - r), i1 = Math.floor(p.x + r), j0 = Math.floor(p.z - r), j1 = Math.floor(p.z + r);
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const k = idx(i, j); if (!m.open[k] || (this.gateShut && (k === m.gateTiles[0] || k === m.gateTiles[1]))) hit = push(p, r, i, j, i + 1, j + 1) || hit; }
      for (const b of this.boxes) if (p.x > b.x0 - r && p.x < b.x1 + r && p.z > b.z0 - r && p.z < b.z1 + r) hit = push(p, r, b.x0, b.z0, b.x1, b.z1) || hit;
    }
    return hit;
  }
  openGate() { this.gateShut = false; for (const t of this.map.gateTiles) this.blocked[t] = 0; }

  // ---- geometry ----
  buildGeometry() {
    const { open, zone, ceil, lamps, doors, gate } = this.map, b = new Builder(12), s = (this.signs = new Signs());
    const wall = (ax, az, bx, bz, y0, y1, zn) => {
      const [ly, col] = SKIN[zn][0], S = SIZE[ly], u0 = (Math.abs(ax - bx) > Math.abs(az - bz) ? ax : az) / S, du = 1 / S, sg = bx > ax || bz > az ? 1 : -1, n = Math.max(1, Math.round((y1 - y0) / 0.9));
      for (let k = 0; k < n; k++) { const a = y0 + ((y1 - y0) * k) / n, c = y0 + ((y1 - y0) * (k + 1)) / n; b.poly([[ax, a, az], [bx, a, bz], [bx, c, bz], [ax, c, az]], [[u0, a / S], [u0 + sg * du, a / S], [u0 + sg * du, c / S], [u0, c / S]], ly, col); }
    };
    const trim = (ax, az, bx, bz, k, n, h, zn) => {
      const tx = bx - ax, tz = bz - az, s = k - n, ix = s === 1 ? 1 : s === -1 ? -1 : 0, iz = s === N ? 1 : s === -N ? -1 : 0, t = tx + tz * N; // i points into the room
      const strip = (y0, y1, d, layer, col, foot) => {
        const e0 = open[k - t] && open[n - t] ? d : 0, e1 = open[k + t] && open[n + t] ? d : 0; // run past outer corners so they close
        const x0 = ax + ix * d - tx * e0, z0 = az + iz * d - tz * e0, x1 = bx + ix * d + tx * e1, z1 = bz + iz * d + tz * e1, S = SIZE[layer], u0 = (tx ? ax : az) / S, u1 = u0 + 1 / S; b.poly([[x0, y0, z0], [x1, y0, z1], [x1, y1, z1], [x0, y1, z0]], [[u0, 0], [u1, 0], [u1, (y1 - y0) / S], [u0, (y1 - y0) / S]], layer, col);
        if (foot) b.poly([[x0, y1, z0], [x1, y1, z1], [bx, y1 + d * 0.8, bz], [ax, y1 + d * 0.8, az]], [[u0, 0], [u1, 0], [u1, 0.02], [u0, 0.02]], layer, col.map((v) => v * 1.25)); else b.poly([[ax, y0, az], [bx, y0, bz], [x1, y0, z1], [x0, y0, z0]], [[u0, 0], [u1, 0], [u1, 0.02], [u0, 0.02]], layer, col);
      };
      const f = FOOT[zn]; if (f) strip(0, f[0], f[1], f[2], f[3], true); if (TOP[zn]) strip(h - 0.022, h, 0.02, L.PAINT, [0.42, 0.4, 0.35], false);
    };
    const holes = this.pickHoles(); b.place();
    for (let j = 1; j < N - 1; j++) for (let i = 1; i < N - 1; i++) {
      const k = idx(i, j); if (!open[k]) continue; const zn = zone[k], h = ceil[k], [, [fl, fc], [cl, cc]] = SKIN[zn], fs = SIZE[fl], cs = SIZE[cl];
      b.poly([[i, 0, j + 1], [i + 1, 0, j + 1], [i + 1, 0, j], [i, 0, j]], [[i / fs, -(j + 1) / fs], [(i + 1) / fs, -(j + 1) / fs], [(i + 1) / fs, -j / fs], [i / fs, -j / fs]], fl, fc);
      const lid = (x0, z0, x1, z1) => { if (x1 - x0 > 1e-4 && z1 - z0 > 1e-4) b.poly([[x0, h, z0], [x1, h, z0], [x1, h, z1], [x0, h, z1]], [[x0 / cs, z0 / cs], [x1 / cs, z0 / cs], [x1 / cs, z1 / cs], [x0 / cs, z1 / cs]], cl, cc); }, o = holes.get(k);
      if (o) { lid(i, j, i + 1, o.z); lid(i, o.z + TILE, i + 1, j + 1); lid(i, o.z, o.x, o.z + TILE); lid(o.x + TILE, o.z, i + 1, o.z + TILE); } else lid(i, j, i + 1, j + 1);
      for (const [n, ax, az, bx, bz] of [[k - N, i, j, i + 1, j], [k + N, i + 1, j + 1, i, j + 1], [k - 1, i, j + 1, i, j], [k + 1, i + 1, j, i + 1, j + 1]]) {
        if (!open[n]) { wall(ax, az, bx, bz, 0, h, zn); trim(ax, az, bx, bz, k, n, h, zn); } else if (ceil[n] < h - 0.01) wall(ax, az, bx, bz, ceil[n], h, zn);
      }
    }
    for (const l of lamps) if (l.kind !== 'exit') { b.place(l.x, l.y + 0.05, l.z, l.kind === 'panel' && ((l.x + l.z) | 0) % 2 ? Math.PI / 2 : 0); P.lampBody(b, l); }
    // door frames and the names above them
    const NAME = { [Z.START]: 'LIFT', [Z.BREAKER]: 'MAINTENANCE', [Z.ARCADE]: 'ARCADE', [Z.CARNIVAL]: 'BIG TOP', [Z.DRAIN]: 'THE DRAIN', [Z.SAFE]: 'SAFE ROOM' };
    const out = (d, f) => { const k = idx((d.x + (d.horiz ? f : 0)) | 0, (d.z + (d.horiz ? 0 : f)) | 0); return zone[k] === Z.HALL; };
    for (const d of doors) {
      const ry = d.horiz ? Math.PI / 2 : 0, safe = d.room === Z.SAFE, c = safe ? [0.4, 0.45, 0.45] : [0.13, 0.03, 0.025]; b.place(d.x, 0, d.z, ry);
      for (const f of [-0.52, 0.52]) { for (const x of [-0.96, 0.96]) b.box(x, 1.1, f, 0.1, 2.2, 0.08, L.PAINT, c); b.box(0, 2.24, f, 2.1, 0.1, 0.09, L.PAINT, c); }
      for (const f of [1, -1]) s.board(out(d, f) ? NAME[d.room] : 'HALLS', d.x + (d.horiz ? f * 0.585 : 0), 2.44, d.z + (d.horiz ? 0 : f * 0.585), ry + (f < 0 ? Math.PI : 0), 1.5, safe ? '#dff6ff' : '#ff2a14', safe ? 1.3 : 1.7);
    }
    s.board('THE SOURCE', gate.x, 2.64, gate.z + 0.52, 0, 0.9, '#ff1206', 3);
    this.rooms(b, s); this.clutter(b, s); const fine = new Builder(12); this.dressing(b, fine, holes);
    const o = new THREE.DataTexture(occlusion(this.map, this.boxes), OCC_W, OCC_W); o.minFilter = o.magFilter = THREE.LinearFilter; o.needsUpdate = true; U.uOcc.value = o;
    this.chunkMeshes = b.meshes(this.material); this.fineMeshes = fine.meshes(this.material); this.group.add(...this.chunkMeshes, ...this.fineMeshes); this.group.add(s.mesh());
    const d = roomBounds('DRAIN'), water = new THREE.Mesh(new THREE.PlaneGeometry(d.x1 - d.x0, d.z1 - d.z0).rotateX(-Math.PI / 2), (this.water = waterMaterial())); water.position.set((d.x0 + d.x1) / 2, 0.2, (d.z0 + d.z1) / 2); this.group.add(water);
  }

  /** Ceiling tiles that have come down: one 60 cm square wholly inside a floor tile, away from lamps. */
  pickHoles() {
    const { open, zone, lamps } = this.map, R = rng(this.seed ^ 0x7113), out = new Map(), pool = [];
    for (let j = 1; j < N - 1; j++) for (let i = 1; i < N - 1; i++) { const k = idx(i, j); if (zone[k] !== Z.HALL || !open[k]) continue; const x = Math.ceil(i / TILE - 1e-6) * TILE, z = Math.ceil(j / TILE - 1e-6) * TILE; if (x + TILE > i + 1.0001 || z + TILE > j + 1.0001) continue; if (lamps.every((l) => Math.hypot(l.x - x - 0.3, l.z - z - 0.3) > 1.25)) pool.push({ k, x: Math.max(i, x), z: Math.max(j, z), h: this.map.ceil[k] }); }
    while (pool.length && out.size < 26) { const o = pool.splice((R() * pool.length) | 0, 1)[0]; if ([...out.values()].every((q) => Math.hypot(q.x - o.x, q.z - o.z) > 4.5)) out.set(o.k, o); }
    return out;
  }

  /** The things nobody notices until they are missing. */
  dressing(big, b, holes) {
    const R = this.R, { lamps, zone, open } = this.map, PI = Math.PI, DARK = [0.16, 0.15, 0.14], flat = { goo: 0 };
    const wire = (x, y, z, len, bend, r = 0.007, col = [0.03, 0.03, 0.032]) => { let p = [x, y, z], a = R() * 6.28; for (let k = 1; k <= 5; k++) { const t = k / 5, q = [x + Math.cos(a) * bend * t * t, y - len * t, z + Math.sin(a) * bend * t * t]; b.tube(p, q, r, L.RUBBER, col, { caps: k === 5, goo: 0 }, 5); p = q; } };
    for (const o of holes.values()) { // a missing tile: bare slab, ducts and cables above, the tile itself on the floor below
      const { x, z, h } = o, T = TILE, H = 0.62, y1 = h + H, C = L.CONCRETE; b.place(); big.place();
      big.quad([x, h, z], [x, h, z + T], [x, y1, z + T], [x, y1, z], C, DARK, flat); big.quad([x + T, h, z + T], [x + T, h, z], [x + T, y1, z], [x + T, y1, z + T], C, DARK, flat); big.quad([x + T, h, z], [x, h, z], [x, y1, z], [x + T, y1, z], C, DARK, flat); big.quad([x, h, z + T], [x + T, h, z + T], [x + T, y1, z + T], [x, y1, z + T], C, DARK, flat);
      big.quad([x, y1, z], [x + T, y1, z], [x + T, y1, z + T], [x, y1, z + T], C, [0.24, 0.22, 0.21], flat);
      for (const [cx, cz, w, d] of [[x + T / 2, z, T, 0.024], [x + T / 2, z + T, T, 0.024], [x, z + T / 2, 0.024, T], [x + T, z + T / 2, 0.024, T]]) b.box(cx, h, cz, w, 0.03, d, L.PAINT, [0.42, 0.4, 0.35], flat);
      const along = R() < 0.5, c = 0.18 + R() * 0.24; b.tube(along ? [x, h + 0.42, z + c] : [x + c, h + 0.42, z], along ? [x + T, h + 0.42, z + c] : [x + c, h + 0.42, z + T], 0.075, L.RUST, [0.8, 0.8, 0.8], { caps: false, goo: 0 }, 9);
      for (let k = 0, n = 1 + ((R() * 4) | 0); k < n; k++) wire(x + 0.12 + R() * 0.36, h + 0.3, z + 0.12 + R() * 0.36, 0.5 + R() * 0.65, (R() - 0.5) * 0.3, 0.005 + R() * 0.005, R() < 0.2 ? [0.35, 0.03, 0.02] : undefined);
      const a = R() * 6.28, fx = x + 0.3 + (R() - 0.5) * 0.3, fz = z + 0.3 + (R() - 0.5) * 0.3, W = [0.62, 0.59, 0.52]; if (R() < 0.6) { b.place(fx, 0.012, fz, a); b.box(0, 0.004, 0, 0.56, 0.018, 0.56, L.CEILING, W); }
      for (let k = 0; k < 9; k++) { const s = 0.03 + R() * 0.1; b.place(fx + (R() - 0.5) * 1.1, s * 0.12, fz + (R() - 0.5) * 1.1, R() * 6.28); if (open[idx(b.m.elements[12] | 0, b.m.elements[14] | 0)]) b.box(0, 0, 0, s, s * 0.35, s * (0.5 + R() * 0.7), L.CEILING, W); }
    }
    const spots = []; for (let j = 1; j < N - 1; j++) for (let i = 1; i < N - 1; i++) if (zone[idx(i, j)] === Z.HALL && !holes.has(idx(i, j))) spots.push([i, j]);
    const any = () => spots[(R() * spots.length) | 0];
    for (let k = 0, n = 0; k < 200 && n < 20; k++) { // air vents, sitting in the ceiling grid
      const [i, j] = any(), x = Math.ceil(i / TILE - 1e-6) * TILE, z = Math.ceil(j / TILE - 1e-6) * TILE; if (x + TILE > i + 1.0001 || z + TILE > j + 1.0001 || lamps.some((l) => Math.hypot(l.x - x - 0.3, l.z - z - 0.3) < 1.3)) continue; n++;
      const h = this.map.ceil[idx(i, j)], P1 = [0.36, 0.35, 0.31]; b.place(x + 0.3, h, z + 0.3, R() < 0.5 ? PI / 2 : 0); b.quad([-0.27, -0.004, -0.27], [0.27, -0.004, -0.27], [0.27, -0.004, 0.27], [-0.27, -0.004, 0.27], L.RUBBER, [0.006, 0.006, 0.006], flat);
      for (const [cx, cz, w, d] of [[0, -0.28, 0.6, 0.04], [0, 0.28, 0.6, 0.04], [-0.28, 0, 0.04, 0.52], [0.28, 0, 0.04, 0.52]]) b.box(cx, -0.008, cz, w, 0.02, d, L.PAINT, P1, flat); for (let q = 0; q < 8; q++) { const c = -0.23 + q * 0.066; b.quad([-0.26, -0.022, c + 0.03], [-0.26, -0.004, c - 0.012], [0.26, -0.004, c - 0.012], [0.26, -0.022, c + 0.03], L.PAINT, P1, flat); }
    }
    for (let k = 0; k < 14; k++) { const [i, j] = any(); b.place(i + 0.5, this.map.ceil[idx(i, j)], j + 0.5); if (lamps.some((l) => Math.hypot(l.x - i - 0.5, l.z - j - 0.5) < 1)) continue; b.tube([0, 0.004, 0], [0, -0.012, 0], 0.045, L.PAINT, [0.4, 0.38, 0.33], flat, 10); b.tube([0, -0.012, 0], [0, -0.055, 0], 0.012, L.RUST, [0.9, 0.7, 0.5], flat, 6); b.tube([0, -0.055, 0], [0, -0.06, 0], 0.026, L.RUST, [0.9, 0.7, 0.5], flat, 8); } // sprinklers
    const face = (d) => { const f = this.faces.pop(); return f && [f[0] + Math.sin(f[2]) * d, f[1] + Math.cos(f[2]) * d, f[2]]; };
    for (let k = 0; k < 34; k++) { const f = face(0.004); if (!f) break; b.place(f[0], 0.32, f[1], f[2]); const P2 = [0.5, 0.47, 0.38]; b.box(0, 0, 0, 0.078, 0.118, 0.008, L.PAINT, P2, flat); for (const y of [-0.026, 0.026]) { b.box(0, y, 0.004, 0.036, 0.034, 0.004, L.RUBBER, [0.36, 0.34, 0.28], flat); for (const x of [-0.007, 0.007]) b.box(x, y + 0.003, 0.0065, 0.003, 0.011, 0.001, L.RUBBER, [0.004, 0.004, 0.004], flat); } if (R() < 0.25) { b.place(); wire(f[0] + Math.sin(f[2]) * 0.01, 0.3, f[1] + Math.cos(f[2]) * 0.01, 0.28, 0.12, 0.004); } } // sockets
    for (let k = 0; k < 70; k++) { // papers, curled by the damp
      const [i, j] = any(), w = 0.105, d = 0.148, c = 0.004 + R() * 0.022, y = 0.004 + (k % 7) * 0.0006, col = [0.6, 0.55, 0.42].map((v) => v * (0.6 + R() * 0.45)); b.place(i + 0.2 + R() * 0.6, y, j + 0.2 + R() * 0.6, R() * 6.28);
      b.quad([-w, c, d], [0, 0, d], [0, 0, -d], [-w, c, -d], L.PAINT, col); b.quad([0, 0, d], [w, c * 0.6, d], [w, c * 0.6, -d], [0, 0, -d], L.PAINT, col); if (R() < 0.5) for (let q = 0; q < 5; q++) b.quad([-w * 0.75, c * 0.75 + 0.0008, d * (0.72 - q * 0.3)], [-0.004, 0.0009, d * (0.72 - q * 0.3)], [-0.004, 0.0009, d * (0.66 - q * 0.3)], [-w * 0.75, c * 0.75 + 0.0008, d * (0.66 - q * 0.3)], L.RUBBER, [0.05, 0.045, 0.04], flat);
    }
  }

  rooms(b, s) {
    const PI = Math.PI, H = PI / 2;
    // start
    b.place(35.75, 0, 59, -H); P.locker(b, [0.13, 0.14, 0.12], 0.7); b.place(35.75, 0, 59.45, -H); P.locker(b); this.solid(35.5, 58.7, 36, 59.7, 2, false);
    b.place(31.5, 0, 61.6, H); P.table(b, 1.3, 0.62); this.solid(31, 60.9, 31.85, 62.3, 0.8, false); b.place(31.42, 0.76, 61.3, H - 0.2); P.crt(b, 0.8, [0.6, 0.03, 0.02], 2.4); b.place(32.4, 0, 61.9, 2.4); P.chair(b);
    s.scrawl('SOMETHING IS LEAKING\nFROM THE SOURCE', 34.4, 1.7, 58.03, 0, 2.2, 0, '#6d0a06'); s.scrawl('THREE CORES\nOPEN THE GATE', 35.97, 1.6, 61.4, -H, 1.7, 0, '#6d0a06'); s.scrawl('light hurts it\ncold stops it', 31.03, 1.9, 59.35, H, 1.3, 0, '#6d0a06', 0.05);
    // safe room: the map is drawn from the real layout
    s.custom('map', 512, 512, (g, W) => {
      const k = W / N, C = { [Z.ARCADE]: '#8a1f5a', [Z.CARNIVAL]: '#a5561a', [Z.DRAIN]: '#2f6b3a', [Z.SOURCE]: '#d01208', [Z.SAFE]: '#cfe9ee', [Z.START]: '#7d8a8a', [Z.LIFT]: '#7d8a8a', [Z.BREAKER]: '#6a5b3c' };
      g.fillStyle = '#c9c1a4'; g.fillRect(0, 0, W, W); for (let q = 0; q < N * N; q++) { g.fillStyle = this.map.open[q] ? C[this.map.zone[q]] || '#e6dfc6' : '#3c352a'; g.fillRect((q % N) * k, ((q / N) | 0) * k, k + 0.6, k + 0.6); }
      g.textAlign = 'center'; g.font = 'bold 17px Arial'; g.fillStyle = '#fff';
      for (const [t, r] of [['ARCADE', 'ARCADE'], ['BIG TOP', 'CARNIVAL'], ['DRAIN', 'DRAIN'], ['SOURCE', 'SOURCE'], ['YOU', 'SAFE'], ['LIFT', 'START'], ['POWER', 'BREAKER']]) { const q = roomBounds(r); g.fillStyle = r === 'SAFE' ? '#000' : '#fff'; g.fillText(t, ((q.x0 + q.x1) / 2) * k, ((q.z0 + q.z1) / 2) * k + 6); }
    }, 31.04, 1.5, 33.5, H, 1.5, 1.5, 0.35);
    b.place(31.03, 1.5, 33.5, H); b.box(0, 0, 0, 1.62, 1.62, 0.03, L.PLANKS, [0.8, 0.7, 0.6]);
    b.place(35.6, 0, 31.7, -H); P.table(b, 1.1, 0.6); this.solid(35.2, 31.1, 36, 32.3, 0.8, false); b.place(34.8, 0, 35.6, 0.2); P.crate(b, 0.55); this.solid(34.5, 35.3, 35.1, 35.9, 0.6, false);
    s.scrawl('it cannot stand white light\nbreathe', 35.97, 1.65, 33.7, -H, 1.9, 0, '#33302a');
    // maintenance
    for (const [x, z] of [[23.4, 49.6], [23.4, 50.3]]) { b.place(x, 0, z, 0); P.barrel(b); this.solid(x - 0.3, z - 0.3, x + 0.3, z + 0.3, 0.9, false); }
    b.place(); for (const y of [2.5, 2.68, 2.84]) P.pipeRun(b, 19, y, 53.6 - (2.9 - y) * 0.8, 24, 53.6 - (2.9 - y) * 0.8, 0.05); for (const x of [20.2, 22.8]) b.tube([x, 0, 53.85], [x, 2.6, 53.85], 0.06, L.RUST, W1, {}, 8);
    s.scrawl('LOAD MUST MATCH\nEXACTLY', 19.03, 1.7, 52.6, H, 1.5, 0, '#5a0705');
    // arcade
    const cols = [[[0.03, 0.01, 0.05], [1, 0.03, 0.4]], [[0.02, 0.03, 0.05], [0.02, 0.5, 1]], [[0.05, 0.01, 0.01], [1, 0.05, 0.03]], [[0.05, 0.03, 0.01], [1, 0.4, 0.04]]]; this.deadScreens = [];
    const cab = (x, z, ry) => { const [c, t] = cols[(this.R() * 4) | 0], on = this.R() < 0.6; b.place(x, 0, z, ry); P.cabinet(b, c, t, on ? 2 : 0.05, t.map((v) => v * 0.35)); b.quad([-0.28, 1.03, 0.146], [0.28, 1.03, 0.146], [0.28, 1.47, 0.041], [-0.28, 1.47, 0.041], L.SCREEN, on ? t.map((v) => v * 0.5 + 0.02) : [0.01, 0.01, 0.012], { em: on ? 1.5 : 0, fit: 1, goo: 0 });
      const w = Math.abs(Math.sin(ry)) > 0.5 ? [0.45, 0.4] : [0.4, 0.45]; this.solid(x - w[0], z - w[1], x + w[0], z + w[1], 1.8); };
    for (const x of [6.2, 7.2, 8.2, 12.6, 13.6, 14.6]) cab(x, 31.46, 0); for (const x of [6.2, 7.2, 13.4, 14.4, 15.4]) cab(x, 44.54, PI);
    for (const x of [8.5, 9.5, 10.5]) { cab(x, 35.95, 0); cab(x, 35.05, PI); cab(x, 40.95, 0); cab(x, 40.05, PI); }
    for (const [k, c] of Object.entries(P.CABS)) {
      const t = { arcade: [1, 0.03, 0.12], carnival: [1, 0.42, 0.05], drain: [0.1, 0.9, 0.25] }[k]; b.place(c.x, 0, c.z, c.ry); P.cabinet(b, [0.03, 0.012, 0.014], t, 2.6, t.map((v) => v * 0.3)); this.solid(c.x - 0.42, c.z - 0.4, c.x + 0.42, c.z + 0.4, 1.8);
      s.board(c.title, c.x + Math.sin(c.ry) * 0.238, 1.68, c.z + Math.cos(c.ry) * 0.238, c.ry, 0.68, c.color, 2.4);
    }
    // carnival: stage, tent poles, ticket booth, bunting, balloons
    b.place(56, 0, 29.6); b.box(0, 0.24, 0, 8.4, 0.48, 3.0, L.PLANKS, [0.8, 0.55, 0.45]); for (let k = 0; k < 17; k++) b.sphere(-4.05 + k * 0.506, 0.44, 1.53, 0.045, L.LAMP, k % 2 ? [1, 0.06, 0.03] : [1, 0.5, 0.12], { em: 5, goo: 0 }, 6); this.solid(51.8, 28, 60.2, 31.1, 0.5);
    for (const x of [51.6, 60.4]) b.quad([x - 56 - 0.7, 0, -1.35], [x - 56 + 0.7, 0, -1.35], [x - 56 + 0.55, 4.7, -1.1], [x - 56 - 0.55, 4.7, -1.1], L.CIRCUS, [0.9, 0.5, 0.5]);
    for (const [x, z] of [[52.5, 38.5], [59.5, 38.5]]) { b.place(x, 0, z); b.tube([0, 0, 0], [0, 4.8, 0], 0.09, L.CIRCUS, [1.2, 1, 1], {}, 10); this.solid(x - 0.12, z - 0.12, x + 0.12, z + 0.12, 4, false); for (let k = 0; k < 6; k++) { const a = (k / 6) * 6.283; b.tube([0, 4.7, 0], [Math.cos(a) * 3.2, 3.7, Math.sin(a) * 3.2], 0.012, L.RUBBER, [0.1, 0.08, 0.06], { caps: false }, 4); for (let q = 1; q < 6; q++) { const f = q / 6, px = Math.cos(a) * 3.2 * f, pz = Math.sin(a) * 3.2 * f, py = 4.7 - f; b.quad([px - 0.1, py, pz], [px, py - 0.24, pz], [px + 0.1, py, pz], [px, py, pz], L.RUBBER, q % 2 ? [0.7, 0.02, 0.02] : [0.7, 0.5, 0.25]); b.quad([px + 0.1, py, pz], [px, py - 0.24, pz], [px - 0.1, py, pz], [px, py, pz], L.RUBBER, q % 2 ? [0.7, 0.02, 0.02] : [0.7, 0.5, 0.25]); } } }
    b.place(50.1, 0, 41, 0); b.box(0, 0.55, 0, 1.4, 1.1, 1.2, L.CIRCUS, [1, 0.8, 0.8]); b.box(0, 2.3, 0, 1.6, 0.25, 1.4, L.CIRCUS, [1.2, 0.4, 0.4]); for (const x of [-0.65, 0.65]) for (const z of [-0.55, 0.55]) b.box(x, 1.65, z, 0.07, 1.1, 0.07, L.PLANKS, W1); this.solid(49.3, 40.3, 50.9, 41.7, 2); s.board('TICKETS', 50.1, 2.3, 40.29, PI, 1.1, '#ffb040', 1);
    for (const [x, z, c] of [[61.8, 40.6, [0.8, 0.02, 0.02]], [62.1, 41.0, [0.6, 0.3, 0.03]], [61.6, 41.2, [0.5, 0.01, 0.02]], [49.8, 29.2, [0.8, 0.02, 0.02]]]) { b.place(x, 0, z); const y = 1.7 + (x * 7 % 1) * 0.6; b.sphere(0, y, 0, 0.17, L.RUBBER, c, {}, 12, 1.2); b.tube([0, y - 0.2, 0], [0.05, 0, 0.05], 0.004, L.RUBBER, [0.4, 0.4, 0.4], { caps: false }, 3); }
    s.scrawl('HE PLAYS IT BACK', 49.03, 2.1, 31.3, H, 2, 0, '#1b0202'); s.scrawl('RUN WHEN THE\nMUSIC STOPS', 62.97, 2.1, 38.6, -H, 2, 0, '#1b0202');
    // drain
    b.place(); for (const z of [7.35, 17.65]) P.pipeRun(b, 4, 3.4, z, 21, z, 0.13); for (const x of [6.5, 15.5]) b.tube([x, 0, 7.3], [x, 3.4, 7.3], 0.11, L.RUST, W1, {}, 9);
    for (const [x, z] of [[19.5, 8.5], [5.5, 16.6]]) { b.place(x, 0.05, z, 0.5); P.barrel(b, [0.1, 0.3, 0.05]); this.solid(x - 0.3, z - 0.3, x + 0.3, z + 0.3, 0.9, false); }
    [[8.2, 7.04, 0], [17.6, 7.04, 0], [16.8, 17.96, PI], [7.2, 17.96, PI]].forEach(([x, z, r], i) => s.custom('digit' + i, 160, 224, (c) => { c.textAlign = 'center'; c.fillStyle = '#e8fff0'; c.font = 'bold 150px "Courier New", monospace'; c.fillText(this.code[i], 80, 140); c.font = 'bold 44px "Courier New", monospace'; c.fillText(['I', 'II', 'III', 'IIII'][i], 80, 200); }, x, 1.7, z, r, 0.75, 1.05, -1));
    s.scrawl("WHEN ITS EYES OPEN\nDON'T MOVE", 20.97, 1.8, 10.4, -H, 2.4, 0.15, '#c02216'); s.scrawl('it counts in order: I II III IIII\nlight shows what red hides', 4.03, 1.75, 13.4, H, 2.6, 0, '#7a1009');
    // source: arteries of pipe feeding the machine
    b.place(); for (const [x0, z0, x1, z1] of [[28.4, 11, 34, 9.5], [44.6, 11, 39, 9.5], [42.2, 4.5, 39.2, 6]]) { b.tube([x0, 1.25, z0], [x0, 0.16, z0], 0.13, L.RUST, W1, {}, 10); b.tube([x0, 0.16, z0], [x1, 0.16, z1], 0.13, L.RUST, W1, {}, 10); b.sphere(x0, 0.16, z0, 0.17, L.RUST, W1, {}, 10); b.tube([x1, 0.16, z1], [x1, 2.2, z1 - 0.4], 0.13, L.GOO, [2, 1, 1], {}, 10); }
    for (const [x, z] of [[30, 5.2], [43.4, 13.6], [29.4, 13.8]]) { b.place(x, 0, z, x); P.barrel(b); this.solid(x - 0.3, z - 0.3, x + 0.3, z + 0.3, 0.9, false); }
    this.solid(34.2, 4, 38.8, 10.2, 4);
    // lift car
    b.place(34, 0, 65); for (const x of [-0.97, 0.97]) for (const y of [0.95, 1.02]) b.tube([x * 0.96, y, -0.6], [x * 0.96, y, 0.9], 0.018, L.PAINT, [0.5, 0.45, 0.35], {}, 6);
  }

  clutter(b, s) { // seeded dressing for the halls
    const R = this.R, faces = hallFaces(this.map); this.sites = pickSites(this.map, faces, R);
    for (let k = faces.length - 1; k > 0; k--) { const q = (R() * (k + 1)) | 0; [faces[k], faces[q]] = [faces[q], faces[k]]; }
    // walls kept free for things you can use; the first of each kind is close to the lift
    const used = [], S = (this.slots = { loose: [], racks: [[31, 60.35, Math.PI / 2]], radios: [], phones: [], lockers: [] }), pick = (n, gap, [px, pz], deep, f) => {
      const near = [...faces].sort((a, b) => Math.hypot(a[0] - px, a[1] - pz) - Math.hypot(b[0] - px, b[1] - pz)), mine = []; for (const c of [...near.slice(0, 40), ...faces]) { if (mine.length >= n) break; if (!faces.includes(c) || mine.some((q) => Math.hypot(q[0] - c[0], q[1] - c[1]) < gap) || used.some((q) => Math.hypot(q[0] - c[0], q[1] - c[1]) < 2.2) || depthOf(this.map, ...c) < deep) continue; mine.push(c); used.push(c); for (let k = faces.length - 1; k >= 0; k--) if (faces[k][2] === c[2] && Math.hypot(faces[k][0] - c[0], faces[k][1] - c[1]) < 1.2) faces.splice(k, 1); f(...c); }
    };
    pick(7, 9, [33, 50], 2, (x, z, r) => { S.lockers.push([x, z, r]); b.place(x, 0, z, r); hideLocker(b); const c = Math.abs(Math.cos(r)) > 0.5, n = Math.sin(r) + Math.cos(r); this.solid(...(c ? [x - 0.34, Math.min(z, z + 0.58 * n), x + 0.34, Math.max(z, z + 0.58 * n)] : [Math.min(x, x + 0.58 * n), z - 0.34, Math.max(x, x + 0.58 * n), z + 0.34]), 2.02, false); });
    pick(3, 13, [33, 55], 1, (x, z, r) => S.phones.push([x, z, r]));
    pick(9, 8, [33, 44], 1, (x, z, r) => S.racks.push([x + Math.sin(r) * 0.075, z + Math.cos(r) * 0.075, r])); S.racks[0][0] += 0.075;
    pick(5, 12, [33, 40], 2, (x, z, r) => { const X = x + Math.sin(r) * 0.32, Z = z + Math.cos(r) * 0.32; b.place(X, 0, Z, r); P.crate(b, 0.52); this.solid(X - 0.27, Z - 0.27, X + 0.27, Z + 0.27, 0.53, false); S.radios.push([X, 0.53, Z, r]); });
    pick(13, 5, [32, 48], 1, (x, z, r) => { for (let k = 0, n = 1 + ((R() * 2.4) | 0); k < n; k++) { const o = (k - (n - 1) / 2) * 0.2 + (R() - 0.5) * 0.08, d = 0.1 + R() * 0.14, can = R() < 0.4; S.loose.push([can ? 'can' : 'bottle', x + Math.sin(r) * d + Math.cos(r) * o, can ? 0.058 : 0.112, z + Math.cos(r) * d - Math.sin(r) * o, R() * 6]); } });
    S.loose.push(['bottle', 31.62, 0.872, 61.95, 0], ['bottle', 31.4, 0.872, 62.08, 2], ['can', 31.6, 0.818, 60.98, 1], ['bottle', 35.6, 0.872, 31.4, 1], ['can', 35.45, 0.818, 31.95, 4]);
    b.place(); for (const [x, z, r] of S.racks) { b.place(x, 1.0, z, r); b.box(0, 0, -0.068, 0.11, 0.05, 0.016, L.RUST, [0.7, 0.7, 0.7], { goo: 0 }); b.quad([-0.09, 0.42, -0.072], [0.09, 0.42, -0.072], [0.09, 0.62, -0.072], [-0.09, 0.62, -0.072], L.PAINT, [0.5, 0.02, 0.015], { goo: 0 }); }
    const at = (d) => { const [x, z, r] = faces.pop() || [2, 1, 0]; return [x + Math.sin(r) * d, z + Math.cos(r) * d, r]; };
    const LINES = ["DON'T LOOK BEHIND", 'IT WEARS US', 'FOLLOW THE PULSE', 'I SAW MYSELF\nSTANDING THERE', 'IT IS NOT\nA PERSON', 'NO EXIT', 'IT LEARNED\nMY FACE', 'WHO IS\nBREATHING', 'the walls are wet', 'COUNT THE PEOPLE\nTHEN COUNT AGAIN', 'burn it with light', 'IT COMES\nTO NOISE', 'the cold stops it', 'IT DRIPS UPWARD', 'KEEP MOVING', 'he was here\nhe was here\nhe was here'];
    for (const t of LINES) { const [x, z, r] = at(0.03); s.scrawl(t, x, 1.45 + R() * 0.4, z, r, 1.3 + R() * 0.5, 0, R() < 0.5 ? '#5f0805' : '#140506', (R() - 0.5) * 0.16); }
    for (let k = 0; k < 46; k++) { const [x, z, r] = at(0.025); const n = 1 + ((R() * 4) | 0); for (let q = 0; q < n; q++) { const o = (q - n / 2) * 0.27 + R() * 0.1; s.hand(x + Math.cos(r) * o, 0.7 + R() * 1.4, z - Math.sin(r) * o, r, 0.2 + R() * 0.06, (R() - 0.5) * 1.1); } }
    const small = (n, f, r) => { for (let k = 0; k < n; k++) { const [x, z, a] = at(r + 0.06); b.place(x, 0, z, a + (R() - 0.5) * 0.5); f(b); this.solid(x - r, z - r, x + r, z + r, 0.8, false); } };
    small(14, (q) => { if (R() < 0.4) q.m.multiply(new THREE.Matrix4().makeTranslation(0, 0.205, 0.3)).multiply(new THREE.Matrix4().makeRotationX(-Math.PI / 2)); P.chair(q); }, 0.24); small(10, (q) => P.crate(q, 0.45 + R() * 0.2), 0.3); small(9, (q) => P.locker(q, [0.1, 0.11, 0.1], R() * 0.9), 0.25); small(6, (q) => P.barrel(q), 0.3); small(5, (q) => P.wetFloor(q), 0.2); small(6, (q) => { P.crate(q, 0.5); q.m.multiply(new THREE.Matrix4().makeTranslation(0, 0.52, 0)); P.crt(q, 0.8); }, 0.27);
    for (let k = 0; k < 26; k++) { const [x, z, r] = at(0.16); const c = Math.cos(r), q = Math.sin(r); b.place(); P.pipeRun(b, x - c, 2.5, z + q, x + c, z - q, 0.045); if (R() < 0.5) b.tube([x, 0, z], [x, 2.5, z], 0.04, L.RUST, W1, {}, 7); }
    this.faces = faces;
  }
}

function push(p, r, x0, z0, x1, z1) {
  const cx = Math.max(x0, Math.min(p.x, x1)), cz = Math.max(z0, Math.min(p.z, z1)); let dx = p.x - cx, dz = p.z - cz; const d2 = dx * dx + dz * dz;
  if (d2 >= r * r) return false;
  if (d2 > 1e-8) { const d = Math.sqrt(d2); p.x = cx + (dx / d) * r; p.z = cz + (dz / d) * r; return true; }
  const a = p.x - x0, b = x1 - p.x, c = p.z - z0, d = z1 - p.z, m = Math.min(a, b, c, d); // centre is inside: leave by the nearest side
  if (m === a) p.x = x0 - r; else if (m === b) p.x = x1 + r; else if (m === c) p.z = z0 - r; else p.z = z1 + r; return true;
}
export { bfs, cellCenter, CELLS };
