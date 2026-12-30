import * as THREE from 'three';
import { EyeSkin, ArmSkin } from './wallSkin.js';
import { SKIN } from '../world/level.js';
import { idx, lineOfSight, Z } from '../world/map.js';

const V3 = THREE.Vector3, Q4 = THREE.Quaternion, { sin, cos, min, max, random, hypot, PI, floor } = Math;
const v2 = new V3(), v = new V3(), w = new V3(), u = new V3(), q = new Q4(), q2 = new Q4(), UP = new V3(0, 1, 0), OUT = new V3(0, 0, 1), rnd = (a, b) => a + random() * (b - a), ease = (x) => x * x * (3 - 2 * x);
export const ARM = 0.86; // metres from shoulder to fingertip

class Eye {
  constructor(lx, ly, R, hole = false) { this.lx = lx; this.ly = ly; this.R = R; this.hole = hole; this.roll = hole ? rnd(0, 6.28) : rnd(-0.45, 0.45); this.seed = rnd(0, 60); this.gaze = new V3(0, 0, 1); this.want = new V3(0, 0, 1); this.out = new V3(); this.wantOut = new V3(); this.sleep(); }
  sleep() { this.e = 0; this.wantE = 0; this.o = 0; this.wantO = 0; this.pupil = 0.4; this.wantP = 0.4; this.red = rnd(0, 0.5); this.blink = 0; this.next = 0; this.delay = 0; this.out.set(0, 0, 0); this.wantOut.set(0, 0, 0); }
}
class Arm {
  constructor(lx, ly, scale = ARM) { this.lx = lx; this.ly = ly; this.scale = scale; this.skin = (random() * 12) | 0; this.a = (random() * 12) | 0; this.b = (random() * 12) | 0; this.t = random(); this.rate = 1; this.seed = rnd(0, 60); this.roll = rnd(0, 6.28); this.ext = 0; this.want = 0; this.speed = 1; this.dir = new V3(0, 0, 1); this.aim = new V3(0, 0, 1); this.hurt = 0; this.cool = 0; this.delay = 0; this.bx = 0; this.bz = 0; this.vx = 0; this.vz = 0; this.was = new V3(0, 0, 1); this.mode = 'reach'; this.modeT = rnd(1, 5); this.wind = 0; this.snap = 0; this.armed = false; this.front = 0; this.tip = new V3(); this.hole = new Eye(lx, ly, 0.088 * scale / ARM * rnd(0.95, 1.25), true); }
}

/** Everything that grows out of the walls: eyes that watch you, hands that want you. */
export class Walls {
  constructor(g, asset) {
    this.g = g; this.eyeSkin = new EyeSkin(g.scene); this.armSkin = new ArmSkin(g.scene, asset); this.extra = []; this.held = null; this.grabCd = 0; this.watched = 0; this.seen = 0; this.t = 0; this.slamCd = 0;
    this.sites = g.level.sites.map((s) => this.make(s)); this.look = new V3(); this.glance = 0; this.glanceT = 12; this.tap = 0;
  }
  make(s) {
    const o = { ...s, s: sin(s.r), c: cos(s.r), eyes: [], arms: [], state: 'asleep', t: 0, burn: 0, los: false, losT: random() * 0.2, d: 99 }; o.fx = s.x + o.s * 0.5; o.fz = s.z + o.c * 0.5; o.tile = idx(floor(o.fx - o.c * 0.3), floor(o.fz + o.s * 0.3)); const [ly, tint] = SKIN[this.g.level.map.zone[o.tile]]?.[0] || SKIN[Z.HALL][0]; o.layer = ly; o.tint = tint;
    if (s.kind === 'eyes') { // one that matters and a crowd round it
      const n = s.n || 4 + ((random() * 5) | 0), low = s.room ? 1.2 : 0.75; for (let k = 0, tries = 0; k < n && tries < 90; tries++) { const R = k ? rnd(0.034, 0.078) : rnd(0.1, 0.15), lx = rnd(-0.72, 0.72) * (k ? 1 : 0.5), y = k ? rnd(low, 2.25) : rnd(1.3, 1.7); if (o.eyes.some((e) => hypot(e.lx - lx, e.ly - y) < (e.R + R) * 1.75)) continue; o.eyes.push(new Eye(lx, y, R)); k++; }
    } else if (s.kind === 'nest') { // the shape of the original model: a ring of arms, but here they are hiding something
      o.eyes.push(new Eye(0, 1.42, 0.2)); for (let k = 0; k < 9; k++) { const a = (k / 9) * 2 * PI + 0.2, m = new Arm(cos(a) * 0.46, 1.42 + sin(a) * 0.5, ARM * rnd(0.86, 1)); m.ring = a; o.arms.push(m); }
    } else { const n = s.n ? s.n + 1 : 3; for (let k = 0, tries = 0; k < n && tries < 60; tries++) { const lx = rnd(-0.7, 0.7), y = s.gate ? rnd(0.35, 2.2) : rnd(0.8, 1.75); if (o.arms.some((e) => hypot(e.lx - lx, e.ly - y) < 0.34)) continue; o.arms.push(new Arm(lx, y, ARM * rnd(0.88, 1.06))); k++; } }
    return o;
  }
  at(o, lx, ly, lz, out) { return out.set(o.x + o.c * lx + o.s * lz, ly, o.z - o.s * lx + o.c * lz); }
  toLocal(o, d) { const x = d.x * o.c - d.z * o.s, z = d.x * o.s + d.z * o.c; d.x = x; d.z = z; return d; }
  reset() { this.release(true); this.extra = []; for (const o of this.sites) this.sleep(o); this.grabCd = 6; this.glance = 0; }
  sleep(o) { o.state = 'asleep'; o.t = 0; o.burn = 0; o.said = false; for (const e of o.eyes) e.sleep(); for (const a of o.arms) { a.ext = a.want = 0; a.hurt = a.cool = 0; a.hole.sleep(); } }
  threat() { return this.held ? 0.85 : 0; }

