import { ID, PRIMS, VEIL, STRIPS } from './gooSkin.js';

// Builds a human out of capsules and animates it. Nothing here is a canned walk: every foot is planted on a spot of floor and
// stays there until the body has passed over it, then swings to where the body is about to be. Hips, spine and arms follow the feet.
const { sin, cos, min, max, hypot, sqrt, PI, exp, abs } = Math;
const mix = (a, b, t) => a + (b - a) * t, sat = (x) => min(1, max(0, x)), clamp = (x, a, b) => max(a, min(b, x)), ss = (a, b, x) => { x = sat((x - a) / (b - a)); return x * x * (3 - 2 * x); };
const hash = (n) => { const s = sin(n * 127.1) * 43758.5453; return s - Math.floor(s); }, frac = (x) => x - Math.floor(x), turnTo = (a, b) => { const d = (b - a) % (2 * PI); return d > PI ? d - 2 * PI : d < -PI ? d + 2 * PI : d; };
export const newPose = () => ({
  x: 0, y: 0, z: 0, yaw: 0, scale: 1, speed: 0, lean: 0, crouch: 0, crawl: 0, reach: 0, tx: 0, ty: 1.5, tz: 0, look: 0,
  mouth: 0, twitch: 0, melt: 0, seed: 0, time: 0, stretch: 0, raise: 0, sway: 1, gaunt: 0, suit: 0,
  gown: 0, veil: 0, recoil: 0, open: 0, hx: 0, hy: 0, hz: 0, // a dress instead of legs, a veil over the face, thrown back by a flash, chest open, and where the heart is
  steps: 0, jolt: 0, st: null, // footfalls so far, how hard the last one was, and the motion state below
});

