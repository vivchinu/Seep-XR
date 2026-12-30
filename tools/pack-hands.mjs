// Turns the 12 posed arms of "Hand monster" into one arm with 12 interchangeable poses.
// The source has no skeleton, but every arm is the same mesh in the same vertex order, so the game can blend from
// any pose to any other. Each pose is moved so its shoulder sits at the origin and the upper arm points along +y.
import { MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], len = (a) => Math.hypot(...a);
const rot = (q, v) => { const [x, y, z, w] = q, [a, b, c] = v, tx = 2 * (y * c - z * b), ty = 2 * (z * a - x * c), tz = 2 * (x * b - y * a); return [a + w * tx + y * tz - z * ty, b + w * ty + z * tx - x * tz, c + w * tz + x * ty - y * tx]; };

// best rotation taking points A onto B, both already centred (Horn's quaternion method, solved by power iteration)
function fit(A, B) {
  const S = Array.from({ length: 3 }, () => [0, 0, 0]);
  A.forEach((a, i) => { for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) S[r][c] += a[r] * B[i][c]; });
  const [[xx, xy, xz], [yx, yy, yz], [zx, zy, zz]] = S;
  const M = [[xx - yy - zz, xy + yx, xz + zx, yz - zy], [xy + yx, yy - xx - zz, yz + zy, zx - xz], [xz + zx, yz + zy, zz - xx - yy, xy - yx], [yz - zy, zx - xz, xy - yx, xx + yy + zz]];
  const shift = Math.max(...M.map((r) => r.reduce((s, v) => s + Math.abs(v), 0))); let q = [0.1, 0.2, 0.3, 0.9];
  for (let k = 0; k < 4000; k++) { const n = M.map((r, i) => r.reduce((s, v, j) => s + v * q[j], 0) + shift * q[i]), l = Math.hypot(...n); q = n.map((v) => v / l); }
  return q;
}
const toY = (d) => { const l = len(d), [x, y, z] = d.map((v) => v / l), w = 1 + y, n = Math.hypot(-z, 0, x, w); return [-z / n, 0, x / n, w / n]; };

export async function packHands(doc, { tris = 1300 } = {}) {
  const root = doc.getRoot(), arms = root.listNodes().filter((n) => n.getMesh() && /M_Hands/.test(n.getName())).map((n) => n.getMesh().listPrimitives()[0]);
  const index = Uint32Array.from(arms[0].getIndices().getArray()), n = arms[0].getAttribute('POSITION').getCount();
  const get = (p, s, k) => { const a = p.getAttribute(s).getArray(); return Array.from({ length: n }, (_, i) => Array.from(a.subarray(i * k, i * k + k))); };
  const pose = arms.map((p) => ({ P: get(p, 'POSITION', 3), N: get(p, 'NORMAL', 3), T: get(p, 'TEXCOORD_0', 2) }));
  // the shoulder is the only open rim of the mesh
  const ids = new Map(), weld = pose[0].P.map((p) => { const k = p.map((v) => v.toFixed(4)).join(); if (!ids.has(k)) ids.set(k, ids.size); return ids.get(k); }), edges = new Map();
  for (let t = 0; t < index.length; t += 3) for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) { const x = weld[index[t + a]], y = weld[index[t + b]], k = Math.min(x, y) * 1e5 + Math.max(x, y); edges.set(k, (edges.get(k) || 0) + 1); }
  const rimId = new Set(); for (const [k, c] of edges) if (c === 1) { rimId.add(Math.floor(k / 1e5)); rimId.add(k % 1e5); }
  const rim = [...weld.keys()].filter((v) => rimId.has(weld[v])), mean = (l) => l.reduce((s, p) => s.map((v, i) => v + p[i] / l.length), [0, 0, 0]);
  const base = pose.map((q) => mean(rim.map((v) => q.P[v]))), far = pose[0].P.map((p) => len(sub(p, base[0]))), reach = Math.max(...far);
  const near = [...far.keys()].filter((v) => far[v] < reach * 0.22), tip = [...far.keys()].filter((v) => far[v] > reach * 0.76);
  const up = toY(sub(mean(near.map((v) => pose[0].P[v])), base[0])); const ref = near.map((v) => rot(up, sub(pose[0].P[v], base[0])));
  let worst = 0; const palms = pose.map((q, k) => {
    const r = k ? fit(near.map((v) => sub(q.P[v], base[k])), ref) : up; q.P = q.P.map((p) => rot(r, sub(p, base[k])).map((v) => v / reach)); q.N = q.N.map((m) => rot(r, m));
    worst = Math.max(worst, ...near.map((v, i) => len(sub(q.P[v], ref[i].map((c) => c / reach))))); return mean(tip.map((v) => q.P[v])).map((v) => +v.toFixed(4));
  });
  await MeshoptSimplifier.ready; const flat = new Float32Array(pose[0].P.flat()); const [slim] = MeshoptSimplifier.simplify(index, flat, 3, tris * 3, 0.03);
  // drop vertices that no triangle uses any more, in every pose alike
  const keep = [...new Set(slim)].sort((a, b) => a - b), at = new Map(keep.map((v, i) => [v, i])), idx = Uint16Array.from(slim, (v) => at.get(v));
  const buf = root.listBuffers()[0], acc = (name, type, arr) => doc.createAccessor(name).setType(type).setArray(arr).setBuffer(buf), shared = acc('index', 'SCALAR', idx), mat = arms[0].getMaterial();
  for (const s of root.listScenes()) s.dispose(); for (const x of root.listNodes()) x.dispose(); for (const m of root.listMeshes()) m.dispose(); for (const m of root.listMaterials()) if (m !== mat) m.dispose();
  const scene = doc.createScene('hands'); root.setDefaultScene(scene);
  pose.forEach((q, k) => { const pick = (l) => Float32Array.from(keep.flatMap((v) => l[v])); const p = doc.createPrimitive().setIndices(shared).setMaterial(mat).setAttribute('POSITION', acc('p' + k, 'VEC3', pick(q.P))).setAttribute('NORMAL', acc('n' + k, 'VEC3', pick(q.N))).setAttribute('TEXCOORD_0', acc('t' + k, 'VEC2', pick(q.T))); const node = doc.createNode('pose' + k).setMesh(doc.createMesh('pose' + k).addPrimitive(p)); node.setExtras({ palm: palms[k] }); scene.addChild(node); });
  mat.setMetallicRoughnessTexture(null).setEmissiveTexture(null).setEmissiveFactor([0, 0, 0]).setExtension('KHR_materials_specular', null);
  for (const [t, px] of [[mat.getBaseColorTexture(), 1024], [mat.getNormalTexture(), 512]]) t.setImage(new Uint8Array(await sharp(t.getImage()).flatten({ background: t === mat.getNormalTexture() ? '#8080ff' : '#000' }).resize(px, px).webp({ quality: 80 }).toBuffer())).setMimeType('image/webp');
  return { poses: pose.length, verts: keep.length, tris: idx.length / 3, seam: worst };
}