  // ---- things the rest of the game asks for ----
  /** Walks a ray to the next wall; returns a point on it only if there is room there for something to come out. */
  probe(turn, far, half = 0.4) {
    const { map: m } = this.g.level, h = this.g.player.head, f = this.g.player.fwd, a = Math.atan2(f.x, f.z) + turn, dx = sin(a), dz = cos(a); let px = h.x, pz = h.z;
    for (let d = 0.05; d < far; d += 0.05) { const x = h.x + dx * d, z = h.z + dz * d; if (m.open[idx(x | 0, z | 0)]) { px = x; pz = z; continue; } let s; if ((x | 0) !== (px | 0) && !m.open[idx(x | 0, pz | 0)]) s = { x: dx > 0 ? floor(x) : floor(x) + 1, z: pz, r: dx > 0 ? -PI / 2 : PI / 2 }; else s = { x: px, z: dz > 0 ? floor(z) : floor(z) + 1, r: dz > 0 ? PI : 0 };
      const nx = Math.round(sin(s.r)), nz = Math.round(cos(s.r)); for (const k of [-half, 0, half]) { const t = (o) => idx(floor(s.x + nx * o + nz * k), floor(s.z + nz * o - nx * k)); if (!m.open[t(0.4)] || m.open[t(-0.4)] || m.zone[t(0.4)] === Z.DOOR || m.zone[t(0.4)] === Z.SAFE) return null; } return { ...s, d }; }
    return null;
  }
  /** Jump scare: arms burst out of the wall right beside your face. They miss. This time. */
  slam() {
    if (this.slamCd > 0) return false; const turns = random() < 0.5 ? [0.6, -0.6, 0.85, -0.85] : [-0.6, 0.6, -0.85, 0.85]; for (const t of turns) {
      const s = this.probe(t, 1.9); if (!s || s.d < 0.55) continue; const h = this.g.player.head, o = this.make({ ...s, kind: 'hands', n: 1 }); o.arms = [0, 1].map((k) => { const a = new Arm(k * 0.3 - 0.15, h.y - 0.1 - k * 0.35, ARM * 0.95); a.speed = 9; a.rate = 6; return a; }); o.slam = 1.15; o.state = 'grope'; this.extra.push(o); this.slamCd = 30; this.g.audio.play('tear', { pos: { x: s.x, y: h.y, z: s.z }, vol: 1.4 }); this.g.audio.play('sting', { vol: 0.75 }); this.g.glitch(0.65); this.g.input.haptic(0, 0.9, 160); this.g.input.haptic(1, 0.9, 160); return true;
    } return false;
  }
  /** The whole wall ahead turns out to be one eye. */
  giant() { const s = this.probe(0, 9, 0.75); if (!s || s.d < 2.4 || this.extra.length) return false; const o = this.make({ ...s, kind: 'eyes', n: 1 }); o.eyes = [new Eye(0, 1.45, 0.34)]; o.eyes[0].roll = 0; o.giant = 6.5; this.extra.push(o); this.g.audio.play('rise', { pos: { x: s.x, y: 1.4, z: s.z }, vol: 0.9, rate: 0.8 }); return true; }
  burst() {
    const { pos: P, dir: D } = this.g.beam, l = hypot(D.x, D.z) || 1; if (this.held) { this.held.a.hurt = 1; this.release(); }
    for (const o of [...this.sites, ...this.extra]) { if (o.state === 'asleep' || !o.los) continue; const dx = o.x - P.x, dz = o.z - P.z, d = hypot(dx, dz); if (d > 8 || (d > 1.6 && (dx * D.x + dz * D.z) / (d * l) < 0.6)) continue; if (o.eyes.length && !o.eyes[0].hole) this.shut(o, 14, true); for (const a of o.arms) { a.hurt = 1; a.cool = rnd(5, 8); } this.g.audio.play('scream', { pos: { x: o.x, y: 1.5, z: o.z }, vol: 0.22, rate: 2.1 }); }
  }
  /** Cold air: the arms pull back into the wall, and one that is holding you lets go. */
  chill(pos, dir) { const l = hypot(dir.x, dir.z) || 1; if (this.held) { this.held.a.hurt = 1; this.release(); } for (const o of [...this.sites, ...this.extra]) { if (o.state === 'asleep' || !o.los || !o.arms.length) continue; const dx = o.x - pos.x, dz = o.z - pos.z, d = hypot(dx, dz); if (d > 4 || (d > 1.2 && (dx * dir.x + dz * dir.z) / (d * l) < 0.75)) continue; for (const a of o.arms) { a.hurt = max(a.hurt, 0.7); a.cool = max(a.cool, rnd(4, 6)); } } }
  shut(o, secs, deep) { if (!o.eyes.length || o.state === 'shut') return; o.state = 'shut'; o.t = 0; o.shutFor = secs; o.deep = deep; for (const e of o.eyes) { e.wantO = 0; e.wantOut.set(0, 0, 0); e.red = min(1, e.red + 0.5); if (deep) e.wantE = 0; } this.g.audio.play('wetstep', { pos: { x: o.x, y: 1.5, z: o.z }, vol: 0.8, rate: 1.9 }); }
  /** What the camcorder's face detection finds in the walls. */
  faces(list) { for (const o of [...this.sites, ...this.extra]) if (o.state === 'stare' && o.los && o.d < 9) { const e = o.eyes[0]; this.at(o, e.lx, e.ly, e.R, v); list.push({ x: v.x, y: v.y, z: v.z, r: e.R * 1.9, eye: true }); } return list; }

