import { GooSkin } from './gooSkin.js';
import { newPose, solvePose } from './pose.js';
import { steer, lineOfSight, idx, Z, NOPATH } from '../world/map.js';

const angTo = (a, b) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };
const dirOut = { x: 0, z: 0 };

/** One body of the thing. It is always goo; sometimes the goo is standing up. */
class Body {
  constructor(g, i) { this.g = g; this.i = i; this.skin = new GooSkin({ seed: i * 1.73 + 0.4 }); g.scene.add(this.skin.mesh); this.p = newPose(); this.p.seed = i * 1.73 + 0.4; this.p.melt = 1; this.want = 1; this.rate = 1; this.disguise = 0; this.wantDis = 0; this.stun = 0; this.hit = 0; this.v = 0; this.trail = 0; this.p.time = i * 7; }
  get up() { return this.p.melt < 0.35; } get gone() { return this.p.melt > 0.985 && this.want === 1; } get x() { return this.p.x; } get z() { return this.p.z; }
  dist() { const h = this.g.player.head; return Math.hypot(h.x - this.p.x, h.z - this.p.z); }
  rise(x, z, yaw, { dis = 0, rate = 0.8, quiet = false } = {}) { const p = this.p; p.x = x; p.y = 0; p.z = z; p.yaw = yaw; p.scale = 1; p.lean = 0; p.melt = 0.985; p.st = null; this.want = 0; this.rate = rate; this.disguise = this.wantDis = dis; this.stun = 0; this.v = 0; p.reach = p.mouth = p.crawl = p.raise = p.stretch = p.look = 0; this.g.level.splat(x, z, 0.9, 0.9); if (!quiet) this.g.audio.play('rise', { pos: { x, y: 0.3, z }, vol: 0.9, rate: 0.8 + rate * 0.4 }); }
  sink(rate = 1.1, quiet = false) { if (this.want === 1) return; this.want = 1; this.rate = rate; if (!quiet) this.g.audio.play('splat', { pos: { x: this.p.x, y: 0.4, z: this.p.z }, vol: 0.8 }); }
  walk(field, speed, dt, side = 0) {
    const g = this.g, p = this.p; if (this.stun > 0 || p.melt > 0.25) speed = 0; const h = g.player.head, d = this.dist(); steer(g.level.map, field, p.x, p.z, dirOut); let dx = dirOut.x, dz = dirOut.z;
    if (d < 3.2 && lineOfSight(g.level.map, p.x, p.z, h.x, h.z, g.level.blocked)) { dx = (h.x - p.x) / (d || 1); dz = (h.z - p.z) / (d || 1); } if (side && d > 2.5) { const k = side * 0.45 * Math.sin(p.time * 0.9 + this.i); const q = dx; dx -= dz * k; dz += q * k; }
    for (const o of this.g.seep.bodies) if (o !== this && !o.gone) { const ex = p.x - o.p.x, ez = p.z - o.p.z, l = Math.hypot(ex, ez); if (l < 1 && l > 0.01) { dx += (ex / l) * (1 - l); dz += (ez / l) * (1 - l); } }
    this.v += (speed - this.v) * Math.min(1, dt * 4); if (dx || dz) p.yaw += angTo(p.yaw, Math.atan2(dx, dz)) * Math.min(1, dt * 7); const pos = { x: p.x + Math.sin(p.yaw) * this.v * dt, z: p.z + Math.cos(p.yaw) * this.v * dt }; if (d > 0.6) { g.level.collide(pos, 0.28); p.x = pos.x; p.z = pos.z; }
  }
  update(dt) {
    const p = this.p, g = this.g, vis = !this.gone; this.skin.mesh.visible = vis; if (!vis) { p.melt = 1; this.v = 0; return; }
    p.time += dt; const s = Math.sign(this.want - p.melt); p.melt += s * dt * this.rate; if (s > 0 ? p.melt > this.want : p.melt < this.want) p.melt = this.want; this.stun = Math.max(0, this.stun - dt); if (this.stun > 0 && this.want === 0) p.melt = Math.min(0.62, p.melt + dt * 3.2);
    p.speed = this.v; this.hit = Math.max(0, this.hit - dt * 1.8); this.disguise += (this.wantDis - this.disguise) * Math.min(1, dt * 1.6); p.suit = this.disguise > 0.5 ? 1 : Math.max(0, p.suit - dt * 1.2);
    const u = this.skin.uniforms; u.uDisguise.value = this.disguise; u.uHit.value = this.hit; u.uRipple.value = 0.018 + p.melt * 0.03 + this.hit * 0.03 + p.jolt * 0.012; u.uDrip.value = 0.5 + p.melt * 0.8; const h = g.player.head; p.tx = h.x; p.ty = h.y; p.tz = h.z; solvePose(this.skin, p); if (this.disguise > 0.6) u.uEyes.value *= 0.15;
    this.trail += dt; if (this.trail > 0.14 && this.disguise < 0.5) { this.trail = 0; g.level.splat(p.x, p.z, 0.45 + this.v * 0.05, 0.55 + Math.random() * 0.3); }
    if (p.steps !== this.stepK) { const k = this.stepK; this.stepK = p.steps; if (k !== undefined && this.v > 0.6 && p.melt < 0.3) { g.audio.play('wetstep', { pos: { x: p.x, y: 0.1, z: p.z }, vol: 0.55 + this.v * 0.1, vary: 0.35 }); } }
    if (this.disguise < 0.5) g.level.darkness.push({ x: p.x, z: p.z, r: 6, k: 0.62 * (1 - p.melt) });
  }
}

