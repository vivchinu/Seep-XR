import * as THREE from 'three';
import { Builder, L } from '../world/builder.js';
import { screenPanel } from '../world/signs.js';
import { Z } from '../world/map.js';

const FONT = '"Courier New", monospace';
const build = (g, f, x, y, z, ry = 0) => { const b = new Builder(); b.d.goo = 0; b.place(); f(b); const m = b.mesh(g.level.material); m.position.set(x, y, z); m.rotation.y = ry; g.scene.add(m); return m; };
const at = (x, z, ry) => (a, y, c) => new THREE.Vector3(x + a * Math.cos(ry) + c * Math.sin(ry), y, z - a * Math.sin(ry) + c * Math.cos(ry));
const NG = { goo: 0 };

/** Six breakers, one exact load. Too much and it trips, loudly. */
export class Breakers {
  constructor(g) {
    this.g = g; const x = 21.5, z = 53.96, ry = Math.PI, P = at(x, z, ry); this.pos = P(0, 1.35, 0.1); this.on = Array(6).fill(false); this.done = false; this.trip = 0;
    const R = g.rng; do { this.v = []; while (this.v.length < 6) { const n = 3 + ((R() * 24) | 0); if (!this.v.includes(n)) this.v.push(n); } const pick = [...this.v].sort(() => R() - 0.5).slice(0, 3); this.target = pick.reduce((a, b) => a + b); } while (this.v.includes(this.target));
    build(g, (b) => { b.box(0, 0, 0.05, 1.5, 0.95, 0.1, L.PAINT, [0.16, 0.17, 0.15]); b.box(0, 0, 0.1, 1.38, 0.83, 0.03, L.RUST, [0.8, 0.8, 0.8]); b.box(-0.86, -0.05, 0.12, 0.05, 0.85, 0.3, L.PAINT, [0.14, 0.15, 0.13]); for (let i = 0; i < 6; i++) b.box(-0.54 + i * 0.216, -0.16, 0.12, 0.12, 0.3, 0.03, L.RUBBER, [0.03, 0.03, 0.03]); }, x, 1.35, z, ry);
    this.scr = screenPanel(1.2, 0.24, 640, 128, { emit: 1.3 }); this.scr.mesh.position.copy(P(0, 1.62, 0.12)); this.scr.mesh.rotation.y = ry; g.scene.add(this.scr.mesh); this.lab = screenPanel(1.3, 0.09, 832, 58, { emit: 0.5 }); this.lab.mesh.position.copy(P(0, 1.0, 0.12)); this.lab.mesh.rotation.y = ry; g.scene.add(this.lab.mesh);
    const c = this.lab.g; c.fillStyle = '#d8cda8'; c.fillRect(0, 0, 832, 58); c.fillStyle = '#1a0a05'; c.font = `bold 42px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; this.v.forEach((n, i) => c.fillText(n + 'A', 416 - 346 + i * 138.2, 31)); this.lab.flush();
    this.lev = this.v.map((n, i) => { const m = build(g, (b) => { b.tube([0, 0, 0], [0, 0, 0.09], 0.011, L.RUST, [1, 1, 1], NG, 8); b.box(0, 0, 0.1, 0.075, 0.045, 0.04, L.RUBBER, [0.6, 0.03, 0.02], NG); }, 0, 0, 0, ry); m.position.copy(P(-0.54 + i * 0.216, 1.19, 0.125)); m.rotation.order = 'YXZ'; g.interact.add({ pos: m.position.clone().add(new THREE.Vector3(0, 0, -0.09)), r: 0.085, label: () => `${n} AMPS`, on: () => !this.done && this.trip <= 0, act: () => this.flip(i) }); return m; }); this.draw();
  }
  get sum() { return this.v.reduce((a, n, i) => a + (this.on[i] ? n : 0), 0); }
  flip(i) { const g = this.g; this.on[i] = !this.on[i]; g.audio.play('clunk', { pos: this.pos, vol: 0.9 }); const s = this.sum; if (s === this.target) { this.done = true; g.audio.play('power', { pos: this.pos, vol: 1.4, ref: 4 }); g.onPower(); } else if (s > this.target) { this.trip = 1; g.audio.play('spark', { pos: this.pos, vol: 1.4 }); g.audio.play('buzz', { pos: this.pos, vol: 1 }); g.fx.spray(this.pos.x, 1.5, this.pos.z - 0.1, 30, [3, 2, 1]); g.blackout(0.7); g.seep.noise(); g.say('OVERLOAD. Something heard that.', 2.5); } this.draw(); }
  update(dt) { if (this.trip > 0) { this.trip -= dt; if (this.trip <= 0) { this.on.fill(false); this.draw(); this.g.audio.play('clunk', { pos: this.pos, vol: 1.2, rate: 0.7 }); } } this.lev.forEach((m, i) => { const w = this.on[i] ? -0.75 : 0.75; m.rotation.x += (w - m.rotation.x) * Math.min(1, dt * 16); }); }
  draw() { const { g: c, w, h } = this.scr, s = this.sum; c.fillStyle = '#080201'; c.fillRect(0, 0, w, h); c.textBaseline = 'middle'; c.font = `bold 58px ${FONT}`; c.textAlign = 'left'; c.fillStyle = this.done ? '#7dff9a' : s > this.target ? '#ff1a0a' : '#ffb27a'; c.fillText(String(s).padStart(2, '0') + 'A', 24, 50); c.textAlign = 'right'; c.fillStyle = '#ff3a1e'; c.fillText('= ' + this.target + 'A', w - 24, 50); c.strokeStyle = '#7a1c10'; c.strokeRect(24, 92, w - 48, 18); c.fillStyle = s > this.target ? '#ff1a0a' : '#ff7a4a'; c.fillRect(26, 94, (w - 52) * Math.min(1, s / this.target), 14); this.scr.flush(); }
}

/** The organ in front of the stage plays a phrase. Play it back, while he listens. */
export class Organ {
  constructor(g) {
    this.g = g; this.done = false; this.round = 0; this.seq = []; this.state = 'idle'; this.t = 0; this.k = 0; this.freq = [261.6, 329.6, 392, 523.3]; const C = [[1, 0.04, 0.03], [1, 0.5, 0.08], [0.75, 0.8, 1], [0.7, 0.08, 1]]; this.C = C; this.pos = new THREE.Vector3(56, 1, 33.4);
    const X = [53.45, 55.15, 56.85, 58.55]; this.pads = X.map((x, i) => { const z = 33.6 + (i === 0 || i === 3 ? 0.35 : 0); build(g, (b) => { b.tube([0, 0, 0], [0, 0.86, 0], 0.24, L.CIRCUS, [1, 0.8, 0.8], NG, 14, 0.2); b.tube([0, 0.86, 0], [0, 0.93, 0], 0.25, L.PAINT, [0.3, 0.2, 0.06], NG, 14); for (let k = 0; k < 3; k++) b.tube([(k - 1) * 0.11, 0.9, -0.17], [(k - 1) * 0.11, 1.35 + (k % 2) * 0.15, -0.17], 0.035, L.PAINT, [0.45, 0.32, 0.1], NG, 8); }, x, 0, z); g.level.solid(x - 0.24, z - 0.24, x + 0.24, z + 0.24, 1, false);
      const m = build(g, (b) => { b.sphere(0, 0, 0, 0.15, L.LAMP, C[i], { em: 1, goo: 0 }, 16, 0.55); }, x, 0.94, z); const lit = build(g, (b) => { b.sphere(0, 0, 0, 0.155, L.LAMP, C[i], { em: 9, goo: 0 }, 16, 0.58); }, x, 0.945, z); lit.visible = false; const s = screenPanel(0.2, 0.2, 64, 64, { emit: 0.9 }); s.g.fillStyle = '#120404'; s.g.fillRect(0, 0, 64, 64); s.g.strokeStyle = '#ffd9b8'; s.g.lineWidth = 5; s.g.beginPath(); if (i === 0) s.g.arc(32, 32, 18, 0, 7); if (i === 1) { s.g.moveTo(32, 12); s.g.lineTo(53, 50); s.g.lineTo(11, 50); s.g.closePath(); } if (i === 2) s.g.rect(14, 14, 36, 36); if (i === 3) { s.g.moveTo(14, 14); s.g.lineTo(50, 50); s.g.moveTo(50, 14); s.g.lineTo(14, 50); } s.g.stroke(); s.flush(); s.mesh.position.set(x, 0.6, z + 0.228); s.mesh.rotation.x = -0.05; g.scene.add(s.mesh);
      const p = new THREE.Vector3(x, 1.0, z); g.interact.add({ pos: p, r: 0.13, label: () => (this.state === 'idle' ? 'WAKE THE ORGAN' : ''), on: () => !this.done && (this.state === 'idle' || this.state === 'listen'), act: () => this.hit(i) }); return { m, lit, p, t: 0 }; });
  }
  start(a) { this.box = a.loop('musicbox', { pos: { x: 56, y: 1.2, z: 30 }, vol: 0, ref: 2.4 }); }
  flash(i, d = 0.34) { const p = this.pads[i]; p.t = d; this.g.audio.beep(this.freq[i], 0.5, { type: 'triangle', vol: 0.5, pos: p.p }); this.g.audio.beep(this.freq[i] * 2.01, 0.3, { type: 'sine', vol: 0.18, pos: p.p }); }
  hit(i) {
    const g = this.g; if (this.state === 'idle') { this.round = 0; this.seq = [0, 1, 2].map(() => (g.rng() * 4) | 0); this.state = 'wait'; this.t = 0.9; this.flash(i); return; } this.flash(i); if (i === this.seq[this.k]) { this.k++; if (this.k >= this.seq.length) { this.round++; g.top.c.em(0.12 + this.round * 0.4); if (this.round >= 3) { this.done = true; this.state = 'done'; g.audio.play('power', { pos: this.pos, vol: 1.2, ref: 3 }); g.cabs.carnival.powered = true; g.say('A CABINET LIGHTS UP', 2.4); return; } this.seq.push((g.rng() * 4) | 0); this.state = 'wait'; this.t = 1.1; g.audio.play('creak', { pos: { x: 56, y: 1, z: 29.6 }, vol: 1.6, rate: 0.6 }); } }
    else { g.audio.play('honk', { pos: { x: 56, y: 1.2, z: 29.6 }, vol: 1.8, ref: 3 }); g.glitch(0.8); g.blackout(0.6); this.state = 'wait'; this.t = 1.8; this.fail = (this.fail || 0) + 1; g.top.t = 0; g.say(this.fail > 1 ? 'He leans closer.' : 'WRONG NOTE', 1.8); const r = g.top.c.root; if (r.position.z < 30.4) r.position.z += 0.25; }
  }
  update(dt) {
    const near = Math.hypot(this.g.player.head.x - 56, this.g.player.head.z - 34) < 11; this.box?.vol(this.state === 'idle' && near && !this.done ? 0.5 : 0, 0.3); this.t -= dt; for (const p of this.pads) { p.t -= dt; p.lit.visible = p.t > 0; }
    if (this.state === 'wait' && this.t <= 0) { this.state = 'show'; this.k = 0; this.t = 0; } else if (this.state === 'show' && this.t <= 0) { if (this.k < this.seq.length) { this.flash(this.seq[this.k++]); this.t = 0.62 - this.round * 0.07; } else { this.state = 'listen'; this.k = 0; } } if (!near && this.state !== 'idle' && this.state !== 'done') this.state = 'idle';
  }
}

/** A dead keypad. The code is painted on the drain walls in something only the torch can show. */
export class Keypad {
  constructor(g) {
    this.g = g; this.done = false; this.code = g.level.code; this.in = []; this.t = 0; const x = 4.05, z = 11.2, ry = Math.PI / 2, P = at(x, z, ry); this.pos = P(0, 1.35, 0.05);
    build(g, (b) => { b.box(0, 0, 0.03, 0.36, 0.58, 0.06, L.PAINT, [0.15, 0.17, 0.15], NG); b.tube([0, 0.29, 0.03], [0, 1.6, 0.03], 0.02, L.RUST, [1, 1, 1], NG, 6); }, x, 1.35, z, ry); this.scr = screenPanel(0.28, 0.09, 224, 72, { emit: 1.2 }); this.scr.mesh.position.copy(P(0, 1.56, 0.064)); this.scr.mesh.rotation.y = ry; g.scene.add(this.scr.mesh);
    for (let k = 1; k <= 9; k++) { const p = P((((k - 1) % 3) - 1) * 0.1, 1.44 - ((k - 1) / 3 | 0) * 0.1, 0.07), s = screenPanel(0.075, 0.075, 48, 48, { emit: 0.7 }); s.g.fillStyle = '#1c2a1e'; s.g.fillRect(0, 0, 48, 48); s.g.fillStyle = '#c8ffd4'; s.g.font = `bold 34px ${FONT}`; s.g.textAlign = 'center'; s.g.textBaseline = 'middle'; s.g.fillText(k, 24, 26); s.flush(); s.mesh.position.copy(p); s.mesh.rotation.y = ry; g.scene.add(s.mesh); g.interact.add({ pos: p, r: 0.036, lift: 0.0, label: '', on: () => !this.done && this.t <= 0, act: () => this.press(k) }); } this.draw();
  }
  press(k) { const g = this.g; g.audio.beep(500 + k * 60, 0.08, { pos: this.pos, vol: 0.2 }); this.in.push(k); if (this.in.length === 4) { if (this.in.join() === this.code.join()) { this.done = true; g.audio.play('power', { pos: this.pos, vol: 1 }); g.cabs.drain.powered = true; g.say('THE CABINET WAKES', 2.4); } else { this.t = 1; g.audio.play('buzz', { pos: this.pos, vol: 0.8 }); const c = g.cabin; if (c.state === 'sleep') c.t = Math.max(c.t, c.len - 1.2); g.say('WRONG. It stirs.', 2); } } this.draw(); }
  update(dt) { if (this.t > 0) { this.t -= dt; if (this.t <= 0) { this.in = []; this.draw(); } } }
  draw() { const { g: c, w, h } = this.scr; c.fillStyle = '#020a04'; c.fillRect(0, 0, w, h); c.fillStyle = this.done ? '#7dff9a' : this.t > 0 ? '#ff2a14' : '#a8ffbc'; c.font = `bold 54px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; for (let k = 0; k < 4; k++) c.fillText(this.done ? 'OPEN'[k] : this.in[k] ?? '_', 34 + k * 52, h / 2 + 2); this.scr.flush(); }
}

