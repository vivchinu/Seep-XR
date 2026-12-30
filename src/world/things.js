import * as THREE from 'three';
import { Builder, L } from './builder.js';
import { shared, LIGHT_CORE, NO_SHADOW } from '../core/gl.js';
import { idx, lineOfSight } from './map.js';

const V3 = THREE.Vector3, v = new V3(), w = new V3(), n = new V3(), q = new THREE.Quaternion(), UP = new V3(0, 1, 0), NG = { goo: 0 }, { random, hypot, min, max, sin, cos, abs, PI } = Math;
export const SPRAY = 4.5, HIDE = 24; // seconds of cold in one extinguisher, and how long a locker stays a good idea
const TIPS = ['it goes where the noise is\nthrow something. turn on a radio', 'cold makes it hard\ntake a red bottle off the wall. then break it', 'flash it and its chest opens\nburn the heart'];

// each shape is built once, standing up, with its middle at the origin (the extinguisher hangs from its handle)
const SHAPES = {
  bottle(b) { const G = [0.03, 0.075, 0.03]; b.tube([0, -0.11, 0], [0, 0.03, 0], 0.034, L.RUBBER, G, NG, 12); b.tube([0, 0.03, 0], [0, 0.068, 0], 0.034, L.RUBBER, G, { caps: false, goo: 0 }, 12, 0.013); b.tube([0, 0.068, 0], [0, 0.115, 0], 0.013, L.RUBBER, G, NG, 10); b.tube([0, 0.103, 0], [0, 0.118, 0], 0.0155, L.PAINT, [0.4, 0.3, 0.1], NG, 10); b.tube([0, -0.075, 0], [0, 0.0, 0], 0.0346, L.PAINT, [0.5, 0.44, 0.3], { caps: false, goo: 0 }, 12); },
  can(b) { b.tube([0, -0.056, 0], [0, 0.056, 0], 0.036, L.RUST, [1, 1, 1], NG, 12); b.tube([0, -0.042, 0], [0, 0.042, 0], 0.0366, L.PAINT, [0.45, 0.05, 0.03], { caps: false, goo: 0 }, 12); for (const y of [-0.055, 0.055]) b.tube([0, y - 0.003, 0], [0, y + 0.003, 0], 0.038, L.RUST, [1.3, 1.3, 1.3], NG, 12); },
  tank(b) { const R = [0.46, 0.022, 0.017], K = [0.02, 0.02, 0.02]; b.tube([0, -0.5, 0], [0, -0.13, 0], 0.062, L.PAINT, R, NG, 14); b.tube([0, -0.13, 0], [0, -0.075, 0], 0.062, L.PAINT, R, { caps: false, goo: 0 }, 14, 0.024); b.tube([0, -0.075, 0], [0, -0.03, 0], 0.021, L.RUST, [0.8, 0.8, 0.8], NG, 8); b.box(0, 0.0, 0.01, 0.022, 0.014, 0.15, L.PAINT, K, NG); b.box(0, -0.026, 0.02, 0.018, 0.01, 0.12, L.RUST, [0.7, 0.7, 0.7], NG); b.quad([-0.042, -0.39, 0.0625], [0.042, -0.39, 0.0625], [0.042, -0.21, 0.0625], [-0.042, -0.21, 0.0625], L.PAINT, [0.62, 0.58, 0.47], NG); b.tube([0, -0.045, -0.015], [0, -0.035, -0.075], 0.011, L.RUBBER, K, NG, 8); b.tube([0, -0.035, -0.075], [0, -0.03, -0.185], 0.013, L.RUBBER, K, { goo: 0 }, 12, 0.034); },
  radio(b) { b.box(0, 0.1, 0, 0.34, 0.2, 0.13, L.RUBBER, [0.16, 0.035, 0.025], NG); b.box(-0.07, 0.1, 0.067, 0.17, 0.15, 0.006, L.RUST, [0.45, 0.45, 0.45], NG); for (let k = 0; k < 8; k++) b.box(-0.07, 0.037 + k * 0.018, 0.0715, 0.155, 0.006, 0.003, L.RUBBER, [0.01, 0.01, 0.01], NG); for (const y of [0.055, 0.1]) b.tube([0.1, y, 0.064], [0.1, y, 0.082], 0.016, L.RUBBER, [0.5, 0.45, 0.35], NG, 12); b.tube([0.13, 0.2, -0.03], [0.24, 0.52, -0.05], 0.003, L.RUST, [1, 1, 1], NG, 5); b.box(0, 0.225, 0, 0.2, 0.014, 0.02, L.RUBBER, [0.03, 0.03, 0.03], NG); for (const x of [-0.1, 0.1]) b.box(x, 0.21, 0, 0.014, 0.03, 0.02, L.RUBBER, [0.03, 0.03, 0.03], NG); },
  dial(b) { b.quad([0.06, 0.135, 0.0665], [0.15, 0.135, 0.0665], [0.15, 0.175, 0.0665], [0.06, 0.175, 0.0665], L.LAMP, [1, 0.55, 0.16], { em: 5, goo: 0, fit: 1 }); },
  phone(b) { const C = [0.055, 0.052, 0.05]; b.box(0, 0, 0.045, 0.2, 0.29, 0.09, L.RUBBER, C, NG); b.box(0, 0.02, 0.092, 0.15, 0.2, 0.012, L.RUST, [0.6, 0.6, 0.6], NG); for (let k = 0; k < 12; k++) b.box(0.012 + ((k % 3) - 1) * 0.036 + 0.02, 0.05 - ((k / 3) | 0) * 0.034, 0.1, 0.024, 0.022, 0.008, L.RUBBER, [0.5, 0.47, 0.4], NG); b.box(-0.075, 0.12, 0.1, 0.05, 0.02, 0.03, L.RUBBER, C, NG); let p = [-0.075, -0.13, 0.08]; for (const e of [[-0.09, -0.3, 0.07], [-0.04, -0.4, 0.06], [0.0, -0.28, 0.05]]) { b.tube(p, e, 0.005, L.RUBBER, [0.02, 0.02, 0.02], NG, 5); p = e; } },
  handset(b) { const C = [0.05, 0.047, 0.045]; b.box(0, 0, 0, 0.03, 0.17, 0.026, L.RUBBER, C, NG); for (const y of [-0.085, 0.085]) b.tube([0, y, -0.03], [0, y, 0.012], 0.029, L.RUBBER, C, NG, 12); },
  door(b) { // hinged on its left edge; slats at eye height
    const C = [0.17, 0.2, 0.17], W = 0.62, O = NG; b.box(W / 2, 0.68, 0, W, 1.32, 0.018, L.PAINT, C, O); b.box(W / 2, 1.95, 0, W, 0.09, 0.018, L.PAINT, C, O); for (const x of [0.03, W - 0.03]) b.box(x, 1.62, 0, 0.06, 0.6, 0.018, L.PAINT, C, O); for (let k = 0; k < 11; k++) b.quad([0.055, 1.352 + k * 0.052, 0.012], [W - 0.055, 1.352 + k * 0.052, 0.012], [W - 0.055, 1.38 + k * 0.052, -0.012], [0.055, 1.38 + k * 0.052, -0.012], L.PAINT, C, O); for (let k = 0; k < 11; k++) b.quad([W - 0.055, 1.352 + k * 0.052, 0.011], [0.055, 1.352 + k * 0.052, 0.011], [0.055, 1.38 + k * 0.052, -0.013], [W - 0.055, 1.38 + k * 0.052, -0.013], L.PAINT, C, O);
    b.box(W - 0.07, 1.05, 0.02, 0.022, 0.16, 0.03, L.RUST, [1, 1, 1], O); b.box(W / 2, 1.19, 0.0105, 0.16, 0.05, 0.003, L.PAINT, [0.55, 0.5, 0.38], O);
  },
};
/** The locker without its door. The level draws it into the wall geometry. */
export function hideLocker(b) { const C = [0.14, 0.165, 0.14], D = [0.03, 0.035, 0.03], W = 0.33, H = 2.02, Z = 0.58; b.quad([W, 0, 0.012], [-W, 0, 0.012], [-W, H, 0.012], [W, H, 0.012], L.PAINT, D, NG); b.quad([-W, 0, 0.012], [W, 0, 0.012], [W, H, 0.012], [-W, H, 0.012], L.PAINT, D, NG); for (const s of [-1, 1]) b.box(s * W, H / 2, Z / 2, 0.02, H, Z, L.PAINT, C, NG); b.box(0, H, Z / 2, W * 2 + 0.02, 0.02, Z, L.PAINT, C, NG); b.box(0, 0.03, Z / 2, W * 2, 0.06, Z, L.PAINT, D, NG); b.box(0, 1.86, 0.05, W * 2 - 0.04, 0.012, 0.09, L.RUST, [0.6, 0.6, 0.6], NG); }