/** The mind behind the bodies: it waits, imitates, hunts, and comes apart into people. */
export class Seep {
  constructor(g) { this.g = g; this.bodies = [0, 1, 2].map((i) => new Body(g, i)); this.state = 'hidden'; this.t = 0; this.wait = 26; this.lost = 0; this.hits = 0; this.hunts = 0; this.crew = 1; }
  start(audio) { this.loop = audio.loop('goo', { pos: { x: 0, y: 1, z: 0 }, vol: 0, ref: 1.6 }); this.breath = audio.loop('breath', { pos: { x: 0, y: 1.5, z: 0 }, vol: 0, ref: 1.1 }); }
  get lead() { return this.bodies[0]; } get hunting() { return this.state === 'hunt' || this.state === 'escape'; }
  set(s) { this.state = s; this.t = 0; }
  hide(wait) { for (const b of this.bodies) b.sink(1.2, b.gone); this.set('hidden'); this.wait = wait ?? Math.max(9, 34 - this.g.aggr * 8) * (0.7 + Math.random() * 0.6) * this.g.options.calmness; }
  allowed() { const z = this.g.player.zone(); return !this.g.player.safe && z !== Z.START && !(z === Z.DRAIN && !this.g.done.drain) && !(z === Z.CARNIVAL && !this.g.done.carnival) && z !== Z.SOURCE; }
  noise(x, z) { if (this.state === 'hidden' && this.allowed()) this.wait = Math.min(this.wait, 2.5); }
  startHunt(near) { const s = near || this.g.spot(9, 17, { los: false }) || this.g.spot(6, 22, {}); if (!s) { this.wait = 4; return; } if (!near) this.lead.rise(s.x, s.z, Math.random() * 6, { rate: 0.75 }); this.hunts++; this.crew = 1; this.hits = 0; this.lost = 0; this.set('hunt'); this.g.audio.play('sting', { vol: 0.55 }); }
  stalk() { const s = this.g.spot(8, 15, { los: true, ahead: true }) || this.g.spot(8, 15, { los: true }); if (!s) return false; const h = this.g.player.head, away = Math.random() < 0.5, y = Math.atan2(h.x - s.x, h.z - s.z); this.lead.rise(s.x, s.z, away ? y + Math.PI : y, { dis: 1, rate: 3, quiet: true }); this.lead.p.melt = 0; this.set('stalk'); return true; }
  crowd() { const s = this.g.spot(9, 16, { los: true, ahead: true }); if (!s) return false; const h = this.g.player.head; this.bodies.forEach((b, i) => { const p = { x: s.x + (i - 1) * 0.72, z: s.z + (i % 2) * 0.5 }; this.g.level.collide(p, 0.3); b.rise(p.x, p.z, Math.atan2(s.x - h.x, s.z - h.z) + (i - 1) * 0.15, { dis: 1, rate: 4, quiet: true }); b.p.melt = 0; }); this.set('crowd'); return true; }
  // stands up right behind you while you are busy with a cabinet
  behind() { if (this.state !== 'hidden') return false; const { head: h, fwd: f } = this.g.player, p = { x: h.x - f.x * 1.9, z: h.z - f.z * 1.9 }; const l = Math.hypot(f.x, f.z) || 1; p.x = h.x - (f.x / l) * 1.9; p.z = h.z - (f.z / l) * 1.9; if (!this.g.level.map.open[idx(p.x | 0, p.z | 0)]) return false; this.g.level.collide(p, 0.3); this.lead.rise(p.x, p.z, Math.atan2(h.x - p.x, h.z - p.z), { rate: 0.55, quiet: true }); this.set('behind'); return true; }
  burst() {
    const { head: h } = this.g.player, U = this.g.beam; let any = false; for (const b of this.bodies) { if (b.gone) continue; const dx = b.x - U.pos.x, dz = b.z - U.pos.z, d = Math.hypot(dx, dz), l = Math.hypot(U.dir.x, U.dir.z) || 1, dot = (dx * U.dir.x + dz * U.dir.z) / (d * l || 1);
      if (d < 7.5 && (dot > 0.72 || d < 1.3) && lineOfSight(this.g.level.map, h.x, h.z, b.x, b.z)) { any = true; b.hit = 1; b.stun = 2.6 - this.g.aggr * 0.25; b.wantDis = 0; b.disguise = Math.min(b.disguise, 0.4); b.p.reach = 0; this.g.audio.play('scream', { pos: { x: b.x, y: 1.5, z: b.z }, vol: 0.45, rate: 1.35 }); this.g.level.splat(b.x, b.z, 1.4, 1); this.g.fx.spray(b.x, 1.1, b.z, 26); } }
    if (!any) return; if (this.state === 'stalk' || this.state === 'crowd' || this.state === 'behind') { this.hide(14); return; } if (this.state === 'hunt') { this.hits++; if (this.hits >= 2 + Math.floor(this.g.aggr / 1.5)) { this.hide(); this.g.say('it lets go... for now', 2.5); } else if (this.crew < 3 && this.g.aggr >= 1) this.split(); }
  }
  // it comes apart, and every piece stands up as somebody
  split() { const b = this.bodies[this.crew]; if (!b.gone) return; const L = this.lead, a = Math.random() * 6.28, p = { x: L.x + Math.cos(a) * 0.9, z: L.z + Math.sin(a) * 0.9 }; this.g.level.collide(p, 0.3); b.rise(p.x, p.z, L.p.yaw, { rate: 0.65 }); this.crew++; this.g.audio.play('whisper', { pos: { x: p.x, y: 1.5, z: p.z }, vol: 1 }); }
  update(dt) {
    const g = this.g, h = g.player.head, L = this.lead; this.t += dt; const F = g.playerField, d = L.dist(); const seen = !L.gone && lineOfSight(g.level.map, L.x, L.z, h.x, h.z); const look = seen && g.inView(L.x, 1.4, L.z, 0.88);
    if (this.state === 'hidden') { if (g.active && this.allowed()) this.wait -= dt * (g.carried ? 1.35 : 1); if (this.wait <= 0 && g.active) { if (!this.allowed()) this.wait = 5; else { const r = Math.random(); if (this.hunts === 0 && !this.shown) { this.shown = this.stalk(); if (!this.shown) this.wait = 1.5; } else if (r < 0.3 && this.stalk()) { /* watching */ } else if (r < 0.42 && g.aggr >= 1 && this.crowd()) { /* counting */ } else this.startHunt(); } } }
    else if (this.state === 'stalk') {
      const p = L.p; if (look) this.seenT = (this.seenT || 0) + dt; if (d < 6.2 || this.seenT > 3.2 || (look && d < 9 && g.lit(L.x, L.z) && this.seenT > 1.1)) { this.seenT = 0; if (this.hunts === 0 || Math.random() < 0.55) { L.wantDis = 0; p.look = 1; this.set('reveal'); g.audio.play('creak', { pos: { x: L.x, y: 1.6, z: L.z }, vol: 1.2 }); } else { L.wantDis = 0; this.hide(18); g.glitch(0.35); } } else if (this.t > 16 || d > 20) this.hide(12); else p.twitch = this.seenT > 1 ? 0.7 : 0; }
    else if (this.state === 'reveal') { const p = L.p; p.twitch = 1; p.yaw += angTo(p.yaw, Math.atan2(h.x - L.x, h.z - L.z)) * dt * 2.4; p.mouth = Math.min(1, Math.max(0, this.t - 0.9) * 1.6); p.stretch = Math.min(0.5, this.t * 0.3); if (this.t > 1.9) { p.twitch = 0.25; g.audio.play('scream', { pos: { x: L.x, y: 1.6, z: L.z }, vol: 1.1 }); g.glitch(0.6); this.startHunt(L); } }
    else if (this.state === 'crowd') { const n = Math.min(1, this.t / 5); this.bodies.forEach((b, i) => { b.p.twitch = n * 0.8; if (this.t > 3.5 + i * 0.4) { b.p.look = Math.min(1, b.p.look + dt * 3); } }); if (d < 6 || this.t > 7.5) { g.blackout(0.9); for (const b of this.bodies) b.p.melt = b.want = 1; this.set('hidden'); this.wait = d < 6 ? 1.2 : 12; } }
    else if (this.state === 'behind') { const p = L.p; p.look = 1; p.twitch = 0.5; p.stretch = Math.min(0.6, this.t * 0.12); p.lean = Math.min(0.32, this.t * 0.05); p.x += Math.sin(p.yaw) * dt * (d > 1.25 ? 0.12 : 0); p.z += Math.cos(p.yaw) * dt * (d > 1.25 ? 0.12 : 0); this.faced = look ? (this.faced || 0) + dt : 0; if (this.faced > 0.12 && !this.sprung) { this.sprung = true; p.mouth = 1; g.audio.play('sting', { vol: 0.9 }); g.glitch(0.7); } if ((this.sprung && this.faced > 0.75) || this.t > 20 || d > 4) { const go = this.sprung && g.aggr >= 2 && Math.random() < 0.45; this.sprung = false; this.faced = 0; p.lean = 0; if (go) this.startHunt(L); else this.hide(20); } }
    else if (this.state === 'hunt' || this.state === 'escape') {
      const esc = this.state === 'escape'; if (!esc && g.player.safe) { this.set('door'); return; } const far = F[idx(L.x | 0, L.z | 0)]; if (!seen) this.lost += dt; else this.lost = Math.max(0, this.lost - dt * 2);
      if (!esc && (this.lost > 8 || this.t > 46 || far === NOPATH)) { this.hide(); g.say('...it lost you', 2); return; } if (esc && far > 17 && far !== NOPATH && L.stun <= 0) { const s = g.spot(8, 11, { los: false }) || g.spot(7, 12, {}); if (s) L.rise(s.x, s.z, 0, { rate: 1.6 }); }
      const top = Math.min(esc ? 3.75 : 3.6, 2.75 + g.aggr * 0.18 + this.t * 0.03) * g.options.speed; if (!esc && this.t > 7 && this.crew === 1 && g.aggr >= 2) this.split(); if (esc && this.crew < 3 && this.t > 3 * this.crew) this.split();
      this.bodies.forEach((b, i) => { if (b.gone) return; const bd = b.dist(), p = b.p; b.walk(F, top * (1 - i * 0.07), dt, i ? (i === 1 ? 1 : -1) : 0); p.look = Math.min(1, p.look + dt * 2); p.gaunt = 0.5; const near = Math.max(0, 1 - bd / 4.2); p.reach += (near - p.reach) * Math.min(1, dt * 5); p.mouth += (0.25 + near * 0.75 - p.mouth) * Math.min(1, dt * 5); p.stretch += (near * 0.7 - p.stretch) * dt * 3; p.twitch = 0.3; p.crawl += ((i === 1 && g.aggr >= 2 ? 1 : 0) - p.crawl) * Math.min(1, dt * 2); if (bd < 0.92 && b.up && b.stun <= 0) g.grabbed(b); }); }
    else if (this.state === 'door') { this.bodies.forEach((b, i) => { if (b.gone) return; const p = b.p, bd = b.dist(); b.v = 0; p.look = 1; p.reach *= 1 - dt; p.mouth *= 1 - dt * 0.6; p.twitch = 0.9; p.yaw += angTo(p.yaw, Math.atan2(h.x - p.x, h.z - p.z)) * dt * 3; if (g.level.map.zone[idx(p.x | 0, p.z | 0)] === Z.SAFE || i) b.sink(1.6); else if (bd > 5) b.walk(F, 1.2, dt); }); if (this.t > 5.5 || !g.player.safe) { if (g.player.safe) this.hide(14); else { this.set('hunt'); } } }
    else if (this.state === 'finale') { this.bodies.forEach((b, i) => { if (b.gone) return; const p = b.p, bd = b.dist(), near = Math.max(0, 1 - bd / 3); b.walk(F, (1.15 + g.valves * 0.32) * g.options.speed, dt, i - 1); p.look = 1; p.raise = Math.max(0, p.raise - dt * 0.4); p.reach += (Math.max(0.25, near) - p.reach) * dt * 3; p.mouth += (near - p.mouth) * dt * 4; p.twitch = 0.6; p.crawl = i === 2 ? 1 : 0; if (bd < 0.9 && b.up && b.stun <= 0) g.grabbed(b); }); }
    for (const b of this.bodies) b.update(dt); const vis = !L.gone, dis = L.disguise > 0.5; this.loop?.move(L.x, 0.8, L.z); this.breath?.move(L.x, 1.6, L.z); this.loop?.vol(vis && !dis ? 0.9 : 0); this.breath?.vol(vis && !dis ? 0.8 : 0);
  }
  threat() { let t = 0; if (['stalk', 'crowd', 'behind'].includes(this.state)) return this.state === 'behind' ? 0.35 : 0.15; for (const b of this.bodies) if (!b.gone) t = Math.max(t, 1 - b.dist() / 18); return Math.max(0, t); }
  reset(wait) { for (const b of this.bodies) { b.p.melt = b.want = 1; b.stun = 0; b.update(0); } this.set('hidden'); this.wait = wait; this.crew = 1; this.sprung = false; }
}
export { angTo };