  // ---- being held ----
  grab(o, a) {
    const g = this.g; this.held = { o, a, t: 0, need: g.seep.hunting || g.phase === 'escape' ? 0.55 : 1, k: 0, tick: 0 }; g.player.held = this.held; for (const x of o.arms) { x.want = 1; x.cool = 0; } g.audio.play('splat', { vol: 1.1 }); g.audio.play('sting', { vol: 0.6 }); g.glitch(0.6); g.input.haptic(0, 1, 240); g.input.haptic(1, 1, 240);
  }
  release(quiet) { const h = this.held; if (!h) return; this.held = null; this.g.player.held = null; this.grabCd = 8 * this.g.options.calmness; for (const x of h.o.arms) { x.cool = rnd(3.5, 6); x.hurt = max(x.hurt, 0.4); } if (!quiet) { this.g.audio.play('tear', { vol: 0.9, rate: 1.2 }); this.g.fx.spray(h.a.tip.x, h.a.tip.y, h.a.tip.z, 24); } }
  struggle(dt) {
    const g = this.g, h = this.held, I = g.input, p = g.player; h.t += dt; h.tick -= dt; const fast = max(I.hands[0].vel, I.hands[1].vel); if (I.xr) { h.shk = fast > 0.9 ? 0.28 : max(0, (h.shk || 0) - dt); if (h.shk > 0) h.k += dt * 0.6; } /* a shake has a still moment at each end; it still counts */ else if (I.useDown) h.k += 0.17; h.k = max(0, h.k - dt * 0.06);
    if (h.tick <= 0) { h.tick = 0.34; g.audio.play('creak', { pos: h.a.tip, vol: 0.7, rate: rnd(1.2, 2), vary: 0.4 }); I.haptic(0, 0.45, 60); I.haptic(1, 0.45, 60); }
    p.health -= dt * 0.075; p.hurtT = 0; g.fx.hurt = max(g.fx.hurt, 0.34 + 0.1 * sin(h.t * 7)); if (h.t > 1.6) g.seep.noise(); if (p.health <= 0) { this.release(true); g.die('walls'); return; }
    if (h.k >= h.need) this.release(); else if (h.t > 7) { this.release(); g.wound(0.35, 'walls'); }
  }

