// Models and rigs the player's right hand: public/models/hand.glb (the left one is its mirror image).
// The shape is a signed distance field built from anatomy (bones, pads, tendons, webbing), turned into a mesh, then skinned to 17 joints.
// Frame: wrist at the origin, fingers along -z, back of the hand +y, thumb on the -x side. Metres.
// usage: node tools/make-hand.mjs
import { Document, NodeIO } from '@gltf-transform/core';
import { MeshoptSimplifier } from 'meshoptimizer';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const { min, max, sqrt, hypot, abs, cos, sin } = Math;
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], sub = (a, b) => add(a, b, -1);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = (a) => { const l = hypot(...a); return a.map((v) => v / l); };
const clamp = (x, a, b) => max(a, min(b, x)), ss = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };

// ---- skeleton ----
const yaw = (a) => [sin(a), 0, -cos(a)];
const FINGERS = [ // base joint, direction, back-of-finger direction, bone lengths, radius at each joint and the tip
  { name: 'thumb', at: [-0.0205, -0.0105, -0.021], dir: unit([-0.62, -0.26, -0.74]), up: [-0.5, 0.86, 0], len: [0.046, 0.034, 0.0285], r: [0.0135, 0.0112, 0.0104, 0.0088] },
  { name: 'index', at: [-0.0262, 0.002, -0.0915], dir: yaw(-0.075), up: [0, 1, 0], len: [0.0435, 0.0262, 0.0238], r: [0.0104, 0.0092, 0.0081, 0.0069] },
  { name: 'middle', at: [-0.0045, 0.0035, -0.095], dir: yaw(-0.008), up: [0, 1, 0], len: [0.0478, 0.0298, 0.0246], r: [0.0106, 0.0094, 0.0083, 0.0071] },
  { name: 'ring', at: [0.0165, 0.0015, -0.0895], dir: yaw(0.06), up: [0, 1, 0], len: [0.0438, 0.0282, 0.0242], r: [0.0101, 0.0089, 0.0079, 0.0067] },
  { name: 'little', at: [0.0342, -0.003, -0.0795], dir: yaw(0.14), up: [0.12, 1, 0], len: [0.0345, 0.0206, 0.0214], r: [0.009, 0.0078, 0.007, 0.006] },
];
const BONES = [{ name: 'wrist', parent: -1, p: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }];
for (const f of FINGERS) {
  f.z = f.dir.map((v) => -v); f.x = unit(cross(f.up, f.z)); f.y = cross(f.z, f.x); f.j = [f.at]; for (const l of f.len) f.j.push(add(f.j.at(-1), f.dir, l)); f.bone = BONES.length;
  for (let k = 0; k < 3; k++) BONES.push({ name: `${f.name}${k + 1}`, parent: k ? BONES.length - 1 : 0, p: f.j[k], x: f.x, y: f.y, z: f.z, len: f.len[k] });
}
BONES.push({ name: 'forearm', parent: 0, p: [0, 0, 0.004], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] });
const FORE = BONES.length - 1;

// ---- distance field ----
const smin = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k * 0.25; }, smax = (a, b, k) => -smin(-a, -b, k);
const local = (p, o, F) => { const d = sub(p, o); return [dot(d, F.x), dot(d, F.y), dot(d, F.z)]; };
function cone(p, a, b, ra, rb) { // round cone
  const ba = sub(b, a), l2 = dot(ba, ba), rr = ra - rb, a2 = l2 - rr * rr, il2 = 1 / l2, pa = sub(p, a), y = dot(pa, ba), z = y - l2, q = pa.map((v, i) => v * l2 - ba[i] * y), x2 = dot(q, q), y2 = y * y * l2, z2 = z * z * l2, k = Math.sign(rr) * rr * rr * x2;
  if (Math.sign(z) * a2 * z2 > k) return sqrt(x2 + z2) * il2 - rb; if (Math.sign(y) * a2 * y2 < k) return sqrt(x2 + y2) * il2 - ra; return (sqrt(x2 * a2 * il2) + y * rr) * il2 - ra;
}
const ell = (q, r) => { const a = hypot(q[0] / r[0], q[1] / r[1], q[2] / r[2]), b = hypot(q[0] / r[0] ** 2, q[1] / r[1] ** 2, q[2] / r[2] ** 2); return b < 1e-9 ? -min(...r) : (a * (a - 1)) / b; };
const flat = (p, f, o, k) => { const q = local(p, o, f); return add(p, f.y, q[1] * k); }; // squash a shape towards its own back

