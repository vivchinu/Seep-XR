import * as THREE from 'three';
import { Creature, own } from './assets.js';
import { steer, lineOfSight, idx, Z, NOPATH, roomBounds } from '../world/map.js';
import { angTo } from './seep.js';

const o = { x: 0, z: 0 }, NECK = ['neck1', 'neck2', 'neck3', 'head_'];
/** Slumped on the stage like a broken prop. It turns its head when you are not looking. */
export class BigTop {
  constructor(g, asset) { this.g = g; const c = (this.c = new Creature(asset, { scale: 1.55, share: true })); g.scene.add(c.root); this.run = c.clip('HallwayChase', 1.05, 3.15); this.reset(); }
  reset() { const r = this.c.root; r.position.set(56, 0.48, 29.4); r.rotation.y = 0; this.state = 'prop'; this.c.play('PlenumSearchIdle', { speed: 0.12, fade: 0 }); this.c.em(0.12); this.c.upright(); this.look = [0, 0]; this.v = 0; this.stun = 0; this.t = 0; }
  wake() { this.state = 'wake'; this.t = 0; this.c.play('Jumpscare', { speed: 0.9, loop: false }); this.c.em(1.6); this.g.audio.play('roar', { pos: this.c.root.position, vol: 1.6, ref: 4 }); }
  burst() { if (this.state === 'chase' && this.dist() < 7 && this.g.inView(this.c.root.position.x, 1, this.c.root.position.z, 0.7)) { this.stun = 1.5; this.g.audio.play('honk', { pos: this.c.root.position, vol: 1.2, rate: 0.6 }); } }
  dist() { const h = this.g.player.head, p = this.c.root.position; return Math.hypot(h.x - p.x, h.z - p.z); }
  update(dt) {
    const g = this.g, r = this.c.root, p = r.position, h = g.player.head, d = this.dist(); r.visible = this.state !== 'gone' && (this.state !== 'prop' || d < 24); if (!r.visible) return; this.t += dt;
    if (this.state === 'prop') { const seen = g.inView(p.x, 1.2, p.z, 0.6) && lineOfSight(g.level.map, h.x, h.z, p.x, p.z + 1.7); if (!seen && d < 16) { const a = Math.max(-0.9, Math.min(0.9, Math.atan2(h.x - p.x, h.z - p.z))), k = angTo(r.rotation.y + this.look[0], a); if (Math.abs(k) > 0.2) { r.rotation.y = a * 0.35; this.look = [a * 0.65, 0.12]; if (g.player.zone() === Z.CARNIVAL) g.audio.play('creak', { pos: p, vol: 0.9, rate: 0.7 }); } } this.c.mixer.update(dt); this.c.gaze(this.look[0], this.look[1], NECK); return; } // only ever moves while nobody is watching
    if (this.state === 'wake') { r.rotation.y += angTo(r.rotation.y, Math.atan2(h.x - p.x, h.z - p.z)) * dt * 3; if (this.t > 1.9) { this.state = 'chase'; this.t = 0; this.c.play(this.run, { speed: 1.5 }); g.say('RUN', 1.6); } }
    else if (this.state === 'chase') { this.stun -= dt; const F = g.playerField; steer(g.level.map, F, p.x, p.z, o); const far = F[idx(p.x | 0, p.z | 0)], hop = far === NOPATH && this.t < 5; if (d < 3 || hop) { o.x = (h.x - p.x) / d; o.z = (h.z - p.z) / d; } const top = this.stun > 0 ? 0 : (2.7 + Math.min(0.75, this.t * 0.06)) * g.options.speed; this.v += (top - this.v) * dt * 4; if (o.x || o.z) r.rotation.y += angTo(r.rotation.y, Math.atan2(o.x, o.z)) * Math.min(1, dt * 6); p.x += Math.sin(r.rotation.y) * this.v * dt; p.z += Math.cos(r.rotation.y) * this.v * dt; const q = { x: p.x, z: p.z }; if (p.y < 0.1 && !hop) { g.level.collide(q, 0.45); p.x = q.x; p.z = q.z; } p.y = Math.max(0, p.y - (p.z > 31 || p.x < 51 || p.x > 61 ? dt * 2 : 0));
      this.st = (this.st || 0) + this.v * dt; if (this.st > 0.8) { this.st = 0; this.c.dip(0.42); g.audio.play('clunk', { pos: p, vol: 1.1, vary: 0.4, ref: 2.5 }); if (d < 9) { g.input.haptic(0, 0.4 * (1 - d / 9), 40); g.input.haptic(1, 0.4 * (1 - d / 9), 40); } } g.level.darkness.push({ x: p.x, z: p.z, r: 5, k: 0.6 });
      if (d < 1.45 && this.stun <= 0) return g.die('bigtop'); if (g.player.safe || this.t > 34 || (!hop && far > 34)) { this.state = 'leave'; this.t = 0; g.audio.play('roar', { pos: p, vol: 1, rate: 0.8, ref: 3 }); } }
    else if (this.state === 'leave') { p.y += dt * 2.6; if (this.t > 1.4) { this.state = 'gone'; g.audio.play('clunk', { pos: p, vol: 1.4, rate: 0.5, ref: 4 }); } }
    this.c.heavy(dt, this.state === 'chase' ? this.v : 0, { bank: 0.045, pitch: 0.02, perMetre: this.state === 'chase' ? 0.5 : 0 }); this.c.mixer.update(dt); { const t = angTo(r.rotation.y, Math.atan2(h.x - p.x, h.z - p.z)), k = Math.min(1, dt * 5), on = this.state === 'chase' && this.stun <= 0 ? 1 : 0, L = this.look; L[0] += (Math.max(-1.1, Math.min(1.1, t)) * on + (this.stun > 0 ? Math.sin(this.t * 31) * 0.35 : 0) - L[0]) * k; L[1] += ((on ? Math.max(-0.4, Math.min(0.3, (h.y - 1.5) / Math.max(1, d))) : 0) - L[1]) * k; this.c.gaze(L[0], L[1], NECK); }
  }
  threat() { return this.state === 'chase' ? Math.max(0.4, 1 - this.dist() / 16) : this.state === 'wake' ? 0.9 : 0; }
}