/** Three sockets and a bulkhead. */
export class Gate {
  constructor(g) {
    this.g = g; const x = 32.6, z = 16.02, P = at(x, z, 0); this.pos = P(0, 1.3, 0.1); this.open = false; this.y = 0; build(g, (b) => { b.box(0, 0, 0.05, 1.05, 0.5, 0.1, L.PAINT, [0.17, 0.05, 0.04], NG); for (const k of [-0.32, 0, 0.32]) b.torus(k, 0, 0.11, 0.09, 0.016, L.RUST, [1, 1, 1], NG, 18); }, x, 1.3, z);
    const C = [[1, 0.1, 0.25], [1, 0.55, 0.1], [0.2, 1, 0.35]]; this.orbs = [0, 1, 2].map((i) => { const m = build(g, (b) => b.sphere(0, 0, 0, 0.066, L.LAMP, C[i], { em: 8, goo: 0 }, 14), 0, 0, 0); m.position.copy(P((i - 1) * 0.32, 1.3, 0.12)); m.visible = false; return m; });
    g.interact.add({ pos: this.pos, r: 0.34, label: () => (g.carried ? 'INSERT CORE' : `${g.socketed}/3 CORES`), on: () => g.socketed < 3, act: () => { if (!g.carried) { g.audio.play('buzz', { pos: this.pos, vol: 0.5 }); return; } g.carried--; this.orbs[g.socketed].visible = true; g.socketed++; g.audio.play('core', { pos: this.pos, vol: 1 }); g.audio.play('clunk', { pos: this.pos }); if (g.socketed === 3) { this.open = true; g.audio.play('gate', { pos: this.door.position, vol: 1.8, ref: 3 }); g.level.openGate(); g.onGate(); } } });
    this.door = build(g, (b) => { b.box(0, 1.3, 0, 2.0, 2.6, 0.3, L.RUST, [1.1, 0.8, 0.8]); for (const y of [0.4, 1.3, 2.2]) b.box(0, y, 0.17, 1.96, 0.16, 0.06, L.PAINT, [0.22, 0.05, 0.04]); for (const k of [-0.8, 0.8]) b.tube([k, 0.1, 0.18], [k, 2.5, 0.18], 0.04, L.RUST, [1, 1, 1], {}, 8); b.torus(0, 1.3, 0.24, 0.3, 0.035, L.RUST, [1, 0.6, 0.5], {}, 22); }, g.level.map.gate.x, 0, g.level.map.gate.z);
  }
  update(dt) { if (this.open && this.y < 2.55) { this.y += dt * 0.72; this.door.position.y = this.y; } }
}