const limb = () => ({ x: 0, z: 0, fx: 0, fz: 0, h: 0, k: 0, air: false, self: false, yaw: 0, fy: 0 });
/** Keeps feet (and, when it crawls, hands) on the floor and works out how the rest of the body has to react. */
function motion(p) {
  const s = (p.st ||= { t: p.time, x: p.x, z: p.z, yaw: p.yaw, vx: 0, vz: 0, wy: 0, acc: 0, c: hash(p.seed), side: 0, sag: 0, sagV: 0, L: [limb(), limb(), limb(), limb()], hand: [null, null], first: true, headL: 0 });
  const dt = clamp(p.time - s.t, 0, 0.05), mx = p.x - s.x, mz = p.z - s.z, S = p.scale, cy = cos(p.yaw), sy = sin(p.yaw), jump = s.first || hypot(mx, mz) > 0.5 || p.y !== 0 || p.melt > 0.7; const inv = dt > 0 && !jump ? 1 / dt : 0, k = 1 - exp(-dt * 10);
  s.t = p.time; s.x = p.x; s.z = p.z; const ov = hypot(s.vx, s.vz); if (inv) { s.vx += (mx * inv - s.vx) * k; s.vz += (mz * inv - s.vz) * k; s.wy += (turnTo(s.yaw, p.yaw) * inv - s.wy) * k; } if (jump) { s.vx = s.vz = s.wy = s.acc = 0; } s.yaw = p.yaw;
  const v = hypot(s.vx, s.vz), run = ss(0.9, 3.1, v), f = 0.62 + v * 0.27 + p.crawl * 0.35, duty = mix(0.66, 0.44, run) * (1 - p.crawl) + 0.6 * p.crawl; s.v = v; s.run = run; s.acc += ((inv ? (v - ov) * inv : 0) - s.acc) * k; if (v > 0.25) s.c += dt * f;
  const limp = p.gaunt * 0.07, off = [0, 0.5 - limp, 0.5, 0], all = p.crawl > 0.5; p.jolt *= exp(-dt * 7);
  for (let i = 0; i < 4; i++) {
    const l = s.L[i], q = i & 1 ? 1 : -1, hand = i > 1; const R = hand ? 0.21 : mix(0.105 - run * 0.03, 0.2, p.crawl), F = hand ? 0.44 : mix(0.02, -0.72, p.crawl), hx = p.x + (R * q * cy + F * sy) * S, hz = p.z + (-R * q * sy + F * cy) * S;
    if (jump || (hand && !all)) { l.x = hx; l.z = hz; l.h = 0; l.air = false; l.yaw = p.yaw; continue; }
    const err = hypot(hx - l.x, hz - l.z), ph = frac(s.c + off[i]), up = ph >= duty, lead = (duty / f) * 0.5, lift = () => { l.air = true; l.k = 0; l.fx = l.x; l.fz = l.z; l.fy = l.yaw; };
    if (v > 0.25) { if (up && !l.air) { lift(); l.self = false; } if (l.air && !l.self) l.k = up ? (ph - duty) / (1 - duty) : 1; } else if (!l.air && err > 0.17 * S && !s.L[i ^ 1].air) { lift(); l.self = true; } // standing still: shuffle the feet back under the body
    if (l.air) {
      if (l.self || v <= 0.25) l.k += dt / 0.36; const e = ss(0, 1, l.k), tx = hx + s.vx * lead, tz = hz + s.vz * lead; l.x = mix(l.fx, tx, e); l.z = mix(l.fz, tz, e); l.yaw = l.fy + turnTo(l.fy, p.yaw + s.wy * lead) * e; const drag = i === 1 ? 1 - p.gaunt * 0.75 : 1; l.h = sin(PI * min(1, l.k)) * (0.05 + 0.19 * run) * drag * (hand ? 0.8 : 1);
      if (l.k >= 1) { l.air = false; l.h = 0; if (!hand || all) { p.steps++; p.jolt = max(p.jolt, 0.35 + run * 0.65); s.sagV -= (0.12 + 0.5 * run) * (hand ? 0.4 : 1); } }
    }
  }
  s.sagV += (-s.sag * 190 - s.sagV * 15) * dt; s.sag = clamp(s.sag + s.sagV * dt, -0.09, 0.05); if (jump) s.sag = s.sagV = 0;
  // where the feet are seen from the body: [right, forward]
  s.f = s.L.map((l) => { const dx = (l.x - p.x) / S, dz = (l.z - p.z) / S; return [dx * cy - dz * sy, dx * sy + dz * cy]; }); const w0 = s.L[0].air ? 0.12 : 1, w1 = s.L[1].air ? 0.12 : 1; s.side += (((s.f[0][0] * w0 + s.f[1][0] * w1) / (w0 + w1)) * (0.75 - run * 0.35) - s.side) * (jump ? 1 : 1 - exp(-dt * 8)); s.dt = dt; s.jump = jump; s.first = false; return s;
}