  // ---- every frame ----
  update(dt) {
    this.t += dt; const g = this.g, P = g.player, h = P.head; this.grabCd -= dt; this.slamCd -= dt; let stare = 0; if (this.held) this.struggle(dt);
    // now and then every eye looks at something behind you instead
    this.glanceT -= dt; this.glance = max(0, this.glance - dt); if (this.glanceT <= 0) { this.glanceT = rnd(9, 19); if (this.watched > 2 && !g.seep.hunting) this.glance = rnd(1, 1.7); }
    const M = g.seep.hunting && !g.seep.lead.gone ? g.seep.lead : null; if (M && sin(this.t * 0.9) > -0.35) this.look.set(M.x, 1.5, M.z); else if (this.glance > 0) this.look.set(h.x - P.fwd.x * 2.6, h.y - 0.1, h.z - P.fwd.z * 2.6); else this.look.set(h.x, h.y, h.z);
    this.eyeSkin.begin(); this.armSkin.begin(); for (const o of this.sites) stare += this.site(o, dt); for (const o of this.extra) stare += this.site(o, dt); this.extra = this.extra.filter((o) => !o.gone); this.eyeSkin.end(); this.armSkin.end();
    this.watched = stare; this.seen += ((stare > 0 ? 1 : 0) - this.seen) * min(1, dt * 2);
    // being watched brings it to you sooner
    if (stare && g.seep.state === 'hidden' && g.phase === 'explore' && g.seep.allowed()) g.seep.wait -= dt * min(1.1, stare * 0.09); if (stare >= 3 && !g.said.eyes && !g.fx.busy) { g.said.eyes = 1; g.say('THE WALLS ARE WATCHING\nyour light makes them shut', 3.4, { sub: 1 }); }
  }
  site(o, dt) {
    const g = this.g, P = g.player, h = P.head; o.d = hypot(o.fx - h.x, o.fz - h.z); if (o.d > 15) { if (o.state !== 'asleep') this.sleep(o); return 0; }
    o.losT -= dt; if (o.losT <= 0) { o.losT = 0.18; o.los = lineOfSight(g.level.map, h.x, h.z, o.fx, o.fz) || lineOfSight(g.level.map, h.x, h.z, o.fx + o.c * 0.7, o.fz - o.s * 0.7) || lineOfSight(g.level.map, h.x, h.z, o.fx - o.c * 0.7, o.fz + o.s * 0.7); }
    o.t += dt; const n = o.eyes.length ? this.eyes(o, dt) : 0; if (o.arms.length) this.arms(o, dt); return n;
  }
  eyes(o, dt) {
    const g = this.g, h = g.player.head, A = g.audio, near = o.kind === 'nest' ? 6.5 : 9, lit = o.los && o.d < 7.5 && g.lit(o.x, o.z); let n = 0;
    if (o.state === 'asleep' && o.los && o.d < near && g.phase !== 'intro') { o.state = 'wake'; o.t = 0; o.eyes.forEach((e, k) => { e.delay = (k ? 0.35 + k * 0.17 : 0) + random() * 0.2 + (o.kind === 'nest' ? 1.5 : 0); e.popped = false; }); }
    else if (o.state === 'wake') { let up = true; for (const e of o.eyes) { e.delay -= dt; if (e.delay <= 0) { e.wantE = 1; if (e.e > 0.72 && !e.popped) { e.popped = true; e.wantO = rnd(0.45, 0.9); A.play('splat', { pos: this.at(o, e.lx, e.ly, 0.1, v), vol: 0.22 + e.R * 2, rate: 2.4 - e.R * 4, vary: 0.4 }); } } if (!e.popped) up = false; } if (up) { o.state = 'search'; o.t = 0; o.hold = rnd(1.1, 2.3); } }
    else if (o.state === 'search') { if (o.t > o.hold && o.los && g.inView(o.x, 1.5, o.z, 0.45)) { o.state = 'stare'; o.t = 0; for (const e of o.eyes) { e.wantO = rnd(1.0, 1.3); e.wantP = 0.95; e.blink = 0; } A.play('snap', { pos: { x: o.x, y: 1.5, z: o.z }, vol: 0.9 }); if (random() < 0.4) A.play('whisper', { pos: { x: o.x, y: 1.5, z: o.z }, vol: 0.7 }); } }
    else if (o.state === 'shut') { if (o.t > o.shutFor && !lit) { o.state = 'wake'; o.t = 0; o.eyes.forEach((e) => { e.delay = random() * 1.6; e.popped = false; e.wantE = 1; }); } }
    if (o.state !== 'asleep' && o.state !== 'shut') { o.burn = lit ? o.burn + dt : max(0, o.burn - dt); if (o.burn > (o.giant ? 1.5 : 0.75)) { o.burn = 0; this.shut(o, rnd(4, 7)); if (o.giant) o.giant = min(o.giant, 0.9); } }
    if (o.giant) { o.giant -= dt; if (o.giant <= 0) { for (const e of o.eyes) { e.wantO = 0; if (e.o < 0.1) e.wantE = 0; } if (o.giant < -2.5) o.gone = true; o.state = 'shut'; o.t = -9; } }
    const stare = o.state === 'stare'; for (const e of o.eyes) {
      e.e += max(-dt * 2.4, min(dt * (o.giant ? 1.1 : 1.6), e.wantE - e.e)); e.next -= dt; e.blink = max(0, e.blink - dt); this.at(o, e.lx, e.ly, e.R * 0.2, v); u.copy(this.look).sub(v); const far = u.length(); this.toLocal(o, u).divideScalar(far || 1);
      if (stare) { // locked on. a tiny tremble, a rare blink, and never all together
        if (e.next <= 0) { e.next = rnd(0.3, 1.1); e.tx = rnd(-0.03, 0.03); e.ty = rnd(-0.03, 0.03); if (random() < 0.05) e.blink = 0.13; } e.want.copy(u); e.want.x += e.tx || 0; e.want.y += e.ty || 0; e.wantP = this.glance > 0 ? 0.25 : lit ? 0.05 : 0.95; n++;
        const lean = !e.hole && e.R > 0.09 && !o.giant && o.kind !== 'nest' && far < 2.4 && !lit ? min(0.3, (2.4 - far) * 0.3) : 0; e.wantOut.copy(u).multiplyScalar(lean); // it leans out for a better look
      } else if (o.state === 'search' || o.state === 'wake') { if (e.next <= 0) { e.next = rnd(0.07, 0.5); const a = random() * 6.28, r = rnd(0.15, 1.15); e.want.set(sin(r) * cos(a), sin(r) * sin(a), cos(r)); if (random() < 0.14) e.blink = 0.12; } }
      if (e.want.z < 0.18) { e.want.z = 0.18; } e.want.normalize(); e.gaze.lerp(e.want, min(1, dt * (stare ? (o.t < 0.3 ? 40 : 13) : 34))).normalize(); e.out.lerp(e.wantOut, min(1, dt * 2.6)); const wo = e.blink > 0 ? 0 : e.wantO * (lit && o.state !== 'shut' ? 0.55 : 1); e.o += (wo - e.o) * min(1, dt * (e.blink > 0 ? 45 : stare ? 16 : 9)); e.pupil += (e.wantP - e.pupil) * min(1, dt * 7); if (e.e > 0.01) this.draw(o, e);
    }
    return o.los && !lit ? n : 0;
  }
  draw(o, e) { const cr = cos(e.roll), sr = sin(e.roll), G = e.gaze; const gx = G.x * cr + G.y * sr, gy = G.y * cr - G.x * sr, ox = e.out.x * cr + e.out.y * sr, oy = e.out.y * cr - e.out.x * sr; this.at(o, e.lx, e.ly, 0, w); this.eyeSkin.put({ iPos: [w.x, w.y, w.z, e.R], iNrm: [o.s, o.c, e.roll, o.layer], iGaze: [gx, gy, G.z, e.pupil], iLid: [ease(min(1, max(0, e.e))), max(0, e.o), e.red, e.seed], iOut: [ox, oy, e.out.z, e.hole ? 1 : 0], iTint: o.tint }); }