/** The machine the goo comes from, and the three valves that starve it. */
export class Source {
  constructor(g, asset) {
    this.g = g; const m = (this.m = asset.scene.clone(true)); m.traverse((o) => { if (o.isMesh) o.material.side = THREE.DoubleSide; }); const wrap = (this.wrap = new THREE.Group()); const b = new THREE.Box3().setFromObject(m), c = b.getCenter(new THREE.Vector3()); m.position.sub(new THREE.Vector3(c.x, b.min.y, c.z)); wrap.add(m); wrap.scale.setScalar(1.75); wrap.rotation.y = -Math.PI / 2; wrap.position.set(36.5, 0, 7.1); g.scene.add(wrap); this.dead = 0;
    const V = [[28.42, 11, Math.PI / 2], [44.58, 11, -Math.PI / 2], [42.2, 4.08, 0]]; this.valves = V.map(([x, z, ry], i) => { const p = at(x, z, ry)(0, 1.25, 0.24); build(g, (q) => { q.tube([0, 0, 0], [0, 0, 0.24], 0.045, L.RUST, [1, 1, 1], NG, 10); q.box(0, 0, 0.02, 0.4, 0.4, 0.05, L.PAINT, [0.2, 0.04, 0.03], NG); }, x, 1.25, z, ry); const w = build(g, (q) => { q.torus(0, 0, 0, 0.17, 0.018, L.PAINT, [0.7, 0.03, 0.02], NG, 24); for (let k = 0; k < 3; k++) { const a = (k / 3) * 6.283; q.tube([0, 0, 0], [Math.cos(a) * 0.17, Math.sin(a) * 0.17, 0], 0.012, L.RUST, [1, 1, 1], NG, 6); } q.sphere(0, 0, 0.01, 0.032, L.RUST, [1, 1, 1], NG, 10); }, 0, 0, 0); w.position.copy(p); w.rotation.order = 'YXZ'; w.rotation.y = ry; const v = { p, w, a: 0, need: 11, done: false };
      g.interact.add({ pos: p, r: 0.19, kind: 'twist', axis: new THREE.Vector3(Math.sin(ry), 0, Math.cos(ry)), label: () => `SHUT ${Math.min(99, (v.a / v.need) * 100) | 0}%`, on: () => !v.done && g.phase === 'finale', twist: (d) => { v.a += d; w.rotation.z -= d; this.sq = (this.sq || 0) + d; if (this.sq > 0.8) { this.sq = 0; g.audio.play('creak', { pos: p, vol: 0.9, rate: 0.8 + (v.a / v.need) * 0.6 }); g.input.haptic(0, 0.4, 40); g.input.haptic(1, 0.4, 40); } if (v.a >= v.need) { v.done = true; g.audio.play('clunk', { pos: p, vol: 1.4 }); g.onValve(i); } } }); return v; });
  }
  update(dt) { const g = this.g; this.t = (this.t || 0) + dt; const near = Math.hypot(g.player.head.x - 36.5, g.player.head.z - 7) < 26; this.wrap.visible = near; if (!near) return; const k = 1.75 * (1 + Math.sin(this.t * 2.6) * 0.008 * (1 - this.dead)); this.wrap.scale.set(k, 1.75 * (1 + Math.sin(this.t * 2.6 + 1) * 0.014 * (1 - this.dead)) * (1 - this.dead * 0.16), k); if (this.dead < 1 && Math.random() < dt * 5) g.level.splat(36.5 + (Math.random() - 0.5) * 6, 10 + Math.random() * 3, 0.9, 0.9); if (g.phase === 'escape') this.dead = Math.min(1, this.dead + dt * 0.4); }
}