const KIND = {
  bottle: { half: 0.112, r: 0.036, item: 0.12, label: 'TAKE THE BOTTLE', grip: [0, 0.035, -0.012], breaks: true, noise: 5.5 },
  can: { half: 0.058, r: 0.037, item: 0.12, label: 'TAKE THE CAN', grip: [0, 0.02, -0.012], noise: 4 },
  tank: { half: 0.5, r: 0.063, item: 0.17, label: 'TAKE THE EXTINGUISHER', grip: [0, 0.03, -0.03], noise: 5 },
};

/** Everything loose in the level: what you can pick up, throw, spray, switch on, answer or hide in. */
export class Things {
  constructor(g) {
    this.g = g; this.mat = g.level.material; this.geo = {}; this.list = []; this.carry = null; this.radios = []; this.phones = []; this.lockers = []; this.tip = 0; this.hist = []; this.ringT = 0; this.warm = 0; const S = g.level.slots;
    for (const [kind, x, y, z, a] of S.loose) this.put(kind, x, y, z, a);
    for (const [x, z, r] of S.racks) this.put('tank', x, 1.25, z, r);
    for (const [x, y, z, r] of S.radios) this.addRadio(x, y, z, r);
    for (const [x, z, r] of S.phones) this.addPhone(x, z, r);
    for (const [x, z, r] of S.lockers) this.addLocker(x, z, r);
    this.smash = g.interact.add({ pos: new V3(0, -9, 0), r: 0.26, label: 'SMASH IT', on: () => !!this.solid, act: () => { const b = this.solid; if (b) { g.player.hands[0].recoil(-1.4); g.seep.strike(b); } } });
    this.makeCloud();
  }
  mesh(shape) { if (!this.geo[shape]) { const b = new Builder(); b.place(); SHAPES[shape](b); this.geo[shape] = b.mesh(this.mat).geometry; } const m = new THREE.Mesh(this.geo[shape], this.mat); this.g.scene.add(m); return m; }

