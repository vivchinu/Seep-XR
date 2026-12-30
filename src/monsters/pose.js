import { ID, PRIMS } from './gooSkin.js';

// Builds a human out of capsules and animates it with two-bone IK. Everything is in world space.
const { sin, cos, min, max, hypot, sqrt, PI } = Math;
const mix = (a, b, t) => a + (b - a) * t, sat = (x) => min(1, max(0, x)), ss = (a, b, x) => { x = sat((x - a) / (b - a)); return x * x * (3 - 2 * x); };
const hash = (n) => { const s = sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };
export const newPose = () => ({
  x: 0, y: 0, z: 0, yaw: 0, scale: 1, phase: 0, speed: 0, lean: 0, crouch: 0, crawl: 0, reach: 0, tx: 0, ty: 1.5, tz: 0, look: 0,
  mouth: 0, twitch: 0, melt: 0, seed: 0, time: 0, stretch: 0, raise: 0, sway: 1, gaunt: 0, suit: 0,
});

export function solvePose(skin, p) {
  const S = p.scale, cy = cos(p.yaw), sy = sin(p.yaw), out = skin, tq = Math.floor(p.time * 11), tw = p.twitch;
  // local (right, up, forward) -> world
  const W = (r, u, f) => [p.x + (r * cy + f * sy) * S, p.y + u * S, p.z + (-r * sy + f * cy) * S];
  const run = sat(p.speed / 3.4), g = p.phase, crawl = p.crawl, breathe = sin(p.time * 1.7 + p.seed) * 0.006;
  const bob = Math.abs(sin(g)) * 0.05 * run, lean = p.lean + run * 0.22 + crawl * 1.05, sw = sin(p.time * 0.8 + p.seed * 3) * 0.02 * p.sway;
  const hipY = mix(0.94 - p.crouch * 0.32, 0.46, crawl) + bob, hipF = -crawl * 0.32, hipR = sin(g) * 0.035 * run + sw;
  const sl = sin(lean), cl = cos(lean), up = (h, r = 0, f = 0) => [hipR + r + sw * h, hipY + h * cl - f * sl, hipF + h * sl + f * cl];
  const gt = 1 - p.gaunt * 0.28 + p.suit * 0.24, tws = sin(g) * 0.16 * run;
  const P = []; const put = (i, a, ra, b, rb) => { P[i] = [W(...a), ra * S, W(...b), rb * S]; };
  put(ID.PELVIS, up(0.0, -0.062), 0.1 * gt, up(0.0, 0.062), 0.1 * gt);
  put(ID.BELLY, up(0.06), 0.116 * gt, up(0.24), 0.115 * gt + breathe);
  put(ID.CHEST, up(0.27), 0.122 * gt + breathe, up(0.42), 0.112 * gt + breathe);
  const shY = 0.475 + p.raise * 0.04, shW = 0.158;
  const sh = [up(shY, -shW, -tws * 0.4), up(shY, shW, tws * 0.4)];
  put(ID.SHOULDERS, sh[0], 0.062, sh[1], 0.062);
  // head: turns towards the target, with sudden wrong angles when it twitches
  const jt = (k) => (hash(tq * 3.1 + k + p.seed) > 0.8 ? (hash(tq * 7.7 + k) - 0.5) * 2 * tw : 0);
  const nk = up(0.53), hd = up(0.70 + p.stretch * 0.25, jt(1) * 0.05, 0.03 + crawl * 0.03);
  put(ID.NECK, nk, 0.046, up(0.62 + p.stretch * 0.22, 0, 0.02), 0.044 - p.stretch * 0.012);
  const H = W(...hd), dx = p.tx - H[0], dy = p.ty - H[1], dz = p.tz - H[2], dl = hypot(dx, dy, dz) || 1;
  let fx = mix(sy, dx / dl, p.look), fy = mix(0, dy / dl, p.look), fz = mix(cy, dz / dl, p.look); fx += jt(5) * 0.5; fy += jt(6) * 0.35; let fl = hypot(fx, fy, fz) || 1; fx /= fl; fy /= fl; fz /= fl;
  const tilt = 0.12 * sin(p.time * 0.43 + p.seed * 5) * p.look + jt(9) * 1.1; let rx = fz, rz = -fx; const rl = hypot(rx, rz) || 1; rx /= rl; rz /= rl;
  let ux = fy * rz, uy = fz * rx - fx * rz, uz = -fy * rx; uy = Math.abs(uy) < 0.05 ? 0.05 : uy; if (uy < 0) { ux = -ux; uy = -uy; uz = -uz; }
  const ct = cos(tilt), st = sin(tilt); ux = ux * ct + rx * st; uy *= ct; uz = uz * ct + rz * st; const ul = hypot(ux, uy, uz); ux /= ul; uy /= ul; uz /= ul;
  const at = (u, f, r = 0) => [H[0] + (ux * u + fx * f + rx * r) * S, H[1] + (uy * u + fy * f) * S, H[2] + (uz * u + fz * f + rz * r) * S];
  P[ID.SKULL] = [at(0.03, -0.022), 0.094 * S, at(0.022, 0.022), 0.086 * S]; const jaw = p.mouth * 0.085; P[ID.JAW] = [at(-0.05 - jaw * 0.4, 0.015), 0.06 * S, at(-0.078 - jaw, 0.05), 0.04 * S]; P[ID.NOSE] = [at(0.03, 0.092), 0.012 * S, at(-0.012, 0.108), 0.016 * S];
  const u = skin.uniforms; u.uHead.value.set(...at(0, 0), 0.115 * S); u.uHeadF.value.set(fx, fy, fz); u.uHeadU.value.set(ux, uy, uz); u.uMouth.value = p.mouth;

  // two-bone IK, joint pushed towards (hx,hy,hz)
  const ik = (A, T, l1, l2, hx, hy, hz) => {
    let x = T[0] - A[0], y = T[1] - A[1], z = T[2] - A[2], d = hypot(x, y, z) || 1e-4; const m = (l1 + l2) * 0.998; if (d > m) { x *= m / d; y *= m / d; z *= m / d; d = m; }
    const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = sqrt(max(0, l1 * l1 - a * a)); x /= d; y /= d; z /= d; const k = hx * x + hy * y + hz * z; let px = hx - x * k, py = hy - y * k, pz = hz - z * k; const pl = hypot(px, py, pz) || 1;
    return [[A[0] + x * a + (px / pl) * h, A[1] + y * a + (py / pl) * h, A[2] + z * a + (pz / pl) * h], [A[0] + x * d, A[1] + y * d, A[2] + z * d]];
  };
  for (let s = 0; s < 2; s++) {
    const q = s ? 1 : -1, ph = g + (s ? 0 : PI), L = 1 + p.stretch * 0.5;
    // arms
    const A = W(...sh[s]), hang = W(q * 0.24 + hipR, hipY - 0.13 - run * -0.12, hipF + sin(ph + PI) * 0.34 * run + lean * 0.2 + 0.04 + run * 0.1);
    const front = W(q * 0.2, 0.05 + max(0, cos(ph)) * 0.16, 0.42 + sin(ph) * 0.3); let T = hang.map((v, i) => mix(v, front[i], crawl));
    const upT = W(q * 0.34, 1.86, 0.15); T = T.map((v, i) => mix(v, upT[i], p.raise));
    if (p.reach > 0) { const dx2 = p.tx - A[0], dy2 = p.ty - 0.12 - A[1], dz2 = p.tz - A[2], d = hypot(dx2, dy2, dz2) || 1, r = min(d, 0.62 * S * L); const w = [A[0] + (dx2 / d) * r + cy * q * 0.06, A[1] + (dy2 / d) * r + sin(p.time * 9 + s * 2) * 0.03, A[2] + (dz2 / d) * r - sy * q * 0.06]; T = T.map((v, i) => mix(v, w[i], p.reach)); }
    const l = 0.3 * S * L, [el, wr] = ik(A, T, l, l * 0.95, q * cy * 0.6 - sy * 0.7, -0.4 + crawl, -q * sy * 0.6 - cy * 0.7);
    P[ID.UARM + s] = [A, 0.05 * S * gt, el, 0.043 * S * gt]; P[ID.FARM + s] = [el, 0.043 * S * gt, wr, (0.03 + p.suit * 0.014) * S];
    let hx = wr[0] - el[0], hy = wr[1] - el[1], hz = wr[2] - el[2]; const hl = hypot(hx, hy, hz) || 1; hx /= hl; hy /= hl; hz /= hl; const pe = [wr[0] + hx * 0.07 * S, wr[1] + hy * 0.07 * S, wr[2] + hz * 0.07 * S]; P[ID.PALM + s] = [wr, 0.03 * S, pe, 0.036 * S];
    const claw = max(p.reach, p.raise * 0.8, crawl * 0.6), fln = (0.085 + claw * 0.07 + p.gaunt * 0.05) * S;
    for (let f = 0; f < 4; f++) { const o = (f - 1.5) * (0.02 + claw * 0.017) * S, spread = (f - 1.5) * claw * 0.24, bx = pe[0] + cy * o, bz = pe[2] - sy * o, fxx = hx + cy * spread, fzz = hz - sy * spread, cu = sin(p.time * 7 + f * 1.7 + s) * 0.12 * claw; P[ID.FINGER + s * 4 + f] = [[bx, pe[1], bz], 0.0125 * S, [bx + fxx * fln, pe[1] + (hy + cu - 0.1) * fln, bz + fzz * fln], 0.0075 * S]; }
    // legs
    const hip = W(...up(-0.03, q * 0.085)), str = 0.42 * run, lift = max(0, cos(ph)) * (0.2 * run + 0.02 * sat(p.speed));
    const foot = crawl > 0.5 ? W(q * 0.2, 0.05 + max(0, cos(ph)) * 0.1, -0.75 + sin(ph) * 0.24) : W(q * 0.1, 0.075 + lift, sin(ph) * str + hipF * 0.4);
    const [kn, an] = ik(hip, foot, 0.44 * S, 0.44 * S, sy + q * cy * (0.12 + crawl), 0.1 + crawl * 0.8, cy - q * sy * (0.12 + crawl)); P[ID.THIGH + s] = [hip, 0.078 * S * gt, kn, 0.055 * S * gt]; P[ID.SHIN + s] = [kn, 0.055 * S * gt, an, (0.036 + p.suit * 0.026) * S];
    P[ID.FOOT + s] = [[an[0], an[1] - 0.022 * S, an[2]], 0.04 * S, [an[0] + sy * 0.15 * S, max(0.03, an[1] - 0.045 * S), an[2] + cy * 0.15 * S], 0.032 * S];
  }
  // spare strands: goo stretched between the body and the floor
  for (let k = 0; k < 4; k++) { const a = k * 1.57 + p.seed + sin(p.time * 0.6 + k) * 0.4, r = 0.2 + 0.1 * sin(p.time * 0.9 + k * 2) + run * 0.2; const F = [p.x + sin(a) * r - sy * run * 0.3, 0.0, p.z + cos(a) * r - cy * run * 0.3], B = W(...up(0.04 + (k % 2) * 0.12, (k - 1.5) * 0.05)); P[ID.EXTRA + k] = p.suit > 0.5 ? [B, 0.02 * S, B, 0.02 * S] : [F, 0.055 * S, B, 0.017 * S]; }

  // melt: every capsule slumps to its own spot in a puddle, top of the body last
  const m = p.melt;
  for (let i = 0; i < PRIMS; i++) {
    let [a, ra, b, rb] = P[i];
    if (m > 0) {
      const top = sat(max(a[1], b[1]) / 1.75), k = ss(top * 0.42, top * 0.42 + 0.58, m), a1 = hash(i * 1.3 + p.seed) * 6.283, r1 = sqrt(hash(i * 2.7)) * 0.62 * S, wob = sin(p.time * 1.4 + i) * 0.05, a2 = a1 + 0.9 + hash(i) * 1.2, r2 = r1 * 0.55 + 0.16;
      const pa = [p.x + sin(a1) * (r1 + wob), -0.012, p.z + cos(a1) * (r1 + wob)], pb = [p.x + sin(a2) * r2, -0.012, p.z + cos(a2) * r2], r = 0.05 + hash(i * 5.1) * 0.03;
      const drop = k * k; a = [mix(a[0], pa[0], k), mix(a[1], pa[1], drop), mix(a[2], pa[2], k)]; b = [mix(b[0], pb[0], k), mix(b[1], pb[1], drop), mix(b[2], pb[2], k)]; ra = mix(ra, r, k) * (1 + 0.5 * sin(k * PI)); rb = mix(rb, r, k) * (1 + 0.35 * sin(k * PI));
      const sink = ss(0.93, 1, m); ra *= 1 - sink * 0.9; rb *= 1 - sink * 0.9;
    }
    out.set(i, a[0], a[1], a[2], ra, b[0], b[1], b[2], rb);
  }
  u.uK.value = mix(0.022, 0.085, sat(m * 3) * (1 - ss(0.9, 1, m) * 0.6)) * S;
  u.uEyes.value = 1 - sat(m * 4);
}