function finger(p, f) {
  const { j, r } = f, q = flat(p, f, j[0], 0.07); let d = 9; const T = add(j[3], f.dir, -r[3]);
  for (let k = 0; k < 3; k++) d = smin(d, cone(q, j[k], k === 2 ? T : j[k + 1], r[k] * (k === 2 ? 0.99 : 1), r[k + 1] * (k < 2 ? 0.95 : 1)), 0.003);
  for (let k = 1; k < 3; k++) d = smin(d, ell(local(p, add(j[k], f.y, 0.0004), f), [r[k] * 1.07, r[k] * 1.02, r[k] * 1.05]), 0.0035); // joints are the widest part
  for (let k = 0; k < 3; k++) { const L = f.len[k], c = add(add(j[k], f.dir, L * (k === 2 ? 0.52 : 0.5)), f.y, -r[k + 1] * (k === 2 ? 0.3 : 0.34)); d = smin(d, ell(local(p, c, f), [r[k + 1] * 0.98, r[k + 1] * (k === 2 ? 0.86 : 0.8), L * (k === 2 ? 0.44 : 0.4)]), 0.0035); } // fleshy pads between the joints
  const n = local(p, j[2], f), top = r[3] * 0.93; d = smax(d, n[1] - (top + 0.0009 - max(0, -n[2] - f.len[2] * 0.35) * 0.1), 0.0022); return d; // the nail bed is flat
}
const THENAR = { x: unit([0.72, 0.1, -0.66]), z: unit([0.62, 0.1, 0.78]) }; THENAR.y = unit(cross(THENAR.z, THENAR.x)); THENAR.x = cross(THENAR.y, THENAR.z);
const CARPAL = [[-0.0135, 0.0005, -0.02], [-0.0035, 0.0025, -0.019], [0.0065, 0.0015, -0.019], [0.0155, -0.0015, -0.021]], AX = { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] };
function palm(p) {
  let d = 9; for (let k = 0; k < 4; k++) { const f = FINGERS[k + 1], q = [p[0], p[1] * 1.04, p[2]]; d = smin(d, cone(q, CARPAL[k], f.at, 0.0122, 0.0102 - (k === 3 ? 0.0012 : 0)), 0.011); }
  d = smin(d, ell(local(p, [0.0035, -0.0062, -0.055], AX), [0.0335, 0.0118, 0.042]), 0.012);
  d = smin(d, ell(local(p, [-0.0262, -0.0128, -0.041], THENAR), [0.0142, 0.0136, 0.0275]), 0.011); d = smin(d, ell(local(p, [0.0245, -0.0098, -0.043], AX), [0.0125, 0.0118, 0.031]), 0.011);
  for (let k = 1; k < 5; k++) { const f = FINGERS[k]; d = smin(d, hypot(...sub(p, add(f.at, [0, -0.0068, 0.0045]))) - 0.0082, 0.008); d = smin(d, hypot(...sub(p, add(f.at, [0, 0.0022, 0.0008]))) - f.r[0] * 0.98, 0.006); }
  d = smax(d, -ell(local(p, [0.001, -0.0285, -0.05], AX), [0.0165, 0.0125, 0.027]), 0.012); // the hollow of the palm
  d = smin(d, cone(p, add(FINGERS[0].at, FINGERS[0].dir, 0.034), [-0.026, -0.0035, -0.074], 0.0072, 0.0068), 0.02); // skin between thumb and index
  // wrist and forearm, oval in section, with the bump of the ulna
  const t = clamp((p[2] + 0.02) / 0.12, 0, 1), rx = 0.0268 + 0.0062 * t * t + 0.0015 * ss(0.25, 0, t), ry = 0.0192 + 0.006 * t; const e = (hypot(p[0] / rx, (p[1] + 0.0008) / ry) - 1) * min(rx, ry) * 1.05; d = smin(d, max(e, -0.024 - p[2]), 0.016); d = smin(d, hypot(p[0] - 0.0225, p[1] - 0.0085, p[2] - 0.012) - 0.0078, 0.009);
  for (let k = 1; k < 5; k++) { const f = FINGERS[k], a = [CARPAL[k - 1][0] * 0.62, 0.0162, 0.004], b = add(f.at, [0, 0.0098 - (k === 4 ? 0.0015 : 0), 0.006]); d = smin(d, cone(p, a, b, 0.0017, 0.0019), 0.0042); } // tendons
  d = smin(d, cone(p, [-0.0165, -0.0155, 0.05], [-0.004, -0.0158, -0.004], 0.002, 0.0022), 0.005); return d;
}
export function field(p) { const m = palm(p); let d = m; for (let k = 0; k < 5; k++) { const f = FINGERS[k]; d = min(d, smin(m, k ? finger(p, f) : smin(finger(p, f), 9, 0.001), k ? 0.0065 : 0.009)); } return max(d, p[2] - 0.088); }
const grad = (p, e = 0.0004) => unit([0, 1, 2].map((i) => { const a = [...p], b = [...p]; a[i] += e; b[i] -= e; return field(a) - field(b); }));

