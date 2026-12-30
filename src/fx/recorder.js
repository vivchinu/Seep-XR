import * as THREE from 'three';
import { WHITE, RED, AMBER, GREY, DIST } from './osd.js';
import { lineOfSight, idx } from '../world/map.js';

const v = new THREE.Vector3(), q = new THREE.Quaternion(), s1 = new THREE.Vector3(), M = new THREE.Vector3(), { floor, max, min, random, abs, hypot } = Math, p2 = (n) => String(n).padStart(2, '0');
export const timecode = (t) => { const f = floor(t * 30); return `${floor(f / 108000)}:${p2(floor(f / 1800) % 60)}:${p2(floor(f / 30) % 60)}:${p2(f % 30)}`; };
export const clockText = (t) => { const s = 11567 + floor(t), h = floor(s / 3600) % 24, m = floor(s / 60) % 60; return `13 OCT 2009  ${h % 12 || 12}:${p2(m)}:${p2(s % 60)} ${h < 12 ? 'AM' : 'PM'}`; }; // it is always a little after three

/** You are filming this. The viewfinder shows the tape, the battery in your torch, what the microphone hears, and any faces it finds. */
export class Recorder {
  constructor(g, osd) { this.g = g; this.osd = osd; this.rec = 0; this.cap = null; this.capT = 0; this.faces = []; this.faceT = 0; this.ghostT = 45; this.ghost = null; this.memo = ''; this.memoT = 0; this.lv = [0, 0]; this.rew = 0; }
  caption(text, secs, o = {}) { this.cap = { lines: text.split('\n'), o, len: secs }; this.capT = secs; this.capAge = 0; }

  /** Direction to a point in the world, as a place on the display. */
  project(x, y, z) { v.set(x, y, z).sub(M).applyQuaternion(q); return v.z > -0.2 ? null : { x: (v.x / -v.z) * DIST, y: (v.y / -v.z) * DIST, d: -v.z }; }
  /** Camcorder face detection. It counts people. It also counts things that are not people. */
  detect(dt) {
    const g = this.g, h = g.player.head; this.ghostT -= dt; this.faceT -= dt; if (this.faceT > 0) return; this.faceT = 0.12; const L = [], see = (x, z) => hypot(x - h.x, z - h.z) < 15 && lineOfSight(g.level.map, h.x, h.z, x, z);
    for (const b of g.seep.bodies) if (!b.gone && b.up && see(b.x, b.z)) L.push({ x: b.x, y: b.p.y + 1.62 * (b.p.scale || 1) * (b.p.crawl > 0.5 ? 0.45 : 1), z: b.z, r: 0.17 });
    const T = g.top.c.root.position; if (g.top.state !== 'gone' && see(T.x, T.z)) L.push({ x: T.x, y: T.y + 1.95, z: T.z, r: 0.26 }); for (const m of g.mimics) if (m.state === 'chase') { const c = m.c.root.position; if (see(c.x, c.z)) L.push({ x: c.x, y: 0.6, z: c.z, r: 0.2 }); }
    g.walls.faces(L);
    // nobody is there. it steps closer anyway
    if (this.ghost) { const G = this.ghost; G.t -= 0.12; if (G.t <= 0 || L.length) this.ghost = null; else { G.n = (G.n || 0) + 1; if (G.n % 5 === 0) { const d = hypot(G.x - h.x, G.z - h.z); if (d > 1.6) { G.x += ((h.x - G.x) / d) * 0.8; G.z += ((h.z - G.z) / d) * 0.8; g.audio.beep(1900, 0.03, { vol: 0.03, type: 'sine' }); } } L.push(G); } }
    else if (this.ghostT <= 0 && g.phase === 'explore' && !L.length && !g.cab && !g.player.safe && g.seep.state === 'hidden') { const s = g.spot(4, 8, { los: true, ahead: true }); this.ghostT = s ? 50 + random() * 60 : 4; if (s) this.ghost = { x: s.x, y: 1.6, z: s.z, r: 0.17, t: 3.4 }; }
    if (L.length > this.faces.length && L.length) g.audio.beep(2300, 0.04, { vol: 0.035, type: 'sine' }); this.faces = L;
  }

  /** Metres of clear space ahead, looking a little to each side as well. */
  room() { const m = this.g.level.map, h = this.g.player.head, f = this.g.player.fwd; let n = 1.7; for (const a of [-0.35, 0, 0.35]) { const c = Math.cos(a), s = Math.sin(a), x = f.x * c - f.z * s, z = f.x * s + f.z * c; for (let d = 0.3; d < n; d += 0.1) if (!m.open[idx((h.x + x * d) | 0, (h.z + z * d) | 0)]) { n = d; break; } } return n; }