  // ---- loose objects ----
  put(kind, x, y, z, a = 0) {
    const k = KIND[kind], m = this.mesh(kind), o = { kind, k, m, state: 'rest', pos: m.position, v: new V3(), spin: new V3(), charge: 1, item: new V3(), thrown: false, home: [x, y, z, a] }; m.position.set(x, y, z); m.quaternion.setFromAxisAngle(UP, a); this.list.push(o); this.touch(o);
    this.g.interact.add({ pos: o.item, r: k.item, kind: 'grab', label: () => (kind === 'tank' && o.charge <= 0 ? 'TAKE THE EMPTY EXTINGUISHER' : k.label), on: () => o.state === 'rest' && !this.carry && !this.g.player.hiding && !this.g.player.held, act: () => this.take(o) }); return o;
  }
  touch(o) { o.item.copy(o.pos); if (o.kind === 'tank') { o.item.add(v.set(0, -0.12, 0).applyQuaternion(o.m.quaternion)); } }
  take(o) { this.carry = o; o.state = 'held'; o.thrown = false; this.hist.length = 0; this.g.audio.play(o.kind === 'bottle' ? 'clink' : 'clank', { pos: o.pos, vol: 0.35, rate: 1.3 }); this.g.input.haptic(0, 0.5, 60); this.hint = 6; }
  /** Lets go. Moving fast when you let go is a throw. */
  release(vel, thrown) { const o = this.carry; if (!o) return; this.carry = null; o.state = 'fly'; o.v.copy(vel); o.thrown = thrown; o.quiet = false; o.spin.set(random() - 0.5, random() - 0.5, random() - 0.5).multiplyScalar(thrown ? 16 : 3); this.hiss?.vol(0); if (thrown) this.g.audio.play('shake', { pos: o.pos, vol: 0.4, rate: 0.6 }); }
  drop() { if (this.carry) this.release(v.set(0, 0, 0), false); }
  setDown() { const o = this.carry, p = this.g.player, f = hypot(p.fwd.x, p.fwd.z) || 1, at = { x: p.head.x + (p.fwd.x / f) * 0.55, z: p.head.z + (p.fwd.z / f) * 0.55 }; this.g.level.collide(at, 0.1); this.carry = null; o.state = 'rest'; o.pos.set(at.x, o.k.half, at.z); o.m.quaternion.setFromAxisAngle(UP, random() * 6); this.touch(o); this.hiss?.vol(0); this.g.audio.play(o.kind === 'bottle' ? 'clink' : 'clank', { pos: o.pos, vol: 0.3 }); }
  wall(x, y, z) { const L = this.g.level, m = L.map, k = idx(x | 0, z | 0); if (!m.open[k] || (L.gateShut && m.gateTiles.includes(k))) return true; for (const b of L.boxes) if (y < b.h && x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1) return true; return false; }
  fly(o, dt) {
    const g = this.g, p = o.pos, steps = max(1, Math.ceil((o.v.length() * dt) / 0.07)), h = dt / steps, r = o.k.r; q.setFromAxisAngle(n.copy(o.spin).normalize(), o.spin.length() * dt); o.m.quaternion.premultiply(q);
    for (let s = 0; s < steps && o.state === 'fly'; s++) {
      o.v.y -= 9.8 * h; let hit = 0; const sp = o.v.length(), nx = p.x + o.v.x * h, ny = p.y + o.v.y * h, nz = p.z + o.v.z * h, top = (g.level.map.ceil[idx(p.x | 0, p.z | 0)] || 2.6) - r;
      if (this.wall(nx, p.y, p.z)) { o.v.x *= -0.35; hit = 1; } else p.x = nx; if (this.wall(p.x, p.y, nz)) { o.v.z *= -0.35; hit = 1; } else p.z = nz;
      if (ny < r) { p.y = r; hit = 1; o.v.y = abs(o.v.y) > 0.9 ? -o.v.y * 0.32 : 0; o.v.x *= 0.62; o.v.z *= 0.62; o.spin.multiplyScalar(0.5); } else if (ny > top) { o.v.y = -abs(o.v.y) * 0.3; hit = 1; } else if (this.wall(p.x, ny, p.z)) { o.v.y = abs(o.v.y) > 0.9 ? -o.v.y * 0.3 : 0; o.v.x *= 0.6; o.v.z *= 0.6; hit = 1; if (!o.v.y) return this.land(o); } else p.y = ny;
      if (o.thrown && sp > 2) for (const b of g.seep.bodies) if (!b.gone && b.p.melt < 0.6 && hypot(b.x - p.x, b.z - p.z) < 0.36 * b.p.scale && p.y < 1.95 * b.p.scale) { g.seep.strike(b); o.quiet = true; if (o.k.breaks) return this.shatter(o); o.v.multiplyScalar(-0.2); hit = 0; break; }
      if (hit) { if (o.k.breaks && o.thrown && sp > 3) return this.shatter(o); if (sp > 1) g.audio.play(o.kind === 'bottle' ? 'clink' : 'clank', { pos: p, vol: min(1, 0.12 + sp * 0.11) * (o.thrown ? 1 : 0.5), rate: o.kind === 'tank' ? 0.6 : 1.1, vary: 0.2 }); if (o.thrown && !o.quiet && sp > 2.5) { o.quiet = true; g.seep.noise(p.x, p.z); } if (p.y <= r + 0.001 && o.v.length() < 0.7) return this.land(o); }
    }
  }
  land(o) { o.state = 'rest'; o.v.set(0, 0, 0); v.set(0, 1, 0).applyQuaternion(o.m.quaternion); v.y = 0; if (v.lengthSq() < 1e-4) v.set(1, 0, 0); q.setFromUnitVectors(UP, v.normalize()); o.m.quaternion.copy(q); if (o.kind === 'tank') o.pos.addScaledVector(v, 0.28); this.touch(o); }
  shatter(o) { const g = this.g, p = o.pos; o.state = 'gone'; o.m.visible = false; g.audio.play('smash', { pos: p, vol: 1.3, ref: 2.4 }); g.fx.spray(p.x, p.y, p.z, 22, [0.25, 0.4, 0.5]); if (!o.quiet) g.seep.noise(p.x, p.z); }