// ---- surface nets: one vertex per cell the surface passes through ----
function mesh(h) {
  const lo = [-0.098, -0.05, -0.2], n = [0.158, 0.09, 0.292].map((v) => Math.ceil(v / h)), [nx, ny, nz] = n, G = new Float32Array(nx * ny * nz).fill(1), at = (i, j, k) => i + nx * (j + ny * k), B = 6;
  const P = (i, j, k) => [lo[0] + i * h, lo[1] + j * h, lo[2] + k * h];
  for (let k = 0; k < nz; k += B) for (let j = 0; j < ny; j += B) for (let i = 0; i < nx; i += B) { // skip blocks far from the surface
    const c = field(P(i + B / 2, j + B / 2, k + B / 2)), far = abs(c) > B * h * 1.3; for (let z = k; z < min(nz, k + B); z++) for (let y = j; y < min(ny, j + B); y++) for (let x = i; x < min(nx, i + B); x++) G[at(x, y, z)] = far ? c : field(P(x, y, z)); }
  const id = new Int32Array(G.length).fill(-1), V = [], I = [];
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const s = [0, 0, 0]; let c = 0; for (const [a, b] of EDGES) { const u = G[at(i + a[0], j + a[1], k + a[2])], v = G[at(i + b[0], j + b[1], k + b[2])]; if (u < 0 === v < 0) continue; const t = u / (u - v); for (let q = 0; q < 3; q++) s[q] += a[q] + (b[q] - a[q]) * t; c++; }
    if (c) { id[at(i, j, k)] = V.length; V.push(P(i + s[0] / c, j + s[1] / c, k + s[2] / c)); } }
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const a = G[at(i, j, k)] < 0; const quad = (b, w, x, y, z) => { if (a === b) return; const q = [w, x, y, z]; if (q.some((v) => v < 0)) return; if (a) I.push(q[0], q[1], q[2], q[0], q[2], q[3]); else I.push(q[0], q[2], q[1], q[0], q[3], q[2]); };
    quad(G[at(i + 1, j, k)] < 0, id[at(i, j - 1, k - 1)], id[at(i, j, k - 1)], id[at(i, j, k)], id[at(i, j - 1, k)]);
    quad(G[at(i, j + 1, k)] < 0, id[at(i - 1, j, k - 1)], id[at(i - 1, j, k)], id[at(i, j, k)], id[at(i, j, k - 1)]);
    quad(G[at(i, j, k + 1)] < 0, id[at(i - 1, j - 1, k)], id[at(i, j - 1, k)], id[at(i, j, k)], id[at(i - 1, j, k)]); }
  return { V, I };
}
const C = [0, 1, 2, 3, 4, 5, 6, 7].map((b) => [b & 1, (b >> 1) & 1, b >> 2]), EDGES = []; for (let a = 0; a < 8; a++) for (let b = a + 1; b < 8; b++) if (hypot(...sub(C[a], C[b])) === 1) EDGES.push([C[a], C[b]]);