/** Asleep in the middle of the drain. Wade past while it snores; hold still when its eyes open. */
export class Cabin {
  constructor(g, asset) { this.g = g; const c = (this.c = new Creature(asset, { scale: 1.3, share: true })); c.root.position.set(12.5, 0, 12); g.scene.add(c.root); g.level.solid(10.7, 10.4, 14.3, 13.6, 3); this.reset(); }
  reset() { this.state = 'sleep'; this.t = 0; this.len = 6; this.seen = 0; this.c.root.position.set(12.5, 0, 12); this.sleepClip ||= this.c.clip('Idle', 0, 2.2); this.c.play(this.sleepClip, { speed: 0.35, fade: 0 }); this.c.em(0.05); this.k = 0; }
  start(a) { this.snore = a.loop('snore', { pos: { x: 12.5, y: 1, z: 12 }, vol: 0, ref: 3 }); } get awake() { return this.state === 'awake' || (this.state === 'waking' && this.t > 0.75); }
  update(dt) {
    const g = this.g, r = this.c.root, h = g.player.head, here = g.player.zone() === Z.DRAIN, d = Math.hypot(h.x - r.position.x, h.z - r.position.z); r.visible = d < 26; this.snore?.vol(this.state === 'sleep' && d < 24 ? 1.1 : 0, 0.3); if (!r.visible) return; this.t += dt; const wantK = this.awake ? 1 : 0; this.k += (wantK - this.k) * dt * 6; this.c.em(0.05 + this.k * 1.3);
    if (this.state === 'sleep') { if (here && this.t > this.len && g.active) { this.state = 'waking'; this.t = 0; this.c.play('Idle_Awake', { fade: 0.9 }); g.audio.play('creak', { pos: r.position, vol: 1.8, rate: 0.6, ref: 5 }); g.audio.play('roar', { pos: r.position, vol: 0.6, rate: 0.55, ref: 4, delay: 0.2 }); g.input.haptic(0, 0.5, 200); g.input.haptic(1, 0.5, 200); if (!this.told) { this.told = true; g.say("ITS EYES ARE OPEN. DON'T MOVE.", 3); } } }
    else if (this.state === 'waking' && this.t > 1.15) { this.state = 'awake'; this.t = 0; this.len = 2.6 + Math.random() * 1.8; this.seen = 0; }
    else if (this.state === 'awake') { r.rotation.y += angTo(r.rotation.y, Math.atan2(h.x - r.position.x, h.z - r.position.z)) * dt * 1.6; if (here && !g.player.still) this.seen += dt; else this.seen = Math.max(0, this.seen - dt * 0.5); if (this.seen > 0.1) g.glitch(Math.min(0.5, this.seen)); if (this.seen > 0.5 * g.options.calmness) { this.state = 'attack'; this.t = 0; this.c.play('Run', { fade: 0.12, speed: 1.4 }); g.audio.play('roar', { pos: r.position, vol: 2, ref: 6 }); } else if (this.t > this.len || !here) { this.state = 'sleep'; this.t = 0; this.len = (5.5 + Math.random() * 5) * Math.sqrt(g.options.calmness) * (g.done.drain ? 0.75 : 1); this.c.play(this.sleepClip, { speed: 0.35, fade: 1.2 }); } }
    else if (this.state === 'attack') { const a = Math.atan2(h.x - r.position.x, h.z - r.position.z); r.rotation.y += angTo(r.rotation.y, a) * dt * 9; const s = Math.min(9, 3 + this.t * 9) * dt; if (d > 2.7) { r.position.x += Math.sin(a) * s; r.position.z += Math.cos(a) * s; } else return g.die('cabin'); }
    this.c.mixer.update(dt);
  }
  threat() { return this.state === 'attack' ? 1 : this.awake && this.g.player.zone() === Z.DRAIN ? 0.7 : 0; }
}

