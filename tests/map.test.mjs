import test from 'node:test';
import assert from 'node:assert/strict';
import { generateMap, bfs, steer, bakeLight, idx, N, NOPATH, roomBounds, lineOfSight, VOL_W, VOL_H } from '../src/world/map.js';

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
  assert.ok(at(0.5, 2, 0.5) < 12);
});

test('line of sight is blocked by walls', () => {
  const m = generateMap(3);
  assert.ok(lineOfSight(m, 32, 60, 35, 61));
  assert.ok(!lineOfSight(m, 34, 64, 10, 10));
});