// ---- skin weights and the coordinates the shader paints with ----
function skin(p, n) {
  const m = palm(p), W = new Map(), put = (b, w) => { if (w > 0) W.set(b, (W.get(b) || 0) + w); }; let best = 0, bd = 9; FINGERS.forEach((f, k) => { const d = finger(p, f); if (d < bd) { bd = d; best = k; } });
  const f = FINGERS[best], q = local(p, f.at, f), along = -q[2]; let left = 1; const L1 = f.len[0], L2 = L1 + f.len[1], on = best ? ss(-0.011, 0.0085, along) * ss(0.0125, 0.001, bd - max(0, m) * 0.2) : ss(0.0125, 0.0005, bd) * ss(-0.006, 0.02, along);
  const k3 = ss(L2 - 0.0055, L2 + 0.0055, along), k2 = ss(L1 - 0.0068, L1 + 0.0068, along) - k3; put(f.bone + 2, on * k3); put(f.bone + 1, on * k2); put(f.bone, on * (1 - k2 - k3)); left -= on; const fo = ss(-0.012, 0.02, p[2]); put(FORE, left * fo); put(0, left * (1 - fo));
  const w = [...W].sort((a, b) => b[1] - a[1]).slice(0, 4), s = w.reduce((a, b) => a + b[1], 0); while (w.length < 4) w.push([0, 0]);
  // nail coordinates on the last bone, position along the finger in bones, how much the surface faces the back of the hand
  const e = local(p, f.j[2], f), nu = e[0] / (f.r[3] * 0.93), nv = (-e[2] / f.len[2] - 0.36) / 0.6, back = dot(n, f.y), s1 = along < L1 ? along / L1 : along < L2 ? 1 + (along - L1) / f.len[1] : 2 + (along - L2) / f.len[2], isF = on > 0.45 ? 1 : 0;
  let ao = 0; for (const t of [0.0025, 0.006, 0.012]) ao += clamp(field(add(p, n, t)) / t, 0, 1) / 3;
  return { j: w.map((x) => x[0]), w: w.map((x) => x[1] / s), a: [nu, nv, back * (isF ? 1 : 0.999), ao], b: [isF ? s1 : -1 + clamp(along / 0.09, -1, 0.9), q[0] / 0.01, best, isF] };
}

const t0 = performance.now(), { V, I } = mesh(0.00125); await MeshoptSimplifier.ready; const pos = new Float32Array(V.flat());
const [slim, err] = MeshoptSimplifier.simplify(Uint32Array.from(I), pos, 3, 4600 * 3, 0.012); const keep = [...new Set(slim)].sort((a, b) => a - b), re = new Map(keep.map((v, i) => [v, i]));
const P = keep.map((v) => { let p = V[v]; for (let k = 0; k < 2; k++) if (p[2] < 0.086) p = add(p, grad(p), -field(p)); return p; }), Nn = P.map((p) => (p[2] > 0.086 ? unit([p[0], p[1], 0]) : grad(p))), S = P.map((p, i) => skin(p, Nn[i]));
// ---- jacket sleeve: cuff with a hem, folds that gather towards the wrist, closed at the elbow end ----
const tri = Array.from(slim, (v) => re.get(v)), NU = 30, ROWS = [[0.036, 0.86], [0.017, 0.9], [0.0145, 0.955], [0.017, 1.0], [0.026, 1.02], [0.0375, 1.015], [0.0395, 0.965], [0.043, 1.0]]; for (let k = 1; k <= 17; k++) ROWS.push([0.043 + 0.262 * (k / 17) ** 1.12, 1]); ROWS.push([0.312, 0.8], [0.314, 0.001]);
const cloth = (a, r) => { const [z, k] = ROWS[r], t = clamp((z - 0.015) / 0.29, 0, 1), rx = 0.0395 + 0.0155 * t ** 0.8, ry = 0.0328 + 0.0165 * t ** 0.8, fold = r > 7 && r < 25 ? ss(0.04, 0.07, z) : 0; const w = sin(z * 118 + sin(a * 2 + 1) * 1.7 + 0.9 * sin(a * 3 + z * 30)) * (0.5 + 0.5 * sin(a + z * 21 + 0.6)) * 0.0034 * (1.25 - t * 0.7) + sin(a * 5 + z * 47) * 0.0011 + sin(a * 2 - z * 60) * 0.0013, m = k + (fold * w) / 0.036; return [cos(a) * rx * m, sin(a) * ry * m - 0.0008 - 0.004 * t, z]; };
const base = P.length; ROWS.forEach((q, r) => { for (let u = 0; u <= NU; u++) { const a = (u / NU) * 2 * Math.PI, p = cloth(a, r), e = 1e-3, r0 = max(0, r - 1), r1 = min(ROWS.length - 1, r + 1), n = unit(cross(sub(cloth(a + e, r), cloth(a - e, r)), sub(cloth(a, r1), cloth(a, r0)))); P.push(p); Nn.push(n.some(Number.isNaN) ? [0, 0, 1] : n); S.push({ j: [FORE, 0, 0, 0], w: [1, 0, 0, 0], a: [u / NU, q[0], 0, r < 2 ? 0.12 + r * 0.25 : r === 6 ? 0.55 : 1], b: [r, 0, 0, 2] }); } });
for (let r = 0; r < ROWS.length - 1; r++) for (let u = 0; u < NU; u++) { const a = base + r * (NU + 1) + u, c = a + NU + 1; tri.push(a, a + 1, c + 1, a, c + 1, c); }