/** Old CRTs are dumped everywhere. Some of them have legs. */
export class Mimic {
  constructor(g, asset, x, z, yaw) { this.g = g; this.home = [x, z, yaw]; const c = (this.c = new Creature(asset, { scale: 0.62, turn: -Math.PI / 2 })); g.scene.add(c.root); this.reset(); }
  reset() { const [x, z, y] = this.home; this.c.root.position.set(x, 0, z); this.c.root.rotation.y = y; this.c.play('Hidden', { fade: 0 }); this.state = 'hidden'; this.t = 0; this.near = 0; this.v = 0; this.c.upright(); this.c.em(0.35); this.c.mixer.update(0); }
  dist() { const h = this.g.player.head, p = this.c.root.position; return Math.hypot(h.x - p.x, h.z - p.z); }
  burst() { if (['chase', 'open'].includes(this.state) && this.dist() < 6 && this.g.inView(this.c.root.position.x, 0.5, this.c.root.position.z, 0.7)) { this.state = 'dead'; this.t = 0; this.c.play('Death', { loop: false, fade: 0.1, speed: 1.3 }); this.c.em(2); const p = this.c.root.position; this.g.audio.play('chatter', { pos: p, vol: 1.3, rate: 0.7 }); this.g.audio.play('spark', { pos: p, vol: 1 }); this.g.fx.spray(p.x, 0.5, p.z, 20, [3, 2, 1]); } }
  update(dt) {
    const g = this.g, r = this.c.root, p = r.position, h = g.player.head, d = this.dist(); r.visible = d < 20; if (!r.visible) return; this.t += dt; const los = d < 9 && lineOfSight(g.level.map, p.x, p.z, h.x, h.z);
    if (this.state === 'hidden') { // the tell: its screen flutters when you come close
      this.c.em(0.35 + (d < 4.5 && Math.sin(g.time * 23) * Math.sin(g.time * 7.1) > 0.55 ? 0.7 : 0)); if (d < 2.5 && los && g.active) this.near += dt * (g.inView(p.x, 0.4, p.z, 0.75) ? 0.75 : 2.2); else this.near = Math.max(0, this.near - dt); if (this.near > 1.1) { this.state = 'open'; this.t = 0; this.c.play('Transform', { loop: false, speed: 2.4, fade: 0.05 }); this.c.em(1.4); g.audio.play('chatter', { pos: p, vol: 1.4 }); g.glitch(0.4); } return; }
    if (this.state === 'open' && this.t > 1.7) { this.state = 'chase'; this.t = 0; this.c.play('WalkFwd', { speed: 2.1 }); }
    else if (this.state === 'chase') { steer(g.level.map, g.playerField, p.x, p.z, o); if (d < 2.5 && los) { o.x = (h.x - p.x) / d; o.z = (h.z - p.z) / d; } this.v += (2.5 * g.options.speed - this.v) * dt * 4; if (o.x || o.z) r.rotation.y += angTo(r.rotation.y, Math.atan2(o.x, o.z)) * Math.min(1, dt * 7); const q = { x: p.x + Math.sin(r.rotation.y) * this.v * dt, z: p.z + Math.cos(r.rotation.y) * this.v * dt }; g.level.collide(q, 0.3); p.x = q.x; p.z = q.z; this.s = (this.s || 0) + dt; if (this.s > 0.22) { this.s = 0; g.audio.play('click', { pos: p, vol: 1.1, vary: 0.7 }); }
      if (d < 0.85 && this.t > 0.4) { g.audio.play('chatter', { pos: p, vol: 1.5, rate: 1.3 }); g.wound(0.5, 'mimic'); const a = Math.atan2(p.x - h.x, p.z - h.z); q.x = p.x + Math.sin(a) * 1.6; q.z = p.z + Math.cos(a) * 1.6; g.level.collide(q, 0.3); p.x = q.x; p.z = q.z; this.v = -1.6; this.t = 0; this.c.dip(-0.5); } if (g.player.safe || this.t > 15) { this.state = 'lost'; this.t = 0; this.c.play('Idle', { fade: 0.3 }); } }
    else if (this.state === 'lost') { if (d < 5 && los && !g.player.safe) { this.state = 'chase'; this.t = 0; this.c.play('WalkFwd', { speed: 2.1 }); } } else if (this.state === 'dead') this.c.em(Math.max(0, 2 - this.t * 1.5) * (Math.random() < 0.5 ? 1 : 0.2)); if (this.state !== 'hidden') this.c.heavy(dt, this.state === 'chase' ? this.v : 0, { bank: 0.07, pitch: 0.035, perMetre: this.state === 'chase' ? 0.84 : 0 }); this.c.mixer.update(dt);
  }
  threat() { return this.state === 'chase' ? Math.max(0.3, 1 - this.dist() / 8) : this.state === 'open' ? 0.6 : 0; }
}
/** The harmless ones: the same model frozen shut, baked down to plain geometry. */
export function decoys(g, asset, spots) {
  const c = new Creature(asset, { scale: 0.62, turn: -Math.PI / 2 }); c.play('Hidden', { fade: 0 }); c.mixer.update(0); c.root.updateMatrixWorld(true); const v = new THREE.Vector3();
  c.body.traverse((m) => { if (!m.isSkinnedMesh) return; m.skeleton.update(); const src = m.geometry, n = src.attributes.position.count, p = new Float32Array(n * 3); for (let i = 0; i < n; i++) { v.fromBufferAttribute(src.attributes.position, i); m.applyBoneTransform(i, v); v.applyMatrix4(m.matrixWorld); v.toArray(p, i * 3); } const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(p, 3)); geo.setAttribute('uv', src.attributes.uv); geo.setIndex(src.index); geo.computeVertexNormals(); const mat = own(m.material); if (/Screen/.test(m.userData.mat || '')) mat.uniforms.uEm.value.multiplyScalar(0.3); if (/Legs/.test(m.userData.mat || '')) return;
    for (const [x, z, y] of spots) { const q = new THREE.Mesh(geo, mat); q.position.set(x, 0, z); q.rotation.y = y; g.scene.add(q); } });
  for (const [x, z] of spots) g.level.solid(x - 0.3, z - 0.3, x + 0.3, z + 0.3, 0.7, false);
}
export { roomBounds };
