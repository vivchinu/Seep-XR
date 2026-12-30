import test from 'node:test';
import assert from 'node:assert/strict';
import { generateMap, rng } from '../src/world/map.js';
import { hallFaces, pickSites, isWall, FIRST_HALL, GAUNTLET } from '../src/world/sites.js';

test('hands and eyes always have a wall behind them and room to spare', () => {
  let least = 1e9, gate = 1e9; for (let seed = 1; seed <= 120; seed++) {
    const m = generateMap(seed), faces = hallFaces(m), before = faces.length, s = pickSites(m, faces, rng(seed)); const has = (k, b) => s.some((q) => q.kind === k && q.x >= b.x0 && q.x <= b.x1 && q.z >= b.z0 && q.z <= b.z1);
    for (const q of s) assert.ok(isWall(m, q.x, q.z, q.r), `seed ${seed}: no wall at ${q.x},${q.z}`);
    assert.ok(has('eyes', FIRST_HALL) && has('hands', FIRST_HALL), `seed ${seed}: the first hall is empty`); assert.equal(s.filter((q) => q.kind === 'nest').length, 3, `seed ${seed}: nests`); assert.equal(s.filter((q) => q.room).length, 10, `seed ${seed}: room sites`);
    gate = Math.min(gate, s.filter((q) => q.gate && q.kind === 'hands').length); least = Math.min(least, faces.length); assert.ok(before > faces.length);
  }
  assert.ok(gate >= 2, `gauntlet has only ${gate} groups of hands`); assert.ok(least > 145, `only ${least} faces left for signs and props`); console.log(`# fewest gauntlet groups ${gate}, fewest free faces ${least}`);
});