const doc = new Document(), buf = doc.createBuffer(), acc = (n, t, a) => doc.createAccessor(n).setType(t).setArray(a).setBuffer(buf), prim = doc.createPrimitive().setIndices(acc('i', 'SCALAR', Uint16Array.from(tri)))
  .setAttribute('POSITION', acc('p', 'VEC3', new Float32Array(P.flat()))).setAttribute('NORMAL', acc('n', 'VEC3', new Float32Array(Nn.flat()))).setAttribute('JOINTS_0', acc('j', 'VEC4', Uint8Array.from(S.flatMap((s) => s.j)))).setAttribute('WEIGHTS_0', acc('w', 'VEC4', new Float32Array(S.flatMap((s) => s.w))))
  .setAttribute('_PAINT', acc('a', 'VEC4', new Float32Array(S.flatMap((s) => s.a)))).setAttribute('_ALONG', acc('b', 'VEC4', new Float32Array(S.flatMap((s) => s.b)))).setMaterial(doc.createMaterial('skin').setBaseColorFactor([0.75, 0.55, 0.45, 1]).setMetallicFactor(0));
const nodes = BONES.map((b) => doc.createNode(b.name)), scene = doc.createScene('hand'), quat = (m) => { const [a, b, c] = [m.x, m.y, m.z], t = a[0] + b[1] + c[2]; if (t > 0) { const s = sqrt(t + 1) * 2; return [(b[2] - c[1]) / s, (c[0] - a[2]) / s, (a[1] - b[0]) / s, s / 4]; } if (a[0] > b[1] && a[0] > c[2]) { const s = sqrt(1 + a[0] - b[1] - c[2]) * 2; return [s / 4, (b[0] + a[1]) / s, (c[0] + a[2]) / s, (b[2] - c[1]) / s]; } if (b[1] > c[2]) { const s = sqrt(1 + b[1] - a[0] - c[2]) * 2; return [(b[0] + a[1]) / s, s / 4, (c[1] + b[2]) / s, (c[0] - a[2]) / s]; } const s = sqrt(1 + c[2] - a[0] - b[1]) * 2; return [(c[0] + a[2]) / s, (c[1] + b[2]) / s, s / 4, (a[1] - b[0]) / s]; };
const frame = (m, v) => [dot(v, m.x), dot(v, m.y), dot(v, m.z)];
BONES.forEach((b, i) => { const pa = BONES[b.parent] || { p: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }; nodes[i].setTranslation(frame(pa, sub(b.p, pa.p))).setRotation(quat({ x: frame(pa, b.x), y: frame(pa, b.y), z: frame(pa, b.z) })).setExtras({ bone: i, len: b.len || 0 }); if (b.parent >= 0) nodes[b.parent].addChild(nodes[i]); });
const ibm = new Float32Array(BONES.flatMap((b) => [b.x[0], b.y[0], b.z[0], 0, b.x[1], b.y[1], b.z[1], 0, b.x[2], b.y[2], b.z[2], 0, -dot(b.p, b.x), -dot(b.p, b.y), -dot(b.p, b.z), 1])), sk = doc.createSkin('hand').setInverseBindMatrices(acc('ibm', 'MAT4', ibm)).setSkeleton(nodes[0]); nodes.forEach((q) => sk.addJoint(q));
scene.addChild(nodes[0]).addChild(doc.createNode('hand').setMesh(doc.createMesh('hand').addPrimitive(prim)).setSkin(sk).setExtras({ radius: FINGERS.map((f) => f.r) }));
const out = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../public/models/hand.glb'); await new NodeIO().write(out, doc);
console.log(`hand: ${V.length} -> ${P.length} vertices, ${tri.length / 3} triangles, ${BONES.length} joints, simplify error ${(err * 100).toFixed(2)}%, ${(fs.statSync(out).size / 1e6).toFixed(2)} MB, ${((performance.now() - t0) / 1000).toFixed(1)}s`);