  // ---- fixed things ----
  addRadio(x, y, z, r) {
    const g = this.g, m = this.mesh('radio'), d = this.mesh('dial'), o = { x, y, z, m, d, on: 0, rest: 0, item: new V3(x + sin(r) * 0.08, y + 0.1, z + cos(r) * 0.08) }; for (const e of [m, d]) { e.position.set(x, y, z); e.rotation.y = r; } this.radios.push(o);
    g.interact.add({ pos: o.item, r: 0.13, label: () => (o.on > 0 ? 'TURN OFF THE RADIO' : 'TURN ON THE RADIO'), on: () => o.rest <= 0 && !g.player.hiding, act: () => { g.audio.play('click', { pos: o.item, vol: 0.7 }); if (o.on > 0) this.hush(o, 1.5); else { o.on = 22; o.loop ||= g.audio.loop('waltz', { pos: { x, y: y + 0.1, z }, vol: 0, ref: 1.8, wet: 0.7 }); o.t = 0.8; } } });
  }
  hush(o, rest) { o.on = 0; o.rest = rest; const B = this.g.seep.bait; if (B?.music && hypot(B.x - o.x, B.z - o.z) < 0.5) B.t = min(B.t, 0.6); }
  addPhone(x, z, r) {
    const g = this.g, m = this.mesh('phone'), h = this.mesh('handset'), P = new V3(x, 1.42, z); m.position.copy(P); m.rotation.y = r; const o = { P, r, h, state: 'wait', t: 0, item: P.clone().add(v.set(sin(r) * 0.12, 0, cos(r) * 0.12)) }; h.rotation.y = r; this.hook(o, 0); this.phones.push(o);
    g.interact.add({ pos: o.item, r: 0.14, label: 'ANSWER IT', on: () => o.state === 'ring', act: () => { o.state = 'talk'; o.t = 0; g.audio.play('click', { pos: P, vol: 0.8 }); g.audio.play('whisper', { pos: P, vol: 1.5, ref: 0.9, rate: 0.8 }); g.audio.play('whisper', { pos: P, vol: 1.2, ref: 0.9, rate: 1.1, delay: 1.7 }); g.say('"' + TIPS[this.tip % TIPS.length].replace('\n', '"\n"') + '"', 5.5, { sub: 1 }); this.tip++; } });
  }
  hook(o, off) { o.h.position.copy(o.P).add(v.set(-0.075, off ? -0.42 : 0.04, off ? 0.06 : 0.125).applyAxisAngle(UP, o.r)); o.h.rotation.z = off ? PI - 0.2 : 0; }