  update(dt) {
    const g = this.g, O = this.osd, P = g.player, xr = g.input.xr, ph = g.phase; O.layout(xr); O.begin(); const wr = P.wrist.position; O.depth(xr && ph !== 'menu' ? this.room() : 9, xr && P.wrist.visible && v.copy(wr).sub(P.head).normalize().dot(P.fwd) > 0.86 ? 1 : 0, dt, xr); O.jolt = g.options.calm ? g.gl * 0.4 : g.gl; const { hw, hh, k } = O, h = 0.036 * k, on = g.options.finder !== false, t = g.time, blink = t % 1 < 0.6;
    g.camera.matrixWorld.decompose(M, q, s1); q.invert(); if (this.capT > 0) { this.capT -= dt; this.capAge += dt; }
    if (ph === 'menu') { if (xr) this.captionDraw(0.05 * k, -hh * 0.1); O.end(); return; }
    const live = ph !== 'dead' && ph !== 'won'; if (live) { this.rec += dt; this.detect(dt); } else this.faces = [];
    const rewinding = ph === 'dead' && g.deadT > 3.1; if (rewinding) { if (!this.rew) { this.rew = this.rec; g.audio.play('rewind', { vol: 0.5, wet: 0.1 }); } this.rec = max(0, this.rew * (1 - (g.deadT - 3.1) / 1.6) + (this.rew - 40 > 0 ? this.rew - 40 : 0) * ((g.deadT - 3.1) / 1.6)); } else this.rew = 0;
    if (on || !live) this.finder(dt, { O, P, hw, hh, k, h, t, blink, ph, xr, live, rewinding });
    if (on && live) for (const f of this.faces) { const c = this.project(f.x, f.y, f.z); if (!c || abs(c.x) > hw * 0.97 || abs(c.y) > hh * 0.95) continue; const r = max(0.016 * k, (f.r / c.d) * DIST * 1.25); O.frame(c.x, c.y, r, r, r * 0.55, 0.0032 * k, AMBER, 0.95); }
    if (!xr && live && !P.frozen) this.focus(O, k, h);
    if (g.walls.held) this.struggle(O, k, h);
    if (this.capT > 0) this.captionDraw(0.05 * k, g.walls.held ? -hh * 0.66 : -hh * 0.52); O.end();
  }