/** The lift: how you arrive, and the only way out. */
export class Lift {
  constructor(g) {
    this.g = g; this.k = 0; this.want = 0; const leaf = (s) => build(g, (b) => { b.box(0, 1.17, 0, 1.0, 2.34, 0.05, L.RUST, [0.9, 0.9, 0.95], NG); for (const x of [-0.3, 0, 0.3]) b.box(x, 1.17, 0.03, 0.02, 2.2, 0.01, L.RUBBER, [0.03, 0.03, 0.03], NG); b.box(-s * 0.47, 1.17, 0, 0.05, 2.34, 0.07, L.PAINT, [0.5, 0.36, 0.03], NG); }, 34 + s * 0.5, 0, 63.45); this.d = [leaf(-1), leaf(1)];
    this.scr = screenPanel(0.6, 0.24, 192, 76, { emit: 1.6 }); this.scr.mesh.position.set(34, 2.17, 63.98); this.scr.mesh.rotation.y = 0; g.scene.add(this.scr.mesh); this.floor(-1); const p = new THREE.Vector3(34.92, 1.15, 64.5); this.btn = build(g, (b) => { b.box(0, 0, 0, 0.18, 0.3, 0.03, L.PAINT, [0.3, 0.3, 0.3], NG); b.tube([0, 0, 0], [0, 0, 0.04], 0.045, L.LAMP, [0.15, 1, 0.3], { em: 5, goo: 0 }, 16); }, 34.96, 1.15, 64.5, -Math.PI / 2); g.interact.add({ pos: p, r: 0.1, label: 'CLOSE THE DOORS', on: () => g.phase === 'escape' && this.want === 1, act: () => g.onLift() });
  }
  floor(n) { if (n === this.n) return; this.n = n; const { g: c, w, h } = this.scr; c.fillStyle = '#0a0100'; c.fillRect(0, 0, w, h); c.fillStyle = '#ff2a10'; c.font = `bold 62px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(n, w / 2, h / 2 + 3); this.scr.flush(); }
  get shut() { return this.k < 0.12; }
  update(dt) { this.k += Math.sign(this.want - this.k) * Math.min(Math.abs(this.want - this.k), dt * 0.75); this.d[0].position.x = 33.5 - this.k * 0.94; this.d[1].position.x = 34.5 + this.k * 0.94; }
  blocks(p) { if (this.k < 0.6 && p.z > 62.8 && p.z < 64.1 && p.x > 33 && p.x < 35) p.z = p.z < 63.45 ? 62.85 : 64.05; }
}
export { Z };