  // ---- lockers ----
  addLocker(x, z, r) {
    const g = this.g, m = this.mesh('door'), s = sin(r), c = cos(r), at = (a, y, d) => new V3(x + c * a + s * d, y, z - s * a + c * d), o = { x, z, r, m, k: 0, want: 0, item: at(0.24, 1.05, 0.62), inside: { x: x + s * 0.27, z: z + c * 0.27 }, front: { x: x + s * 1.0, z: z + c * 1.0 } }; m.position.copy(at(-0.31, 0, 0.585)); m.rotation.y = r; this.lockers.push(o);
    g.interact.add({ pos: o.item, r: 0.12, label: () => (g.player.hiding ? 'GET OUT' : 'HIDE'), on: () => !this.move && !this.carry && !g.player.held && (g.player.hiding === o || (!g.player.hiding && g.active)), act: () => (g.player.hiding ? this.leave() : this.enter(o)) });
  }
  enter(o) { const g = this.g, s = g.seep; this.move = { o, t: 0, into: true }; o.want = 1; g.audio.play('creak', { pos: o.item, vol: 1, rate: 1.4 }); g.fx.fade(1, 6); if (s.hunting && !s.lead.gone && s.lead.ice <= 0 && s.lead.dist() < 9 && lineOfSight(g.level.map, s.lead.x, s.lead.z, g.player.head.x, g.player.head.z)) s.saw = true; }
  leave() { const o = this.g.player.hiding; if (!o || this.move) return; this.move = { o, t: 0, into: false }; o.want = 1; this.g.audio.play('creak', { pos: o.item, vol: 1, rate: 1.2 }); this.g.fx.fade(1, 6); }
  shift() {
    const g = this.g, p = g.player, { o, into } = this.move; if (into) { p.teleport(o.inside.x, o.inside.z, o.r + PI); p.hiding = o; p.speed = 0; this.lampWas = p.lamp; p.lamp = false; this.warm = 0; g.say(g.seep.saw ? 'IT SAW YOU GET IN' : g.input.xr ? 'HIDDEN. KEEP THE TORCH OFF\npush the left stick forward to get out' : 'HIDDEN. KEEP THE TORCH OFF\npress E to get out', 3.4, { sub: 1 }); } else this.out(o); g.audio.play('clunk', { pos: o.item, vol: 0.7, rate: 1.3 }); g.fx.fade(0, 4);
  }
  out(o) { const p = this.g.player, yaw = Math.atan2(-p.fwd.x, -p.fwd.z); p.hiding = null; p.teleport(o.front.x, o.front.z, yaw); if (this.lampWas) p.lamp = true; this.g.seep.saw = false; }
  /** Dragged out, or dead. */
  eject() { this.move = null; const o = this.g.player.hiding; if (!o) return; o.k = 1; o.want = 0; this.g.audio.play('clunk', { pos: o.item, vol: 1.6, rate: 0.7 }); this.out(o); }