  arms(o, dt) {
    const g = this.g, P = g.player, h = P.head, A = g.audio, held = this.held?.o === o, escape = g.phase === 'escape', reach = o.kind === 'nest' ? 5.4 : o.gate ? 10 : 5;
    if (o.state === 'asleep' || (o.arms.length && !o.eyes.length && o.state === 'asleep')) { const go = o.los && g.phase !== 'intro' && g.phase !== 'menu' && (escape ? o.d < 8 : o.ambush ? o.d < 1.75 : o.d < reach); if (go) { o.state = 'grope'; o.t = 0; o.arms.forEach((a, k) => { a.delay = o.ambush ? k * 0.09 : k * 0.22 + random() * 0.3; a.speed = o.ambush || escape ? 6 : rnd(0.7, 1.3); a.torn = false; }); if (o.ambush && !P.safe) { g.glitch(0.5); A.play('sting', { vol: 0.5 }); g.input.haptic(0, 0.8, 120); g.input.haptic(1, 0.8, 120); } } }
    const live = o.kind === 'nest' ? o.arms[0].torn !== undefined && o.state !== 'asleep' : o.state === 'grope'; if (o.slam !== undefined) { o.slam -= dt; if (o.slam < -1.2) o.gone = true; }
    const aggr = 1 + g.aggr * 0.12, wake = live && (o.d < reach + 2.5 || escape); let any = false; this.dt = dt; o.hush = (o.hush || 0) + ((P.still && o.d < 4.2 ? 1 : 0) - (o.hush || 0)) * min(1, dt * (P.still ? 1.6 : 7)); // they feel you move; stand still and they stop to listen
    w.set(h.x, h.y - 0.36, h.z); const mapR = o.kind === 'nest' ? ease(min(1, max(0, (o.nt = (o.nt || 0) + (wake ? dt : -dt) * 1) - 1.4) / 1.5)) : 0; if (o.nt < 0) o.nt = 0; if (o.nt > 4) o.nt = 4;
    for (const a of o.arms) {
      a.hurt = max(0, a.hurt - dt * 0.9); a.cool = max(0, a.cool - dt); a.delay -= dt; this.at(o, a.lx, a.ly, 0, v); u.copy(w).sub(v); const far = u.length(); this.toLocal(o, u).divideScalar(far || 1);
      // light on a hand makes it curl back into the wall
      if (!held && wake && o.los && far < 6 && !o.slam) { const b = g.beam, t = P.lamp && P.battery > 0 ? (a.tip.x - b.pos.x) * b.dir.x + (a.tip.y - b.pos.y) * b.dir.y + (a.tip.z - b.pos.z) * b.dir.z : -1; if (t > 0) { const e = a.tip.distanceTo(b.pos); if (t / e > 0.955) { a.burn = (a.burn || 0) + dt; if (a.burn > 0.4) { a.burn = 0; a.hurt = max(a.hurt, 0.7); a.cool = max(a.cool, rnd(1.6, 3)); } } else a.burn = 0; } }
      const s = a.seed, T = this.t; let ext = 0, on = wake && a.delay <= 0 && a.cool <= 0;
      if (o.slam !== undefined) { on = o.slam > 0; a.aim.set(u.x, u.y, u.z); a.aim.x += (a.lx < 0 ? -1 : 1) * 0.35 + sin(T * 21 + s) * 0.12; a.aim.y += sin(T * 17 + s) * 0.1 + 0.12; ext = on ? min(1, max(0.35, (far - 0.3) / a.scale)) : 0; if (!on) a.speed = 3; }
      else if (held) { on = true; a.aim.copy(u); a.aim.x += sin(T * 9 + s) * 0.08; ext = min(1.06, max(0.4, far / a.scale)); a.speed = 5; }
      else if (o.kind === 'nest') { const close = 1 - mapR; a.aim.set(cos(a.ring) * (0.8 * mapR - 1.15 * close) + sin(T * 1.3 + s) * 0.18, sin(a.ring) * (0.8 * mapR - 1.15 * close) + cos(T * 1.1 + s) * 0.18, 0.62 + close * 0.35); ext = 0.72 + 0.2 * mapR + 0.06 * sin(T * 2 + s); if (mapR > 0.9 && far < 1.9) { a.aim.lerp(u, 0.75); ext = 1; } }
      else {
        const pull = max(0, min(1, (3.8 - far) / 1.6)), lunge = max(0, min(1, (1.7 - far) / 0.6)), hush = o.hush * (1 - lunge * 0.6), loud = 1 - hush * 0.8; a.tt = (a.tt || 0) + dt * loud; const Q = a.tt;
        a.modeT -= dt; if (a.modeT <= 0) { a.mode = a.mode === 'reach' && random() < 0.55 ? 'feel' : 'reach'; a.modeT = a.mode === 'feel' ? rnd(1.8, 3.6) : rnd(2.5, 6); }
        if (a.mode === 'feel' && pull < 0.6) { const g = Q * 0.9 + s, pat = max(0, sin(Q * 5.2 + s)) ** 3; a.aim.set(cos(g) * 1.1, sin(g * 0.8 + 1) * 0.8 - 0.15, 0.3 + pat * 0.22); ext = 0.84; a.rate = 1.1; } // pats its way along the wallpaper
        else { a.aim.set(sin(Q * 0.83 + s) * 0.5 + sin(Q * 2.1 + s * 2) * 0.16, 0.05 + sin(Q * 0.67 + s * 1.7) * 0.42, 1); a.aim.normalize().lerp(u, pull * 0.85); ext = 0.78 + 0.1 * sin(Q * 1.4 + s) + lunge * 0.14; a.rate = 0.9 + pull * 1.9; }
        a.rate *= loud; if (far > 2.4) a.armed = false; if (lunge > 0.1 && !a.armed && on) { a.armed = true; a.wind = 0.2; } // draws back, then strikes
        if (a.wind > 0) { a.wind -= dt; ext *= 0.7; if (a.wind <= 0) a.snap = 0.45; } a.snap = max(0, a.snap - dt);
      }
      a.want = on ? ext : 0; const rate = a.hurt > 0.2 ? 5 : a.snap > 0 ? 5.5 : a.wind > 0 ? 2.6 : a.speed * (a.want > a.ext ? 1 : 1.6) * aggr; a.ext += max(-rate * dt, min(rate * dt, a.want - a.ext)); if (a.ext < 0.01 && !on) { a.hole.wantE = 0; } if (on && !a.torn) { a.torn = true; if (a.speed < 5) A.play('tear', { pos: v, vol: 0.55, rate: rnd(0.8, 1.2) }); }
      const H = a.hole; H.wantE = a.ext > 0.02 || on ? 1 : 0; H.e += max(-dt * 1.2, min(dt * max(2.5, a.speed * 3), H.wantE - H.e)); H.wantO = a.ext > 0.05 ? 1.12 : 0; H.o += (H.wantO - H.o) * min(1, dt * 9); if (H.e > 0.01) { any = true; this.draw(o, H); } else if (!on) a.torn = false;
      if (a.ext <= 0.01) continue; any = true;
      if (a.aim.z < 0.35) a.aim.z = 0.35; a.aim.normalize(); const calm = min(1, a.ext * 1.6); if (calm < 1) a.aim.lerp(OUT, 1 - calm).normalize(); a.dir.lerp(a.aim, min(1, dt * (held || a.speed > 5 || a.snap > 0 ? 11 : 3.4))).normalize();
      a.t += dt * a.rate * (a.hurt > 0.3 ? 4 : 1); if (a.t >= 1) { a.t = 0; a.a = a.b; a.b = this.pick(a); if (!held && a.want > 0.9 && random() < 0.25) A.play('creak', { pos: a.tip, vol: 0.28, rate: rnd(1.6, 2.6) }); }
      this.pose(o, a, v); if (!held) this.touch(o, a);
    }
    if (o.kind !== 'nest' && !any && o.state === 'grope' && (o.d > reach + 3 || (o.ambush && o.t > 3))) { o.state = 'asleep'; o.t = 0; if (o.ambush) { o.ambush = false; } }
  }
  /** The next pose is usually a close one, so fingers flex instead of smearing across; now and then the whole hand convulses. */
  pick(a) { const N = this.armSkin.next[a.a], wild = random() < 0.12; if (wild) a.t = 0.35; return N[wild ? (random() * N.length) | 0 : (random() * 5) | 0]; }
  /** Turns the arm so its palm (which is not straight above the shoulder) points along `dir`. */
  pose(o, a, base) {
    const S = this.armSkin, k = ease(min(1, max(0, a.t * 1.5 - 0.42))), pa = S.palms[a.a], pb = S.palms[a.b]; u.copy(pa).lerp(pb, k); u.x += a.bx * u.y * u.y; u.z += a.bz * u.y * u.y; const len = u.length(); w.copy(u).divideScalar(len); q.setFromUnitVectors(w, a.dir); q2.setFromAxisAngle(a.dir, a.roll); q.premultiply(q2); q2.setFromAxisAngle(UP, o.r); q.premultiply(q2);
    a.tip.copy(u); a.tip.y -= (1 - a.ext) * 1.1; a.tip.applyQuaternion(q).multiplyScalar(a.scale).add(base); // the arm is a whip: when the shoulder turns, the hand is dragged behind and swings past
    const dt = this.dt || 1 / 72, D = v2.copy(a.dir).sub(a.was).divideScalar(max(dt, 0.004)); a.was.copy(a.dir); if (D.length() > 30) D.set(0, 0, 0); D.applyAxisAngle(UP, o.r).applyQuaternion(q2.copy(q).invert()); const lim = (n) => max(-0.34, min(0.34, n)), wx = lim(-D.x * 0.085) + sin(this.t * 1.1 + a.seed) * 0.12, wz = lim(-D.z * 0.085) + cos(this.t * 0.9 + a.seed) * 0.12; for (let i = 0, h = dt / 2; i < 2; i++) { a.vx += ((wx - a.bx) * 95 - a.vx * 8.5) * h; a.bx += a.vx * h; a.vz += ((wz - a.bz) * 95 - a.vz * 8.5) * h; a.bz += a.vz * h; }
    S.put({ iPos: [base.x, base.y, base.z, a.scale], iQuat: [q.x, q.y, q.z, q.w], iPose: [a.a, a.b, min(1, a.t), a.skin], iLook: [a.ext, a.hurt, a.seed, a.front], iBend: [a.bx, a.bz, o.s, o.c] }); w.set(this.g.player.head.x, this.g.player.head.y - 0.36, this.g.player.head.z);
  }
  touch(o, a) { const g = this.g, h = g.player.head; if (this.held || this.grabCd > 0 || o.slam !== undefined || a.ext < 0.6 || a.hurt > 0.1 || g.cab || g.player.safe || (g.phase !== 'explore' && g.phase !== 'escape') || g.player.frozen) return; if (a.tip.y < h.y + 0.15 && a.tip.y > h.y - 1.35 && hypot(a.tip.x - h.x, a.tip.z - h.z) < 0.23) this.grab(o, a); }

