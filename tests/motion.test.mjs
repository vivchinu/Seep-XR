import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newPose, solvePose } from '../src/monsters/pose.js';
import { ID, PRIMS, VEIL, STRIPS } from '../src/monsters/gooSkin.js';

const skin = () => { const v = () => ({ value: { set() {} } }), out = { prim: [], uniforms: { uHead: v(), uHeadF: v(), uHeadU: v(), uMouth: v(), uK: v(), uEyes: v() } }; out.set = (i, ...n) => { out.prim[i] = n; }; return out; };
/** Walks a body along a gentle curve and reports what the feet did. */
function walk({ v, crawl = 0, turn = 0.4, secs = 8, dt = 1 / 72 }) {
  const s = skin(), p = Object.assign(newPose(), { seed: 0.4, gaunt: 0.5, crawl }); let slide = 0, lost = 0, frames = 0, planted = 0, low = 9; const was = [null, null];
  for (let t = 0; t < secs; t += dt) {
    const k = Math.min(1, t * 2); p.time += dt; p.speed = v * k; p.yaw += turn * dt; p.x += Math.sin(p.yaw) * v * k * dt; p.z += Math.cos(p.yaw) * v * k * dt; solvePose(s, p); if (t < 1) continue; frames++;
    for (let f = 0; f < 2; f++) { const l = p.st.L[f], w = was[f]; if (!l.air) { planted++; if (w && !w.air) slide = Math.max(slide, Math.hypot(l.x - w.x, l.z - w.z)); const foot = s.prim[ID.FOOT + f]; lost = Math.max(lost, Math.hypot(foot[0] - l.x, foot[2] - l.z)); low = Math.min(low, foot[1]); } was[f] = { ...l }; }
  }
  return { slide, lost, low, steps: p.steps / secs, planted: planted / frames / 2 };
}
test('planted feet do not slide, and the legs can reach them', () => {
  for (const v of [0.6, 1.2, 2.2, 3.2, 3.75]) { const r = walk({ v }); assert.ok(r.slide < 1e-6, `${v} m/s: a planted foot moved ${(r.slide * 1000).toFixed(1)} mm`); assert.ok(r.lost < 0.16, `${v} m/s: ankle is ${(r.lost * 100).toFixed(0)} cm from its footprint`); assert.ok(r.low > 0, 'ankle under the floor'); assert.ok(r.steps > 1 && r.steps < 4.2, `${v} m/s: ${r.steps.toFixed(1)} steps a second`); console.log(`# ${v} m/s: ${r.steps.toFixed(1)} steps/s, feet down ${(r.planted * 100).toFixed(0)}% of the time, worst reach error ${(r.lost * 100).toFixed(1)} cm`); }
});
test('every pose stays finite and human sized', () => {
  const s = skin(); let k = 1; const rnd = () => (k = (k * 16807) % 2147483647) / 2147483647;
  for (let n = 0; n < 4000; n++) {
    const p = n % 7 ? rnd.p : (rnd.p = Object.assign(newPose(), { seed: rnd() * 5, x: rnd() * 60, z: rnd() * 60, yaw: rnd() * 7 - 3 })); Object.assign(p, { speed: rnd() * 4, crawl: rnd() < 0.3 ? rnd() : 0, reach: rnd(), raise: rnd() < 0.2 ? rnd() : 0, look: rnd(), twitch: rnd(), stretch: rnd() * 0.6, melt: rnd() < 0.3 ? rnd() : 0, mouth: rnd(), gaunt: rnd() * 0.8, crouch: rnd() < 0.1 ? 1 : 0, tx: p.x + rnd() * 6 - 3, ty: 1.6, tz: p.z + rnd() * 6 - 3 }); if (rnd() < 0.02) p.x += 9;
    p.time += rnd() < 0.05 ? 0.3 : 0.014; p.x += rnd() * 0.05; solvePose(s, p); assert.equal(s.prim.length, PRIMS);
    for (const q of s.prim) { assert.ok(q.every(Number.isFinite), 'a capsule is not a number'); assert.ok(Math.hypot(q[0] - p.x, q[2] - p.z) < 2.2 && q[1] > -0.2 && q[1] < 2.7, `a capsule flew off to ${q.map((v) => v.toFixed(2))}`); assert.ok(q[3] > 0 && q[7] > 0); }
  }
});
test('the gown reaches the floor and the veil covers the face, whichever way she turns', () => {
  const s = skin(); s.a = { length: PRIMS + STRIPS }; const p = Object.assign(newPose(), { seed: 0.4, gown: 1, veil: 1, scale: 1.1 });
  for (let t = 0; t < 6; t += 1 / 72) {
    p.time += 1 / 72; p.speed = 0.85; p.yaw += 0.02; p.x += Math.sin(p.yaw) * 0.85 / 72; p.z += Math.cos(p.yaw) * 0.85 / 72; p.recoil = t > 4 ? 1 : 0; solvePose(s, p); if (t < 0.5) continue; assert.equal(s.prim.length, PRIMS + STRIPS); for (const q of s.prim) assert.ok(q.every(Number.isFinite), 'a capsule is not a number');
    for (let k = 0; k < 10; k++) assert.ok(s.prim[ID.THIGH + k][5] < 0.2, `fold ${k} ends ${s.prim[ID.THIGH + k][5].toFixed(2)} m above the floor`);
    if (t < 4) { const V = s.prim.slice(VEIL), cx = V.reduce((a, q) => a + q[0], 0) / STRIPS, cz = V.reduce((a, q) => a + q[2], 0) / STRIPS, front = V.filter((q) => (q[4] - cx) * Math.sin(p.yaw) + (q[6] - cz) * Math.cos(p.yaw) > 0.04); assert.ok(front.length >= 3, `only ${front.length} strips of the veil hang in front`); }
  }
});
