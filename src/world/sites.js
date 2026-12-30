// Where hands and eyes grow out of the walls. Pure logic, no three.js, so it can be tested in node.
// A face is [x, z, r]: a point on a wall with 2 m of solid wall behind it, r = the way it faces (0 = +z).
import { N, Z, idx } from './map.js';

const H = Math.PI / 2;
export function hallFaces(map) {
  const { open, zone } = map, faces = [];
  for (let j = 1; j < N - 1; j++) for (let i = 1; i < N - 1; i++) {
    const k = idx(i, j); if (zone[k] !== Z.HALL) continue;
    if (!open[k - N] && !open[k - N + 1] && zone[k + 1] === Z.HALL) faces.push([i + 1, j, 0]); if (!open[k + N] && !open[k + N + 1] && zone[k + 1] === Z.HALL) faces.push([i + 1, j + 1, Math.PI]);
    if (!open[k - 1] && !open[k + N - 1] && zone[k + N] === Z.HALL) faces.push([i, j + 1, H]); if (!open[k + 1] && !open[k + N + 1] && zone[k + N] === Z.HALL) faces.push([i + 1, j + 1, -H]);
  }
  return faces;
}
/** Is there really a wall here, two tiles wide, with open floor in front of it? */
export function isWall(map, x, z, r) {
  const nx = Math.round(Math.sin(r)), nz = Math.round(Math.cos(r)), at = (s, d) => idx(Math.floor(x + nx * d + nz * s), Math.floor(z + nz * d - nx * s));
  return [-0.5, 0.5].every((s) => map.open[at(s, 0.5)] && !map.open[at(s, -0.5)]);
}
/** How far you can see straight out from a wall, in tiles. */
export function depthOf(map, x, z, r) { const nx = Math.sin(r), nz = Math.cos(r); let d = 0; while (d < 14 && map.open[idx(Math.floor(x + nx * (d + 0.5) + 0.3 * nz), Math.floor(z + nz * (d + 0.5) + 0.3 * nx))]) d++; return d; }

// walls in the rooms that are free of signs, pipes and machines: [x, z, r, kind]
const ROOM_SITES = [
  [13, 7, 0, 'eyes'], [21, 16.4, -H, 'eyes'], [14.2, 18, Math.PI, 'eyes'],
  [49, 38.8, H, 'eyes'], [63, 31, -H, 'eyes'],
  [30.5, 4, 0, 'eyes'], [28, 7.6, H, 'hands'], [45, 7.6, -H, 'eyes'], [45, 13.4, -H, 'hands'], [33, 15, Math.PI, 'eyes'],
];
export const FIRST_HALL = { x0: 28, x1: 36, z0: 37, z1: 57 }, GAUNTLET = { x0: 30, x1: 40, z0: 16, z1: 30 };
const inside = (f, b) => f[0] >= b.x0 && f[0] <= b.x1 && f[1] >= b.z0 && f[1] <= b.z1;

/** Chooses the sites and takes their stretch of wall out of `faces`, so nothing else is hung there. */
export function pickSites(map, faces, R) {
  const out = []; const gap = (f, g) => Math.hypot(f[0] - g.x, f[1] - g.z);
  const take = (f, kind, extra) => { out.push({ x: f[0], z: f[1], r: f[2], kind, ...extra }); for (let k = faces.length - 1; k >= 0; k--) { const g = faces[k]; if (g[2] === f[2] && Math.hypot(g[0] - f[0], g[1] - f[1]) < 1.7) faces.splice(k, 1); } };
  const far = (f, d) => out.every((g) => gap(f, g) >= d), some = (list, d) => list.find((f) => faces.includes(f) && far(f, d));
  // 1. the first hall teaches both: eyes that follow you, then a hand that is suddenly there
  const first = faces.filter((f) => inside(f, FIRST_HALL)), off = (f, z) => Math.abs(f[1] - z) + (f[0] < 31 || f[0] > 33 ? 6 : 0); // walls of the hall itself come first
  for (const [z, kind, extra] of [[51.5, 'eyes'], [47, 'hands', { ambush: true, n: 2 }], [42, 'eyes'], [39, 'hands', { n: 3 }]]) { const f = some([...first].sort((a, b) => off(a, z) - off(b, z)), 1.9); if (f) take(f, kind, extra); }
  // 2. the last stretch before the gate is lined with hands, nearest the middle of the corridor first
  for (const f of faces.filter((q) => inside(q, GAUNTLET)).sort((a, b) => Math.abs(a[0] - 35) - Math.abs(b[0] - 35))) if (faces.includes(f) && out.filter((s) => s.gate).length < 8) take(f, out.filter((s) => s.gate).length % 4 === 3 ? 'eyes' : 'hands', { gate: true, n: 4 });
  // 3. nests go where a long view ends, so you see one from far away
  const long = faces.map((f) => [f, depthOf(map, ...f)]).sort((a, b) => b[1] - a[1]).map((q) => q[0]);
  for (let k = 0; k < 3; k++) { const f = some(long, 11 - k * 2); if (f) take(f, 'nest'); }
  // 4. the rest are spread through the halls
  for (let k = 0; k < 44; k++) { const pool = faces[(R() * faces.length) | 0]; let f = pool; for (let t = 0; t < 30 && f && !far(f, 4.2); t++) f = faces[(R() * faces.length) | 0]; if (!f || !far(f, 4.2)) continue; if (k % 2) take(f, 'eyes'); else take(f, 'hands', { ambush: R() < 0.4, n: 1 + ((R() * 3.4) | 0) }); }
  for (const [x, z, r, kind] of ROOM_SITES) if (isWall(map, x, z, r)) out.push({ x, z, r, kind, n: 3, room: true });
  return out;
}