export function solvePose(skin, p) {
  const st = motion(p), S = p.scale, cy = cos(p.yaw), sy = sin(p.yaw), out = skin, tq = Math.floor(p.time * 11), tw = p.twitch, { run, f: feet } = st;
  // local (right, up, forward) -> world
  const W = (r, u, f) => [p.x + (r * cy + f * sy) * S, p.y + u * S, p.z + (-r * sy + f * cy) * S];
  const gw = p.gown || 0, rec = p.recoil || 0, sag = st.sag * (1 - gw * 0.85), count = out.a ? out.a.length : PRIMS, crawl = p.crawl * (1 - gw), breathe = sin(p.time * 1.7 + p.seed) * 0.006 + sin(p.time * 4.1) * 0.004 * run, idle = 1 - sat(st.v * 1.5);
  const jt = (k) => (hash(tq * 3.1 + k + p.seed) > 0.8 ? (hash(tq * 7.7 + k) - 0.5) * 2 * tw : 0); // sudden wrong angles
  const lean = p.lean - rec * 0.42 + run * (0.3 - gw * 0.2) + clamp(st.acc * 0.022, -0.16, 0.2) + crawl * 1.05 - sag * 0.9, sw = (sin(p.time * 0.8 + p.seed * 3) * 0.02 + sin(p.time * 0.31 + p.seed) * 0.018) * p.sway * idle, bank = clamp(st.wy * st.v * 0.028, -0.2, 0.2), stride = clamp(feet[1][1] - feet[0][1], -1, 1) * (1 - crawl) * (1 - gw * 0.8);
  const hipY = mix(mix(0.94 - p.crouch * 0.32 - run * 0.085, 0.46, crawl), 0.96 - p.crouch * 0.3, gw) + sag, hipF = -crawl * 0.32, hipR = st.side + sw;
  const sl = sin(lean), cl = cos(lean), hunch = p.gaunt * 0.1 * (1 - p.raise), up = (h, r = 0, f = 0) => { const F = f + hunch * h * h * 2.2; return [hipR + r - (st.side * 0.55 - bank * 0.8) * h + sw * h, hipY + h * cl - F * sl, hipF + h * sl + F * cl]; };
  const gt = 1 - p.gaunt * 0.28 + p.suit * 0.24, tws = -stride * 0.3, pel = stride * 0.1, drop = (st.L[0].air ? 1 : 0) - (st.L[1].air ? 1 : 0);
  const P = []; const put = (i, a, ra, b, rb) => { P[i] = [W(...a), ra * S, W(...b), rb * S]; };
  put(ID.PELVIS, up(0.0 - drop * 0.012, -0.062, -pel * 0.6), 0.1 * gt, up(0.0 + drop * 0.012, 0.062, pel * 0.6), 0.1 * gt);
  put(ID.BELLY, up(0.06), 0.116 * gt, up(0.24, 0, sin(p.time * 2.3) * 0.006), 0.115 * gt + breathe);
  put(ID.CHEST, up(0.27), 0.122 * gt + breathe, up(0.42), 0.112 * gt + breathe);
  const shY = 0.475 + p.raise * 0.04 + breathe, shW = 0.158;
  const sh = [up(shY + jt(21) * 0.05 + drop * 0.01, -shW, -tws), up(shY + jt(22) * 0.05 - drop * 0.01, shW, tws)];
  put(ID.SHOULDERS, sh[0], 0.062, sh[1], 0.062);
  // head: turns towards the target, a little behind the body, and lolls with every step
  st.headL += (clamp(-st.wy * 0.05, -0.12, 0.12) + stride * 0.05 - st.headL) * (1 - exp(-st.dt * 6)); const loll = st.headL * (1 - p.look * 0.4), nk = up(0.53), hd = up(0.70 + p.stretch * 0.25 + sag * 0.4, jt(1) * 0.05 + loll * 0.4, 0.03 + crawl * 0.03 - sag * 0.35);
  put(ID.NECK, nk, 0.046, up(0.62 + p.stretch * 0.22, loll * 0.2, 0.02), 0.044 - p.stretch * 0.012);
  const H = W(...hd), dx = p.tx - H[0], dy = p.ty - H[1], dz = p.tz - H[2], dl = hypot(dx, dy, dz) || 1;
  let fx = mix(sy, dx / dl, p.look), fy = mix(-0.06 * run - gw * 0.3 + rec * 0.5, dy / dl, p.look * (1 - rec * 0.6)), fz = mix(cy, dz / dl, p.look); fx += jt(5) * 0.5; fy += jt(6) * 0.35; let fl = hypot(fx, fy, fz) || 1; fx /= fl; fy /= fl; fz /= fl;
  const tilt = 0.12 * sin(p.time * 0.43 + p.seed * 5) * p.look + loll * 1.6 + jt(9) * 1.1; let rx = fz, rz = -fx; const rl = hypot(rx, rz) || 1; rx /= rl; rz /= rl;
  let ux = fy * rz, uy = fz * rx - fx * rz, uz = -fy * rx; uy = abs(uy) < 0.05 ? 0.05 : uy; if (uy < 0) { ux = -ux; uy = -uy; uz = -uz; }
  const ct = cos(tilt), stl = sin(tilt); ux = ux * ct + rx * stl; uy *= ct; uz = uz * ct + rz * stl; const ul = hypot(ux, uy, uz); ux /= ul; uy /= ul; uz /= ul;
  const at = (u, f, r = 0) => [H[0] + (ux * u + fx * f + rx * r) * S, H[1] + (uy * u + fy * f) * S, H[2] + (uz * u + fz * f + rz * r) * S];
  P[ID.SKULL] = [at(0.03, -0.022), 0.094 * S, at(0.022, 0.022), 0.086 * S]; const jaw = p.mouth * 0.085 + p.jolt * 0.012 * p.mouth; P[ID.JAW] = [at(-0.05 - jaw * 0.4, 0.015), 0.06 * S, at(-0.078 - jaw, 0.05), 0.04 * S]; P[ID.NOSE] = [at(0.03, 0.092), 0.012 * S, at(-0.012, 0.108), 0.016 * S];
  const u = skin.uniforms; u.uHead.value.set(...at(0, 0), 0.115 * S); u.uHeadF.value.set(fx, fy, fz); u.uHeadU.value.set(ux, uy, uz); u.uMouth.value = p.mouth;

  // two-bone IK, joint pushed towards (hx,hy,hz)
  const ik = (A, T, l1, l2, hx, hy, hz) => {
    let x = T[0] - A[0], y = T[1] - A[1], z = T[2] - A[2], d = hypot(x, y, z) || 1e-4; const m = (l1 + l2) * 0.998; if (d > m) { x *= m / d; y *= m / d; z *= m / d; d = m; }
    const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = sqrt(max(0, l1 * l1 - a * a)); x /= d; y /= d; z /= d; const k = hx * x + hy * y + hz * z; let px = hx - x * k, py = hy - y * k, pz = hz - z * k; const pl = hypot(px, py, pz) || 1;
    return [[A[0] + x * a + (px / pl) * h, A[1] + y * a + (py / pl) * h, A[2] + z * a + (pz / pl) * h], [A[0] + x * d, A[1] + y * d, A[2] + z * d]];
  };
  for (let s = 0; s < 2; s++) {
    const q = s ? 1 : -1, L = 1 + p.stretch * 0.5, opp = feet[1 - s][1] * (1 - crawl);
    // arms swing with the opposite foot; the hands are weights on the end of them, so they arrive late and overshoot
    const A = W(...sh[s]), hang = W(q * (0.225 + run * 0.02 + abs(bank) * 0.3) + hipR, hipY - 0.13 + run * 0.17 + max(0, opp) * 0.22, hipF + opp * 0.72 + lean * 0.2 + 0.05 + run * 0.12);
    const pw = st.L[2 + s], front = [pw.x, p.y + (0.045 + pw.h) * S, pw.z]; let T = hang.map((v, i) => mix(v, front[i], crawl));
    const upT = W(q * 0.34, 1.86, 0.15); if (gw > 0) { const fold = W(q * 0.045 + hipR, hipY + 0.1, 0.21); T = T.map((v, i) => mix(v, fold[i], gw * (1 - rec))); } if (rec > 0) { const wide = W(q * 0.62, 1.12 + sin(p.time * 21 + s) * 0.03, -0.12); T = T.map((v, i) => mix(v, wide[i], rec * 0.85)); }
    T = T.map((v, i) => mix(v, upT[i], p.raise));
    if (p.reach > 0) { const dx2 = p.tx - A[0], dy2 = p.ty - 0.12 - A[1], dz2 = p.tz - A[2], d = hypot(dx2, dy2, dz2) || 1, r = min(d, 0.62 * S * L) * (0.93 + 0.07 * sin(p.time * 5.3 + s * 2.6)); const w = [A[0] + (dx2 / d) * r + cy * q * 0.06, A[1] + (dy2 / d) * r + sin(p.time * 9 + s * 2) * 0.03 + jt(30 + s) * 0.05, A[2] + (dz2 / d) * r - sy * q * 0.06]; const k = ss(0, 1, sat(p.reach * 1.25 - s * 0.25 * (hash(p.seed + 5) > 0.5 ? 1 : -1))); T = T.map((v, i) => mix(v, w[i], k)); }
    let hd2 = st.hand[s]; if (!hd2 || st.jump) hd2 = st.hand[s] = { p: [...T], v: [0, 0, 0] }; else { const K = mix(150, 330, max(p.reach, crawl)), C = 2 * sqrt(K) * mix(0.5, 0.85, crawl), n = max(1, Math.ceil(st.dt / 0.012)), h = st.dt / n, V = [st.vx, 0, st.vz]; for (let i = 0; i < 3; i++) for (let j = 0; j < n; j++) { hd2.v[i] += ((T[i] - hd2.p[i]) * K - (hd2.v[i] - V[i]) * C) * h; hd2.p[i] += hd2.v[i] * h; } if (crawl < 0.5 && hd2.p[1] < p.y + 0.04) hd2.p[1] = p.y + 0.04; } T = hd2.p;
    const l = 0.3 * S * L, [el, wr] = ik(A, T, l, l * 0.95, q * cy * 0.6 - sy * 0.7, -0.4 + crawl, -q * sy * 0.6 - cy * 0.7);
    P[ID.UARM + s] = [A, 0.05 * S * gt, el, 0.043 * S * gt]; P[ID.FARM + s] = [el, 0.043 * S * gt, wr, (0.03 + p.suit * 0.014 + gw * 0.022) * S];
    // hand frame: h along the hand, n out of the palm, l across the knuckles
    let hx = wr[0] - el[0], hy = wr[1] - el[1], hz = wr[2] - el[2]; { const hl = hypot(hx, hy, hz) || 1, flat = crawl * (1 - sat(pw.h * 9)); hx = mix(hx / hl, sy, flat * 0.85); hy = mix(hy / hl, -0.12, flat * 0.85); hz = mix(hz / hl, cy, flat * 0.85); const g = hypot(hx, hy, hz) || 1; hx /= g; hy /= g; hz /= g; }
    let lx = cy, lz = -sy, ly = 0; { const d = lx * hx + lz * hz; lx -= hx * d; ly -= hy * d; lz -= hz * d; const g = hypot(lx, ly, lz) || 1; lx /= g; ly /= g; lz /= g; } const nx = ly * hz - lz * hy, ny = lz * hx - lx * hz, nz = lx * hy - ly * hx;
    const pe = [wr[0] + hx * 0.07 * S, wr[1] + hy * 0.07 * S, wr[2] + hz * 0.07 * S]; P[ID.PALM + s] = [wr, 0.03 * S, pe, 0.036 * S];
    const claw = max(p.reach, p.raise * 0.8, crawl * 0.6), len = (0.05 + claw * 0.036 + p.gaunt * 0.026) * S, dir = (a, o) => [hx * cos(a) + nx * sin(a) + lx * o, hy * cos(a) + ny * sin(a) + ly * o, hz * cos(a) + nz * sin(a) + lz * o], ext = (a, d, k) => [a[0] + d[0] * k, a[1] + d[1] * k, a[2] + d[2] * k];
    for (let f = 0; f < 4; f++) {
      const o = (f - 1.5) * (0.0215 + claw * 0.013) * S, a = [pe[0] + lx * o, pe[1] + ly * o, pe[2] + lz * o], sp = (f - 1.5) * claw * 0.2, wave = sin(p.time * 5.2 - f * 0.85 + s * 1.7), c1 = mix(0.32 + 0.05 * wave, -0.12 + wave * 0.2, claw) + jt(40 + f) * 0.6, c2 = mix(0.55 + f * 0.05, 0.85 + 0.35 * sin(p.time * 5.2 - f * 0.85 - 0.9 + s * 1.7), claw), m = ext(a, dir(c1, sp), len * (f === 3 ? 0.84 : 1)), e = ext(m, dir(c1 + c2, sp * 0.7), len * 0.92 * (f === 3 ? 0.84 : 1));
      P[ID.FINGER + s * 4 + f] = [a, 0.0118 * S, m, 0.0098 * S]; P[ID.TIP + s * 4 + f] = [m, 0.0097 * S, e, 0.0052 * S];
    }
    { const a = [wr[0] + (hx * 0.02 - lx * q * 0.022) * S, wr[1] + (hy * 0.02 - ly * q * 0.022) * S, wr[2] + (hz * 0.02 - lz * q * 0.022) * S], o = -q * (0.6 + claw * 0.45), m = ext(a, dir(0.35, o), 0.042 * S), e = ext(m, dir(0.6 + 0.2 * sin(p.time * 4 + s), o * 0.45), 0.042 * S * (1 + claw * 0.4)); P[ID.THUMB + s * 2] = [a, 0.0165 * S, m, 0.0125 * S]; P[ID.THUMB + s * 2 + 1] = [m, 0.0122 * S, e, 0.0074 * S]; }
    // legs: the heel peels off the floor before the foot leaves it, and the toes come up before it lands
    const hip = W(...up(-0.03 + (s ? 1 : -1) * drop * 0.012, q * 0.085, q * pel * 0.6)), ft = st.L[s], behind = max(0, -feet[s][1] - 0.02) * (1 - crawl), heel = ft.air ? mix(0.9 * run + 0.35, -0.38, ss(0.1, 0.85, ft.k)) * (1 - crawl) : ss(0.12, 0.5, behind) * 0.95, fc = cos(ft.yaw), fs = sin(ft.yaw), ank = 0.075 + ft.h + max(0, sin(heel)) * 0.13, foot = [ft.x + fs * max(0, sin(heel)) * 0.07 * S, p.y + ank * S, ft.z + fc * max(0, sin(heel)) * 0.07 * S];
    if (crawl > 0.5) foot[1] = p.y + (0.05 + ft.h) * S; const [kn, an] = ik(hip, foot, 0.44 * S, 0.44 * S, sy + q * cy * (0.12 + crawl), 0.1 + crawl * 0.8, cy - q * sy * (0.12 + crawl)); P[ID.THIGH + s] = [hip, 0.078 * S * gt, kn, 0.055 * S * gt]; P[ID.SHIN + s] = [kn, 0.055 * S * gt, an, (0.036 + p.suit * 0.026) * S];
    const toe = 0.15 * S * cos(heel); P[ID.FOOT + s] = [[an[0], an[1] - 0.022 * S, an[2]], 0.04 * S, [an[0] + fs * toe, max(p.y + 0.03, an[1] - (0.045 + sin(heel) * 0.15) * S), an[2] + fc * toe], 0.032 * S];
  }
  // spare strands: goo stretched between the body and the floor
  for (let k = 0; k < 4; k++) { const a = k * 1.57 + p.seed + sin(p.time * 0.6 + k) * 0.4, r = 0.2 + 0.1 * sin(p.time * 0.9 + k * 2) + run * 0.2; const F = [p.x + sin(a) * r - sy * run * 0.3, 0.0, p.z + cos(a) * r - cy * run * 0.3], B = W(...up(0.04 + (k % 2) * 0.12, (k - 1.5) * 0.05)); P[ID.EXTRA + k] = p.suit > 0.5 ? [B, 0.02 * S, B, 0.02 * S] : [F, 0.055 * S, B, 0.017 * S]; }

  if (gw > 0) { // the gown: ten folds from the waist to a hem that drags behind her
    const hem = (st.hem ||= [0, 0]), lag = st.jump ? 1 : 1 - exp(-st.dt * 3.5), to = (a, b) => a.map((v, i) => mix(v, b[i], gw)); hem[0] += (clamp(-st.vx * 0.2, -0.5, 0.5) - hem[0]) * lag; hem[1] += (clamp(-st.vz * 0.2, -0.5, 0.5) - hem[1]) * lag;
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * 2 * PI + 0.31, sa = sin(a), ca = cos(a), back = max(0, -ca), fl = 0.255 + 0.035 * sin(k * 2.4 + p.time * 0.8), t = (0.5 + 0.6 * back) * S, B = W(sa * fl + hipR, 0.055, ca * fl - back * 0.17), i = ID.THIGH + k, o = P[i];
      P[i] = [to(o[0], W(...up(0.07, sa * 0.068, ca * 0.045))), mix(o[1], 0.074 * S, gw), to(o[2], [B[0] + hem[0] * t, B[1], B[2] + hem[1] * t]), mix(o[3], 0.118 * S, gw)];
    }
  }
  if (count > PRIMS) for (let k = 0; k < STRIPS; k++) { // the veil: lowered it hangs all round the head, lifted it falls behind the ears
    const o = P[ID.PELVIS][0]; if (gw < 0.02) { P[VEIL + k] = [o, 0.01 * S, o, 0.01 * S]; continue; }
    let a = (k / STRIPS) * 2 * PI; if (a > PI) a -= 2 * PI; a = mix((a < 0 ? -1 : 1) * max(abs(a), 1.45 + (k % 3) * 0.2), a, p.veil); const sa = sin(a), ca = cos(a), back = 0.5 - 0.5 * ca, len = mix(0.36, 1.02, back) * (0.97 + 0.03 * sin(k * 5)), hem = st.hem, fh = hypot(fx, fz) || 1;
    const c0 = at(0.05 + 0.02 * back, ca * 0.07, sa * 0.068), ox = (fx / fh) * ca + rx * sa, oz = (fz / fh) * ca + rz * sa, fly = 0.075 + 0.1 * back + 0.012 * sin(p.time * 1.1 + k); P[VEIL + k] = [c0, 0.036 * S * gw, [c0[0] + (ox * fly + hem[0] * len * 0.8) * S, max(p.y + 0.1, c0[1] - len * S), c0[2] + (oz * fly + hem[1] * len * 0.8) * S], 0.034 * S * gw];
  }
  [p.hx, p.hy, p.hz] = W(...up(0.35, 0, 0.115 * gt)); if (u.uHeart) u.uHeart.value.set(p.hx, p.hy, p.hz, p.open); if (u.uAxis) u.uAxis.value.set(p.x + (st.hem ? st.hem[0] * 0.3 : 0), p.z + (st.hem ? st.hem[1] * 0.3 : 0), p.yaw);

  // melt: every capsule slumps to its own spot in a puddle, top of the body last
  const m = p.melt;
  for (let i = 0; i < count; i++) {
    let [a, ra, b, rb] = P[i];
    if (m > 0) {
      const top = sat(max(a[1], b[1]) / 1.75), k = ss(top * 0.42, top * 0.42 + 0.58, m), a1 = hash(i * 1.3 + p.seed) * 6.283, r1 = sqrt(hash(i * 2.7)) * 0.62 * S, wob = sin(p.time * 1.4 + i) * 0.05, a2 = a1 + 0.9 + hash(i) * 1.2, r2 = r1 * 0.55 + 0.16;
      const pa = [p.x + sin(a1) * (r1 + wob), -0.012, p.z + cos(a1) * (r1 + wob)], pb = [p.x + sin(a2) * r2, -0.012, p.z + cos(a2) * r2], r = 0.05 + hash(i * 5.1) * 0.03;
      const drop = k * k; a = [mix(a[0], pa[0], k), mix(a[1], pa[1], drop), mix(a[2], pa[2], k)]; b = [mix(b[0], pb[0], k), mix(b[1], pb[1], drop), mix(b[2], pb[2], k)]; ra = mix(ra, r, k) * (1 + 0.5 * sin(k * PI)); rb = mix(rb, r, k) * (1 + 0.35 * sin(k * PI));
      const sink = ss(0.93, 1, m); ra *= 1 - sink * 0.9; rb *= 1 - sink * 0.9;
    }
    out.set(i, a[0], a[1], a[2], ra, b[0], b[1], b[2], rb);
  }
  u.uK.value = mix(0.022 + gw * 0.008, 0.085, sat(m * 3) * (1 - ss(0.9, 1, m) * 0.6)) * S;
  u.uEyes.value = 1 - sat(m * 4);
}
