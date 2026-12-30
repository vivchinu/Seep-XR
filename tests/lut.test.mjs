import test from 'node:test';
import assert from 'node:assert/strict';
import { LOOKS, HUNTED, bakeLut, parseCube, N } from '../src/fx/lut.js';

const cube = (n, f, head = '') => { const L = [`TITLE "Test look"`, `LUT_3D_SIZE ${n}`, head].filter(Boolean); for (let b = 0; b < n; b++) for (let g = 0; g < n; g++) for (let r = 0; r < n; r++) L.push(f([r / (n - 1), g / (n - 1), b / (n - 1)]).map((v) => v.toFixed(6)).join(' ')); return L.join('\n'); };

test('a baked table is laid out red first and "Off" changes nothing', () => {
  const d = bakeLut(LOOKS.off.f), at = (r, g, b) => [...d.slice(((b * N + g) * N + r) * 4, ((b * N + g) * N + r) * 4 + 3)];
  assert.equal(d.length, N ** 3 * 4); assert.deepEqual(at(N - 1, 0, 0), [255, 0, 0]); assert.deepEqual(at(0, N - 1, 0), [0, 255, 0]); assert.deepEqual(at(0, 0, N - 1), [0, 0, 255]);
});
test('every look keeps greys in order, black dark and red red', () => {
  for (const [id, f] of [...Object.entries(LOOKS).map(([k, v]) => [k, v.f]), ['hunted', HUNTED]]) {
    let last = -1; for (let i = 0; i <= 64; i++) { const c = f([i / 64, i / 64, i / 64]); assert.ok(c.every(Number.isFinite), id); const l = c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11; assert.ok(l >= last - 1e-3, `${id}: grey ${i} is darker than the one before`); last = l; }
    assert.ok(Math.max(...f([0, 0, 0])) < 0.1, `${id} lifts black too far`);
    if (id !== 'night') { const r = f([0.7, 0.06, 0.04]); assert.ok(r[0] > 0.4 && r[0] > r[1] * 3, `${id} loses its red: ${r}`); }
  }
});
test('.cube files are read, whatever their size, domain or line endings', () => {
  const swap = ([r, g, b]) => [b, g, r], near = (a, b) => a.forEach((v, i) => assert.ok(Math.abs(v - b[i]) < 1e-4, `${a} / ${b}`));
  const a = parseCube(cube(17, swap)); assert.equal(a.name, 'Test look'); assert.equal(a.size, 17); near(a.f([0.2, 0.5, 0.93]), [0.93, 0.5, 0.2]); near(a.f([1, 1, 1]), [1, 1, 1]);
  near(parseCube('# hi\r\n' + cube(2, (c) => c).replace(/\n/g, '\r\n')).f([0.31, 0.62, 0.05]), [0.31, 0.62, 0.05]);
  near(parseCube(cube(3, (c) => c, 'DOMAIN_MIN 0 0 0\nDOMAIN_MAX 2 2 2')).f([1, 1, 1]), [0.5, 0.5, 0.5]);
  near(parseCube('LUT_1D_SIZE 2\n0 0 0\n0.5 1 0.25').f([1, 0.5, 1]), [0.5, 0.5, 0.25]);
});
test('files that are not a LUT are refused with a reason', () => {
  assert.throws(() => parseCube('hello'), /not a \.cube/); assert.throws(() => parseCube('LUT_3D_SIZE 4\n0 0 0'), /incomplete/); assert.throws(() => parseCube('LUT_3D_SIZE 2\n0 zero 0'), /damaged/); assert.throws(() => parseCube('LUT_3D_SIZE 9999'), /not a \.cube/);
});