  /** The line at the foot of the viewfinder while you hold something. */
  status() { const o = this.carry, xr = this.g.input.xr; if (!o) return ''; if (o.kind === 'tank') return o.charge > 0 ? `${xr ? 'LEFT TRIGGER' : 'RIGHT CLICK'}: SPRAY  ${Math.ceil(o.charge * 100)}%` : xr ? 'EMPTY. THROW IT' : 'EMPTY. RIGHT CLICK: THROW'; return this.hint > 0 ? (xr ? 'SWING AND LET GO TO THROW' : 'RIGHT CLICK: THROW   E: PUT DOWN') : ''; }
  reset() { this.eject(); if (this.carry) { this.carry.state = 'rest'; this.carry = null; } this.hiss?.vol(0); for (const o of this.list) if (o.state !== 'rest' || o.pos.y < 0) { const [x, y, z, a] = o.home; o.state = 'rest'; o.m.visible = true; o.pos.set(x, y, z); o.m.quaternion.setFromAxisAngle(UP, a); this.touch(o); } for (const r of this.radios) if (r.on > 0) this.hush(r, 1); }

  update(dt) {
    const g = this.g, I = g.input, p = g.player, H = I.hands[0], head = p.head, rig = g.rig.position; this.hint = max(0, (this.hint || 0) - dt);
    // the frozen thing you are close enough to hit
    this.solid = null; for (const b of g.seep.bodies) if (!b.gone && b.ice > 0 && b.dist() < 2.2) { this.solid = b; this.smash.pos.set(b.x + (head.x - b.x) * 0.12, 1.25 * b.p.scale, b.z + (head.z - b.z) * 0.12); if (I.xr) for (const h of I.hands) if (h.on && h.vel > 1.4 && hypot(h.tip.x - b.x, h.tip.z - b.z) < 0.4 && h.tip.y < 1.9) { I.haptic(h.i, 1, 200); g.seep.strike(b); break; } }
    const o = this.carry; if (o) {
      const R = p.hands[0]; o.m.quaternion.copy(R.quat); if (I.xr) { w.set(0, 0, -1).applyQuaternion(H.quat); q.setFromUnitVectors(w, H.aim); o.m.quaternion.premultiply(q); } else if (o.kind === 'tank') { q.setFromUnitVectors(w.set(0, 0, -1).applyQuaternion(o.m.quaternion), H.aim); o.m.quaternion.premultiply(q); } o.pos.set(...o.k.grip).applyQuaternion(o.m.quaternion).add(R.pos); o.m.visible = true;
      this.hist.push([g.time, H.pos.x - rig.x, H.pos.y - rig.y, H.pos.z - rig.z]); while (this.hist.length > 2 && g.time - this.hist[0][0] > 0.09) this.hist.shift();
      const spray = o.kind === 'tank' && I.alt && o.charge > 0 && !p.held; if (spray) { o.charge = max(0, o.charge - dt / SPRAY); w.set(0, -0.03, -0.2).applyQuaternion(o.m.quaternion).add(o.pos); this.puff(w, H.aim, dt); g.seep.chill(w, H.aim, dt); this.nip = (this.nip || 0) - dt; if (this.nip <= 0) { this.nip = 0.3; g.walls.chill(w, H.aim); } I.haptic(0, 0.35, 30); if (o.charge <= 0) g.audio.play('click', { vol: 0.6, rate: 0.6 }); } this.hiss ||= g.audio.ready ? g.audio.loop('hiss', { vol: 0, wet: 0.3 }) : null; this.hiss?.vol(spray ? 0.75 : 0, 0.03);
      if (I.xr) { if (H.grip < 0.4 && !p.held) { const a = this.hist[0], b = this.hist[this.hist.length - 1], t = max(0.02, b[0] - a[0]); v.set(b[1] - a[1], b[2] - a[2], b[3] - a[3]).multiplyScalar(1 / t); const s = v.length(); this.release(v.multiplyScalar(s > 1.1 ? min(2.2, 11 / s) : 1), s > 1.1); } }
      else if (I.altDown && (o.kind !== 'tank' || o.charge <= 0) && !p.held) { v.copy(p.fwd).multiplyScalar(o.kind === 'tank' ? 7 : 9.5); v.y += 1.8; o.pos.copy(head).addScaledVector(p.fwd, 0.35); o.pos.y -= 0.12; this.release(v, true); p.hands[0].recoil(-2.2); }
      else if (I.useDown && !g.interact.hot && !p.held && !g.cab) this.setDown();
    }
    for (const e of this.list) { if (e.state === 'fly') this.fly(e, min(dt, 0.05)); if (e.state === 'rest' || e.state === 'fly') e.m.visible = hypot(e.pos.x - head.x, e.pos.z - head.z) < 15; }
    // radios play until the batteries give up, and it comes to listen
    for (const r of this.radios) { const near = hypot(r.x - head.x, r.z - head.z) < 18; r.m.visible = near; r.d.visible = near && r.on > 0; r.rest = max(0, r.rest - dt); if (r.on > 0) { r.on -= dt; r.t -= dt; if (r.t <= 0) { r.t = 1; if (!g.seep.bait?.music) g.seep.lure(r.x, r.z, r.on, true); } if (r.on <= 0) this.hush(r, 45); } r.loop?.vol(r.on > 0 ? 0.9 : 0); }
    // a phone only rings when it is quiet, and only for you
    const calm = g.phase === 'explore' && !g.cab && g.threat < 0.3 && !p.safe; let ringing = false; for (const f of this.phones) {
      const d = hypot(f.P.x - head.x, f.P.z - head.z); f.t += dt; if (f.state === 'wait' && calm && d < 8.5 && !ringing) { f.state = 'ring'; f.t = 0; f.beat = 0; } if (f.state === 'ring') { ringing = true; f.beat -= dt; if (f.beat <= 0) { f.beat = 2.6; g.audio.play('ring', { pos: f.P, vol: 1, ref: 1.8 }); } f.h.rotation.z = f.beat > 1.7 ? sin(g.time * 90) * 0.05 : 0; if (d > 16) { f.state = 'wait'; f.h.rotation.z = 0; } else if (f.t > 24) { f.state = 'dead'; f.h.rotation.z = 0; g.seep.noise(f.item.x, f.item.z); } } else if (f.state === 'talk') { this.hook(f, 1); if (f.t > 5) { f.state = 'dead'; g.audio.play('clank', { pos: f.P, vol: 0.4 }); } }
    }
    for (const l of this.lockers) { l.k += (l.want - l.k) * min(1, dt * 9); l.m.rotation.y = l.r - l.k * 1.75; l.m.visible = hypot(l.x - head.x, l.z - head.z) < 24; }
    if (this.move) { const m = this.move; m.t += dt; if (m.t > 0.32 && !m.done) { m.done = true; this.shift(); } if (m.t > 0.42) { m.o.want = 0; this.move = null; } }
    const l = p.hiding; if (l && !this.move) { this.warm += dt; this.push = I.moveY < -0.5 && I.xr ? (this.push || 0) + dt : 0; if (this.push > 0.25 || I.back || (!I.xr && I.useDown && g.interact.hot?.pos !== l.item)) { this.push = 0; this.leave(); } else if (this.warm > HIDE && g.seep.state === 'hidden') { this.warm = 0; g.audio.play('whisper', { pos: { x: l.x, y: 1.7, z: l.z }, vol: 1.6, ref: 0.6 }); g.glitch(0.6); g.say('THIS ONE IS TAKEN', 2.4); this.leave(); } }
    this.drawCloud(dt);
  }

