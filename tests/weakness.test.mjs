import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Seep, FROZEN, BURN } from '../src/monsters/seep.js';
import { generateMap, bfs, idx, lineOfSight, N, Z } from '../src/world/map.js';

const DT = 1 / 72, nop = () => {};
/** The ghost in a real map with a make-believe player: no renderer, no sound. */
function world(seed = 7) {
  const map = generateMap(seed); let best = [0]; for (let z = 40; z < 57; z++) for (let x = 28; x < 37; x++) { let n = 0; while (n < 12 && map.open[idx(x, z - n)] && map.zone[idx(x, z - n)] === Z.HALL) n++; if (n > best[0]) best = [n, x + 0.5, z + 0.5]; }
  const [len, x, z] = best, said = [], head = { x, y: 1.65, z }, g = {
    scene: { add: nop }, time: 0, phase: 'explore', active: true, aggr: 0, done: {}, options: { speed: 1, calmness: 1 }, said, len, grabs: 0, say: (t) => said.push(t), glitch: nop, grabbed() { this.grabs++; }, lit: () => false, inView: () => true, spot: () => null, goalField: new Uint16Array(N * N),
    audio: { play: nop, loop: () => ({ vol: nop, rate: nop, move: nop }) }, fx: { spray: nop, white: 0 }, input: { haptic: nop }, beam: { pos: { ...head }, dir: { x: 0, y: 0, z: -1 } },
    player: { head, fwd: { x: 0, y: 0, z: -1 }, lamp: true, battery: 1, speed: 0, safe: false, hiding: null, zone: () => Z.HALL },
    level: { map, blocked: null, darkness: [], splat: nop, collide(p, r) { const X = Math.floor(p.x), Y = Math.floor(p.z); if (!map.open[idx(X - 1, Y)]) p.x = Math.max(p.x, X + r); if (!map.open[idx(X + 1, Y)]) p.x = Math.min(p.x, X + 1 - r); if (!map.open[idx(X, Y - 1)]) p.z = Math.max(p.z, Y + r); if (!map.open[idx(X, Y + 1)]) p.z = Math.min(p.z, Y + 1 - r); } },
  };
  g.playerField = bfs(map, x, z); g.seep = new Seep(g); g.seep.wait = 1e9; const S = g.seep, L = S.lead;
  const tick = (secs, each) => { for (let t = 0; t < secs; t += DT) { g.time += DT; g.level.darkness.length = 0; if (each?.() === false) return t; S.update(DT); } return secs; };
  const aim = (tx, ty, tz) => { const d = [tx - head.x, ty - head.y, tz - head.z], l = Math.hypot(...d); Object.assign(g.beam.dir, { x: d[0] / l, y: d[1] / l, z: d[2] / l }); };
  const hunt = (d) => { L.rise(x, z - d, 0, { rate: 9 }); S.startHunt(L); tick(0.2); }; return { g, S, L, x, z, tick, aim, hunt };
}
test('sound: it leaves you for the noise, and walks all the way there', () => {
  const { g, S, L, x, z, tick, hunt } = world(); assert.ok(g.len >= 10); hunt(5); S.noise(x, z - 9.5); assert.equal(S.state, 'lured'); tick(3); assert.equal(S.state, 'lured'); assert.ok(Math.hypot(L.x - x, L.z - (z - 9.5)) < 1.3, `${Math.hypot(L.x - x, L.z - (z - 9.5)).toFixed(1)} m from the noise`); assert.equal(g.grabs, 0);
});
test('sound: it still notices you if you are right beside it', () => { const { S, x, z, tick, hunt } = world(); hunt(5); S.noise(x, z - 0.6); tick(4, () => S.state === 'lured'); assert.equal(S.state, 'hunt'); });
test('sound: music next to you does not hurry it, breaking glass does', () => { const { S, x, z } = world(); S.lure(x, z - 1, 20, true); assert.equal(S.wait, 1e9); S.noise(x, z - 1); assert.ok(S.wait <= 2.5); });
test('cold: about a second of spray freezes it, it cannot move or grab, and a blow breaks it', () => {
  const { g, S, L, tick, hunt } = world(); hunt(4); const t = tick(4, () => { S.chill(g.player.head, g.beam.dir, DT); return L.ice <= 0; }); assert.ok(t > 0.5 && t < 1.8, `froze after ${t.toFixed(2)} s`); const at = [L.x, L.z, L.p.time]; tick(FROZEN - 1); assert.deepEqual([L.x, L.z, L.p.time], at); assert.equal(g.grabs, 0); assert.equal(S.state, 'hunt'); S.strike(L); assert.equal(S.state, 'hidden'); assert.ok(S.wait > 50); assert.equal(S.kills, 1);
});
test('cold: left alone it thaws and comes on', () => { const { g, S, L, tick, hunt } = world(); hunt(4); tick(4, () => { S.chill(g.player.head, g.beam.dir, DT); return L.ice <= 0; }); tick(FROZEN + 4); assert.ok(L.ice <= 0); assert.ok(g.grabs > 0 && !S.kills); });
test('light: a flash opens the chest, and the torch on the heart kills it before it recovers', () => {
  const { g, S, L, tick, aim, hunt } = world(); hunt(3.4); aim(L.x, 1.3, L.z); S.burst(); assert.ok(L.stun > 2); const t = tick(4, () => { aim(L.p.hx, L.p.hy, L.p.hz); return !S.kills; }); assert.equal(S.kills, 1); assert.ok(t > BURN && t < 2.4, `took ${t.toFixed(2)} s`); assert.equal(S.state, 'hidden');
});
test('light: without the flash, or with the torch off, the heart is safe', () => {
  { const { S, L, tick, aim, hunt } = world(); hunt(6); S.strike(L); tick(0.8, () => aim(L.p.hx, L.p.hy, L.p.hz)); assert.equal(L.burn, 0); } { const { g, S, L, tick, aim, hunt } = world(); hunt(3.4); aim(L.x, 1.3, L.z); S.burst(); g.player.lamp = false; tick(2.2, () => aim(L.p.hx, L.p.hy, L.p.hz)); assert.equal(L.burn, 0); assert.ok(!S.kills); }
});
test('hiding: unseen, it sniffs and gives up; it finds you by your torch', () => {
  for (const lamp of [false, true]) { const { g, S, tick, hunt } = world(); hunt(6); g.player.hiding = {}; g.player.lamp = lamp; tick(0.1); if (!lamp) { assert.equal(S.state, 'sniff'); tick(17, () => S.state === 'sniff'); assert.equal(S.state, 'hidden'); assert.equal(g.grabs, 0); } else { tick(6, () => !g.grabs); assert.ok(g.grabs > 0); } }
});