  /** The death: arms close over the lens from every side. */
  engulf(t, F) {
    this.eyeSkin.begin(); this.armSkin.begin(); if (!this.ring) this.ring = Array.from({ length: 14 }, (_, k) => { const a = new Arm(0, 0, 0.66); a.ring = (k / 14) * 2 * PI + rnd(-0.15, 0.15); a.delay = random() * 0.35; a.front = 1; a.rate = 5; return a; }); const r = Math.atan2(F.x, F.z), o = { r, s: sin(r), c: cos(r), x: F.hx, z: F.hz }; this.t += 1 / 72; this.dt = 1 / 72;
    for (const a of this.ring) { const k = min(1, max(0, (t - a.delay) * 3.2)); if (k <= 0) continue; a.ext = 0.25 + 0.75 * ease(k); a.t += 0.045; if (a.t >= 1) { a.t = 0; a.a = a.b; a.b = (random() * 12) | 0; } const x = cos(a.ring), y = sin(a.ring), d = 0.86 - 0.3 * ease(min(1, t / 1.1)); a.dir.set(-x, -y, 0.06 - 0.12 * k).normalize(); this.at(o, x * 0.74, F.hy + y * 0.68, d, v); this.pose(o, a, v); }
    this.eyeSkin.end(); this.armSkin.end();
  }
}
