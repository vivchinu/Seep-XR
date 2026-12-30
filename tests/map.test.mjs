import test from 'node:test';
import assert from 'node:assert/strict';
import { generateMap, bfs, steer, bakeLight, bake, occlusion, OCC, OCC_W, idx, N, NOPATH, roomBounds, lineOfSight, VOL_W, VOL_H } from '../src/world/map.js';

test('every seed is fully connected and bordered by walls', () => {
  for (let seed = 1; seed <= 150; seed++) {
    const m = generateMap(seed);
    const d = m.distLift;
    for (let k = 0; k < N * N; k++) if (m.open[k]) assert.notEqual(d[k], NOPATH, `seed ${seed}: tile ${k % N},${(k / N) | 0} unreachable`);
    for (let i = 0; i < N; i++) assert.ok(!m.open[idx(i, 0)] && !m.open[idx(i, N - 1)] && !m.open[idx(0, i)] && !m.open[idx(N - 1, i)]);
  }
});

test('all three wings are reachable while the source gate is shut', () => {
  for (let seed = 1; seed <= 40; seed++) {
    const m = generateMap(seed);
    const blocked = new Uint8Array(N * N);
    for (const t of m.gateTiles) blocked[t] = 1;
    const d = bfs(m, 34, 64, blocked);
    for (const r of ['ARCADE', 'CARNIVAL', 'DRAIN', 'BREAKER', 'SAFE']) {
      const b = roomBounds(r);
      assert.notEqual(d[idx(b.x0 + 1, b.z0 + 1)], NOPATH, `seed ${seed} ${r}`);
    }
    assert.equal(d[idx(36, 7)], NOPATH, 'source must be sealed');
  }
});

test('the lift only opens into the start room', () => {
  for (let seed = 1; seed <= 40; seed++) {
    const m = generateMap(seed), blocked = new Uint8Array(N * N);
    for (let i = 0; i < N * N; i++) if (m.zone[i] === 2) blocked[i] = 1;
    assert.equal(bfs(m, 34, 64, blocked)[idx(m.gate.x | 0, (m.gate.z | 0) + 1)], NOPATH, `seed ${seed}`);
  }
});

test('steering walks from the source to the lift without entering a wall', () => {
  for (let seed = 1; seed <= 25; seed++) {
    const m = generateMap(seed);
    let x = 36.5, z = 9.5, steps = 0;
    const o = { x: 0, z: 0 };
    while (Math.hypot(x - 34, z - 64) > 1.2 && steps++ < 6000) {
      steer(m, m.distLift, x, z, o);
      x += o.x * 0.05; z += o.z * 0.05;
      assert.ok(m.open[idx(x | 0, z | 0)], `seed ${seed} hit a wall at ${x},${z}`);
    }
    assert.ok(steps < 6000, `seed ${seed} never arrived`);
  }
});

test('light bake is quick, lit under lamps and dark inside walls', () => {
  const m = generateMap(7);
  const t = performance.now();
  const v = bakeLight(m);
  const ms = performance.now() - t;
  console.log(`bake ${ms.toFixed(0)} ms, ${m.lamps.length} lamps`);
  assert.equal(v.length, VOL_W * VOL_W * VOL_H * 4);
  assert.ok(ms < 4000);
  const at = (x, y, z) => v[((y * VOL_W + ((z * 4) | 0)) * VOL_W + ((x * 4) | 0)) * 4];
  const l = m.lamps.find((q) => q.zone === 1);
  assert.ok(at(l.x, 2, l.z) > 90);
  assert.ok(at(0.1, 2, 0.1) < 12);
  // bounced light is allowed to soak a little way into a wall, so edges do not go black; light straight from a lamp never is
  for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) if (!m.open[idx(x, z)]) assert.equal(v[((2 * VOL_W + z * 4 + 2) * VOL_W + x * 4 + 2) * 4 + 3], 255, `lamp light inside the wall at ${x},${z}`);
});

test('the light plan points at the lamp, and corners are more closed in than open floor', () => {
  const m = generateMap(7), { dir } = bake(m);
  const d = (x, z) => { const q = (((z * 4) | 0) * VOL_W + ((x * 4) | 0)) * 4; return [(dir[q] - 127.5) / 127.5 * 8, (dir[q + 1] - 127.5) / 127.5 * 8, dir[q + 2] / 255 * 6]; };
  let right = 0, all = 0;
  for (const l of m.lamps) if (l.zone === 1 && l.kind === 'panel') for (const [x, z] of [[0.9, 0], [-0.9, 0], [0, 0.9], [0, -0.9]]) { if (!m.open[idx((l.x + x) | 0, (l.z + z) | 0)]) continue; const a = d(l.x + x, l.z + z); all++; if (-(a[0] * x + a[1] * z) > 0.2 && a[2] > 2 && a[2] < 3.2) right++; }
  assert.ok(all > 100 && right / all > 0.97, `${right} of ${all} spots know where their lamp is`); // the rest hang exactly between two lamps
  const b = roomBounds('START'), o = occlusion(m, [{ x0: b.x0 + 2, x1: b.x0 + 2.5, z0: b.z0 + 2, z1: b.z0 + 2.5 }]), at = (x, z, c) => o[(((z * OCC) | 0) * OCC_W + ((x * OCC) | 0)) * 4 + c];
  assert.ok(at(b.x1 - 0.06, b.z0 + 0.06, 0) > at(b.x1 - 0.06, b.z0 + 1.6, 0) + 30); assert.equal(at(b.x0 + 1.5, b.z0 + 1.5, 0), 0);
  assert.ok(at(b.x0 + 2.25, b.z0 + 2.25, 1) > 200); assert.equal(at(b.x0 + 3.5, b.z0 + 3.5, 1), 0); assert.ok(Math.abs(at(b.x0 + 1, b.z0 + 1, 2) / 255 * 6 - 2.7) < 0.05);
});

test('line of sight is blocked by walls', () => {
  const m = generateMap(3);
  assert.ok(lineOfSight(m, 32, 60, 35, 61));
  assert.ok(!lineOfSight(m, 34, 64, 10, 10));
});
