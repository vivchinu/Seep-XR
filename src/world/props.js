import { L } from '../core/textures.js';

// Prop kit. Every function draws into a Builder that has already been placed with b.place(...); +z is the front.
const PROFILE = [[-0.42, 0], [-0.42, 1.8], [0.2, 1.8], [0.24, 1.56], [0.03, 1.5], [0.15, 1.0], [0.43, 0.92], [0.43, 0.82], [0.3, 0.76], [0.3, 0]];
// the three playable cabinets
export const CABS = {
  arcade: { x: 4.55, z: 38, ry: Math.PI / 2, title: 'SEEP-MAN', color: '#ff2a50' },
  carnival: { x: 62.45, z: 34.6, ry: -Math.PI / 2, title: 'HEADLINERS', color: '#ffb040' },
  drain: { x: 4.55, z: 9.5, ry: Math.PI / 2, title: 'LAST BREATH', color: '#5dff8a' },
};
export const SCREEN = { y: 1.25, z: 0.096, tilt: -0.2355, w: 0.56, h: 0.47 };

export function cabinet(b, body = [0.05, 0.02, 0.03], trim = [1, 0.05, 0.04], glow = 2.2, art = [0.5, 0.02, 0.03]) {
  const W = 0.36, T = 0.025;
  // the profile is concave, so fan it from the back in convex slices
  const slices = [[0, 9, 8, 7, 6, 5], [0, 5, 4, 1], [1, 4, 3, 2]];
  for (const s of [-1, 1]) for (const [x, flip] of [[s * (W + T), s > 0], [s * W, s < 0]]) for (const k of slices) {
    const pts = k.map((i) => [x, PROFILE[i][1], PROFILE[i][0]]); if (!flip) pts.reverse();
    b.poly(pts, pts.map((p) => [p[2], p[1]]), L.PAINT, body);
  }
  for (let i = 1; i < PROFILE.length; i++) { // skins between the side panels
    const [z0, y0] = PROFILE[i - 1], [z1, y1] = PROFILE[i], col = i === 3 ? trim : i === 9 ? art : body;
    if (i !== 5) b.quad([W, y0, z0], [-W, y0, z0], [-W, y1, z1], [W, y1, z1], L.PAINT, col, { em: i === 3 ? glow * 0.6 : 0 });
  }
  for (const s of [-1, 1]) for (let i = 2; i < PROFILE.length; i++) { // lit T-molding on the front edges
    const [z0, y0] = PROFILE[i - 1], [z1, y1] = PROFILE[i]; b.tube([s * (W + T / 2), y0, z0], [s * (W + T / 2), y1, z1], 0.014, L.RUBBER, trim, { em: glow, caps: false }, 5);
  }
  // screen bezel, coin door, speaker slots
  b.quad([-W, 1.0, 0.148], [W, 1.0, 0.148], [W, 1.5, 0.028], [-W, 1.5, 0.028], L.RUBBER, [0.012, 0.012, 0.014]);
  b.box(0, 0.42, 0.305, 0.34, 0.4, 0.02, L.PAINT, [0.09, 0.08, 0.08]); for (const x of [-0.07, 0.07]) b.box(x, 0.5, 0.32, 0.05, 0.09, 0.015, L.RUBBER, trim, { em: glow * 0.7 });
  for (let k = 0; k < 6; k++) b.box(0, 1.515 + k * 0.004, 0.06 + k * 0.026, 0.4, 0.004, 0.01, L.RUBBER, [0.01, 0.01, 0.01]);
}
export function crt(b, scale = 1, screen = [0.05, 0.05, 0.06], em = 0) {
  const s = scale; b.box(0, 0.24 * s, -0.05 * s, 0.52 * s, 0.46 * s, 0.16 * s, L.RUBBER, [0.34, 0.31, 0.26]); b.box(0, 0.23 * s, -0.27 * s, 0.4 * s, 0.36 * s, 0.32 * s, L.RUBBER, [0.27, 0.25, 0.21]);
  b.box(0, 0.26 * s, 0.033 * s, 0.42 * s, 0.33 * s, 0.01 * s, L.RUBBER, screen, { em }); b.box(0, 0.01, -0.12 * s, 0.3 * s, 0.04, 0.3 * s, L.RUBBER, [0.2, 0.18, 0.15]);
}
export function chair(b, c = [0.12, 0.05, 0.03]) {
  for (const [x, z] of [[-0.19, -0.19], [0.19, -0.19], [-0.19, 0.19], [0.19, 0.19]]) b.box(x, z < 0 ? 0.45 : 0.22, z, 0.035, z < 0 ? 0.9 : 0.44, 0.035, L.RUST, [0.8, 0.8, 0.8]);
  b.box(0, 0.45, 0, 0.44, 0.04, 0.44, L.PLANKS, c.map((v) => v * 6)); b.box(0, 0.76, -0.19, 0.42, 0.22, 0.03, L.PLANKS, c.map((v) => v * 6));
}
export function table(b, w = 1.2, d = 0.6, h = 0.74) {
  b.box(0, h, 0, w, 0.04, d, L.PLANKS, [1, 0.9, 0.8]); for (const x of [-1, 1]) for (const z of [-1, 1]) b.box(x * (w / 2 - 0.05), h / 2, z * (d / 2 - 0.05), 0.05, h, 0.05, L.RUST, [0.7, 0.7, 0.7]);
}
export function locker(b, c = [0.12, 0.13, 0.12], ajar = 0) {
  b.box(0, 0.95, 0, 0.42, 1.9, 0.46, L.PAINT, c); b.box(-0.21 + 0.21 * Math.cos(ajar), 0.97, 0.235 + 0.21 * Math.sin(ajar), 0.4, 1.8, 0.02, L.PAINT, c.map((v) => v * 1.2));
  for (let k = 0; k < 5; k++) b.box(0, 1.55 + k * 0.045, 0.25, 0.22, 0.012, 0.01, L.RUBBER, [0.01, 0.01, 0.01]);
}
export function crate(b, s = 0.6) {
  b.box(0, s / 2, 0, s, s, s, L.PLANKS, [0.85, 0.75, 0.6]); const e = s / 2 + 0.008; for (const y of [0.05, s - 0.05]) for (const k of [-1, 1]) { b.box(0, y, k * e, s + 0.03, 0.08, 0.025, L.PLANKS, [0.6, 0.5, 0.4]); b.box(k * e, y, 0, 0.025, 0.08, s + 0.03, L.PLANKS, [0.6, 0.5, 0.4]); }
}
export function barrel(b, c = [0.35, 0.04, 0.03]) { b.tube([0, 0, 0], [0, 0.88, 0], 0.29, L.RUST, [1, 1, 1], {}, 14); for (const y of [0.3, 0.6]) b.tube([0, y - 0.015, 0], [0, y + 0.015, 0], 0.305, L.PAINT, c, {}, 14); }
export function wetFloor(b) { for (const s of [-1, 1]) b.quad(...(s > 0 ? [[-0.14, 0, 0.13], [0.14, 0, 0.13], [0.11, 0.6, 0.01], [-0.11, 0.6, 0.01]] : [[0.14, 0, -0.13], [-0.14, 0, -0.13], [-0.11, 0.6, -0.01], [0.11, 0.6, -0.01]]), L.RUBBER, [0.6, 0.42, 0.02]); }
export function pipeRun(b, x0, y, z0, x1, z1, r = 0.05) {
  const d = Math.hypot(x1 - x0, z1 - z0); b.tube([x0, y, z0], [x1, y, z1], r, L.RUST, [1, 1, 1], {}, 7);
  for (let t = 0.5; t < d; t += 1.5) { const f = t / d, x = x0 + (x1 - x0) * f, z = z0 + (z1 - z0) * f, k = 0.04 / d; b.tube([x - (x1 - x0) * k, y, z - (z1 - z0) * k], [x + (x1 - x0) * k, y, z + (z1 - z0) * k], r * 1.35, L.PAINT, [0.1, 0.09, 0.09], {}, 7); }
}
export function lampBody(b, l) {
  const c = l.color, em = Math.min(9, 4.2 * Math.max(0.6, l.I));
  if (l.kind === 'panel') {
    b.quad([-0.6, -0.005, -0.3], [0.6, -0.005, -0.3], [0.6, -0.005, 0.3], [-0.6, -0.005, 0.3], L.LAMP, c, { em, goo: 0, fit: 1 });
    for (const [x, z, w, d] of [[0, -0.32, 1.28, 0.05], [0, 0.32, 1.28, 0.05], [-0.62, 0, 0.05, 0.6], [0.62, 0, 0.05, 0.6]]) b.box(x, 0.0, z, w, 0.06, d, L.PAINT, [0.16, 0.15, 0.14], { goo: 0 });
  } else if (l.kind === 'strip') {
    b.box(0, -0.12, 0, 2.6, 0.05, 0.07, L.LAMP, c, { em, goo: 0 }); b.box(0, -0.06, 0, 2.7, 0.07, 0.14, L.PAINT, [0.03, 0.03, 0.035], { goo: 0 });
  } else if (l.kind === 'bulb') {
    b.tube([0, 0.06, 0], [0, -0.45, 0], 0.01, L.RUBBER, [0.02, 0.02, 0.02], { goo: 0 }, 5); b.sphere(0, -0.56, 0, 0.09, L.LAMP, c, { em, goo: 0 }, 10);
    for (let k = 0; k < 6; k++) { const a = (k / 6) * 6.283; b.tube([Math.cos(a) * 0.05, -0.44, Math.sin(a) * 0.05], [Math.cos(a) * 0.12, -0.58, Math.sin(a) * 0.12], 0.006, L.RUST, [0.5, 0.5, 0.5], { goo: 0, caps: false }, 4); }
    b.tube([0, -0.42, 0], [0, -0.47, 0], 0.06, L.RUST, [0.6, 0.6, 0.6], { goo: 0 }, 8);
  }
}