  // ---- the cold itself ----
  makeCloud() {
    const N = (this.N = 72), geo = new THREE.BufferGeometry(); this.cp = new Float32Array(N * 3).fill(-9); this.ca = new Float32Array(N); this.cv = Array.from({ length: N }, () => new V3()); this.ci = 0; this.ce = 0; geo.setAttribute('position', new THREE.BufferAttribute(this.cp, 3)); geo.setAttribute('age', new THREE.BufferAttribute(this.ca, 1));
    this.cloud = new THREE.Points(geo, new THREE.ShaderMaterial({ uniforms: shared(), transparent: true, depthWrite: false,
      vertexShader: `${LIGHT_CORE}${NO_SHADOW} attribute float age; varying vec4 vC; void main(){ vec4 mv=viewMatrix*vec4(position,1.); gl_Position=projectionMatrix*mv; float k=clamp(age,0.,1.); gl_PointSize=age<=0.?0.:clamp((90.+620.*(1.-k))/max(.3,-mv.z),2.,230.); vec3 L=position-uFlPos; float d=length(L), c=smoothstep(uFlCone.x,uFlCone.y,dot(L/max(d,.01),uFlDir)); vC=vec4(pow(vec3(.8,.9,1.)*(bakedLight(position,vec3(0.))*.9+uFlCol*c*.16/(1.+d*d*.12)+.035),vec3(1./2.2)),k*.3); }`,
      fragmentShader: 'precision highp float; varying vec4 vC; void main(){ float d=length(gl_PointCoord-.5)*2.; gl_FragColor=vec4(vC.rgb,vC.a*smoothstep(1.,.1,d)); }' })); this.cloud.frustumCulled = false; this.cloud.visible = false; this.cloud.renderOrder = 5; this.g.scene.add(this.cloud);
  }
  puff(at, dir, dt) { this.ce += dt * 62; while (this.ce > 1) { this.ce--; const i = (this.ci = (this.ci + 1) % this.N); this.cp.set([at.x, at.y, at.z], i * 3); this.ca[i] = 1; this.cv[i].copy(dir).multiplyScalar(5.5 + random() * 2.5).add(v.set(random() - 0.5, random() - 0.5, random() - 0.5).multiplyScalar(1.7)); } }
  drawCloud(dt) { let live = false; for (let i = 0; i < this.N; i++) { if (this.ca[i] <= 0) continue; live = true; this.ca[i] -= dt * 0.95; const u = this.cv[i], k = Math.exp(-dt * 2.6), o = i * 3, P = this.cp; u.multiplyScalar(k); u.y -= dt * 0.7; const x = P[o] + u.x * dt, z = P[o + 2] + u.z * dt; if (this.g.level.map.open[idx(x | 0, z | 0)]) { P[o] = x; P[o + 2] = z; } else u.multiplyScalar(0.2); P[o + 1] = max(0.08, P[o + 1] + u.y * dt); } this.cloud.visible = live; if (live) { this.cloud.geometry.attributes.position.needsUpdate = this.cloud.geometry.attributes.age.needsUpdate = true; } }
}