  finder(dt, { O, P, hw, hh, k, h, t, blink, ph, live, rewinding, xr }) {
    const g = this.g, L = -hw, R = hw, T = hh, B = -hh, th = 0.0035 * k, pad = 0.03 * k, jy = g.gl > 0.3 ? (random() - 0.5) * 0.02 * k : 0;
    O.frame(0, 0, hw, hh, 0.07 * k, th, WHITE, 0.8); const y1 = T - pad - h * 0.5 + jy, x0 = L + pad, x1 = R - pad;
    // what the tape is doing
    if (live) { if (blink) O.text('\u25CF', x0, y1, h * 1.15, { col: RED }); O.text('REC', x0 + h * 0.62, y1, h * 1.15); O.text(timecode(this.rec), x0, y1 - h * 1.12, h); }
    else if (rewinding) { O.text('\u25C0\u25C0 REW', x0, y1, h * 1.15); O.text(timecode(this.rec), x0, y1 - h * 1.12, h); for (let n = 0; n < (g.options.calm ? 0 : 26); n++) O.rect(-hw * 1.5 + random() * hw * 2.6, B * 1.3 + random() * hh * 2.6, (0.05 + random() * 0.4) * k, 0.003 * k, GREY, 0.35); }
    else if (ph === 'won') { O.text('\u25A0 STOP', x0, y1, h * 1.15); O.text(timecode(this.rec), x0, y1 - h * 1.12, h); }
    else if (g.deadT > 1.3) { O.text('\u275A\u275A NO SIGNAL', x0, y1, h * 1.15); }
    // the torch battery is the camera battery
    const bw = 0.076 * k, bh = 0.032 * k, bx = x1 - bw, by = y1 - bh / 2, low = P.battery < 0.3, bc = low ? RED : WHITE; if (!low || blink) { const e = 0.003 * k; O.rect(bx, by, bw, e, bc); O.rect(bx, by + bh - e, bw, e, bc); O.rect(bx, by, e, bh, bc); O.rect(bx + bw - e, by, e, bh, bc); O.rect(bx - 0.007 * k, by + bh * 0.28, 0.007 * k, bh * 0.44, bc); const cell = (bw - e * 5) / 4; for (let c = 0; c < 4; c++) if (P.battery > c * 0.25 + 0.02) O.rect(bx + bw - e * 2 - cell * (c + 1) - e * 0.3 * c, by + e * 2, cell - e * 0.6, bh - e * 4, bc); }
    if (low && live) { if (blink) O.text(xr ? 'SHAKE TORCH' : 'HOLD R', x1, y1 - h * 1.12, h, { col: RED, al: 'r' }); } else O.text(`${max(0, floor(P.battery * 60))}min`, x1, y1 - h * 1.12, h, { al: 'r' });
    // faces, or how long the tape has left
    if (live) { const n = this.faces.filter((f) => !f.eye).length + floor(g.walls.watched); if (ph === 'escape') { const s = max(0, Math.ceil(g.escT)); if (s > 15 || blink) O.text(`TAPE ENDS IN 0:${p2(s)}`, 0, y1 - h * 0.2, h * 1.7, { col: s > 15 ? AMBER : RED, al: 'c' }); } else if (g.hunt > 0.5) { if (blink) O.text('TRACKING', 0, y1, h * 1.15, { al: 'c' }); } else if (n) O.text(n === 1 ? '1 FACE' : `${n} FACES`, 0, y1, h, { col: AMBER, al: 'c' }); }
    // date, and where to go next when it changes
    const y2 = B + pad + h * 0.5 + jy; O.text(clockText(this.rec), x0, y2, h); if (live && ph !== 'intro') { const m = g.goals().text; if (m !== this.memo) { this.memo = m; this.memoT = 9; } this.memoT -= dt; if (this.memoT > 0) O.text(`\u25B6 ${this.memo}`, x0, y2 + h * 1.25, h, { col: AMBER, a: min(1, this.memoT) }); }
    const st = live && g.things.status(); if (st) O.text(st, x0, y2 + h * 2.6, h, { col: g.things.carry.charge < 0.25 ? RED : WHITE });
    // microphone
    const lv = g.audio.level(); for (let c = 0; c < 2; c++) { this.lv[c] += (min(1, lv * (c ? 0.92 : 1.05)) - this.lv[c]) * min(1, dt * (lv > this.lv[c] ? 22 : 5)); const n = 9, w = 0.0105 * k, y = y2 + (c ? -0.4 : 0.4) * h - 0.004 * k; for (let i = 0; i < n; i++) O.rect(x1 - (n - i) * w * 1.35, y, w, 0.0085 * k, i > 6 ? RED : WHITE, i < this.lv[c] * n ? 1 : 0.22); }
    O.text('SP', x1 - 9 * 0.0105 * 1.35 * k - 0.014 * k, y2, h, { al: 'r' });
    // bad tape: snow along the lower edge while something is close
    const bad = min(1, g.threat * 0.8 + g.gl); if (bad > 0.25 && !g.options.calm) for (let n = 0; n < bad * 34; n++) O.rect(L * 1.12 + random() * hw * 2.1, B * (1.02 + random() * 0.1), (0.01 + random() * 0.09) * k, 0.0028 * k, WHITE, 0.5 * random());
  }
  /** On a monitor the thing you can use is what the camera focuses on. (In VR the label floats beside it.) */
  focus(O, k, h) { const it = this.g.interact.hot; if (!it || this.g.cab) return; const l = typeof it.label === 'function' ? it.label() : it.label, c = l && this.project(it.pos.x, it.pos.y, it.pos.z); if (!c) return; const r = max(0.03 * k, (it.r / c.d) * DIST); O.frame(c.x, c.y, r, r, r * 0.45, 0.0035 * k, WHITE, 0.95); O.text(`${it.kind === 'twist' ? 'HOLD E' : 'E'}  ${l}`, c.x, c.y - r - h * 0.75, h, { al: 'c' }); }
  struggle(O, k, h) { const H = this.g.walls.held, xr = this.g.input.xr, w = 0.34 * k, y = -O.hh * 0.3, f = min(1, H.k / H.need); O.text(xr ? 'SHAKE YOUR HANDS TO PULL FREE' : 'TAP E TO PULL FREE', (random() - 0.5) * 0.006 * k, y, h * 1.45, { al: 'c', col: AMBER }); O.rect(-w / 2, y - h * 1.5, w, 0.018 * k, WHITE, 0.22); O.rect(-w / 2, y - h * 1.5, w * f, 0.018 * k, AMBER); }
  captionDraw(size, y) { const { lines, o } = this.cap, O = this.osd, a = min(1, this.capT * 2.5, this.capAge * 6 + 0.2), col = o.color ? [1, 0.2, 0.1] : WHITE; let s = size; const wide = max(...lines.map((l, i) => l.length * (i ? 0.74 : 1))); s = min(s, (O.hw * 1.86) / (wide * 0.4)); let yy = y + (lines.length - 1) * s * 0.42; lines.forEach((l, i) => { const z = i ? s * 0.74 : s; O.text(l, 0, yy, z, { al: 'c', col: i && !o.color ? AMBER : col, a }); yy -= z * 1.15; }); }
}
