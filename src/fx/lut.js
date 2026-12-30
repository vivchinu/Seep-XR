// Film looks. A look is a function from one screen colour to another; it is baked into a 32 x 32 x 32 lookup table (a LUT)
// that every material reads last, so the grade is the same on a monitor and in a headset. .cube files work too.
export const N = 32;

const { min, max, pow, exp } = Math;
const clamp = (x) => min(1, max(0, x)), mix = (a, b, t) => a + (b - a) * t, step = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const luma = ([r, g, b]) => 0.299 * r + 0.587 * g + 0.114 * b;
const sat = (c, k, l = luma(c)) => c.map((v) => l + (v - l) * k);
const curve = (x, k, p = 0.4) => { const s = x < p ? p * pow(x / p, k) : 1 - (1 - p) * pow((1 - x) / (1 - p), k); return s; }; // an S through black, the pivot and white
const split = (c, lo, hi) => { const l = luma(c), s = (1 - l) ** 2 * step(0, 0.12, l), h = l * l; return c.map((v, i) => v + lo[i] * s + hi[i] * h); };
const redness = ([r, g, b]) => step(0.12, 0.5, r - max(g, b) - 0.35 * max(0, g - b)); // how much this is a red, not a yellow or a skin tone

export const LOOKS = {
  // the house grade: old fluorescent sickness in everything except red, which stays alive
  sick: { name: 'Level -13', f: (c) => { const k = redness(c); let q = sat(c, mix(0.76, 0.98, k)); q = q.map((v) => curve(clamp(v), 1.2, 0.36)); q = split(q, [-0.012, 0.014, 0.010], [0.004, 0.0, -0.06]); return [q[0] * mix(0.965, 1.03, k), q[1] * mix(1.015, 0.9, k), q[2] * mix(0.93, 0.95, k)]; } },
  // a cassette that has been recorded over too often: milky blacks, dull whites, green middle, magenta shadows
  tape: { name: 'Worn tape', f: (c) => { let q = sat(c, 0.66).map((v) => 0.055 + 0.86 * pow(clamp(v), 0.92)); q = split(q, [0.022, -0.006, 0.026], [-0.01, 0.018, -0.045]); return q; } },
  // silver left in the film: hard, cold and nearly grey
  bleach: { name: 'Bleach bypass', f: (c) => { const l = luma(c), o = c.map((v) => (l < 0.5 ? 2 * l * v : 1 - 2 * (1 - l) * (1 - v))); let q = c.map((v, i) => mix(v, o[i], 0.6)); q = sat(q, mix(0.36, 0.95, redness(c))); return split(q, [-0.006, 0.002, 0.016], [0.0, 0.006, 0.012]); } },
  // the camcorder's infrared mode
  night: { name: 'Night shot', f: (c) => { const l = clamp(1.12 * pow(clamp(0.46 * c[0] + 0.42 * c[1] + 0.3 * c[2]), 1.04)), h = step(0.72, 1, l); return [0.02 + l * 0.22 + 0.55 * h, 0.045 + 0.93 * l, 0.03 + l * 0.3 + 0.5 * h]; } },
  off: { name: 'Off', f: (c) => c },
};
// what the picture bleeds into while you are being hunted: colour leaves everything that is not red, and the dark closes in
export const HUNTED = (c) => { const k = redness(c), l = luma(c); let q = sat(c, mix(0.3, 1.2, k)); q = q.map((v) => curve(clamp(v), 1.45, 0.42)); return [q[0] * 1.04 + 0.05 * l * (1 - l), q[1] * mix(0.9, 0.75, k), q[2] * mix(0.88, 0.8, k)]; };

/** Bakes a look into RGBA bytes, red running fastest. */
export function bakeLut(f, n = N) {
  const d = new Uint8Array(n ** 3 * 4); let o = 0;
  for (let b = 0; b < n; b++) for (let g = 0; g < n; g++) for (let r = 0; r < n; r++, o += 4) { const c = f([r / (n - 1), g / (n - 1), b / (n - 1)]); for (let k = 0; k < 3; k++) d[o + k] = Math.round(clamp(c[k]) * 255); d[o + 3] = 255; }
  return d;
}

/** Reads an Adobe / DaVinci Resolve .cube file (1D or 3D) and returns it as a look. Throws with a readable reason if it is not one. */
export function parseCube(text) {
  let size = 0, one = 0, title = '', lo = [0, 0, 0], hi = [1, 1, 1]; const v = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim(); if (!line || line[0] === '#') continue; const p = line.split(/\s+/), nums = () => p.slice(1, 4).map(Number);
    if (p[0] === 'TITLE') title = line.slice(5).trim().replace(/^"|"$/g, ''); else if (p[0] === 'LUT_3D_SIZE') size = +p[1]; else if (p[0] === 'LUT_1D_SIZE') one = +p[1]; else if (p[0] === 'DOMAIN_MIN') lo = nums(); else if (p[0] === 'DOMAIN_MAX') hi = nums(); else if (/^LUT_[13]D_INPUT_RANGE$/.test(p[0])) { lo = [+p[1], +p[1], +p[1]]; hi = [+p[2], +p[2], +p[2]]; }
    else if (/^[-+.\d]/.test(p[0])) { const c = p.map(Number); if (c.length < 3 || !c.slice(0, 3).every(Number.isFinite)) throw new Error('This .cube file has a damaged row.'); v.push(c[0], c[1], c[2]); }
  }
  const n = size || one; if (!Number.isInteger(n) || n < 2 || n > (size ? 129 : 65536)) throw new Error('This is not a .cube file.'); if (v.length !== (size ? n ** 3 : n) * 3) throw new Error('This .cube file is incomplete.');
  const pos = (x, k) => clamp((x - lo[k]) / (hi[k] - lo[k] || 1)) * (n - 1);
  const f = size
    ? (c) => { const p = c.map(pos), i = p.map((x) => min(n - 2, x | 0)), t = p.map((x, k) => x - i[k]), o = [0, 0, 0]; for (let q = 0; q < 8; q++) { const a = q & 1, b = (q >> 1) & 1, e = q >> 2, w = (a ? t[0] : 1 - t[0]) * (b ? t[1] : 1 - t[1]) * (e ? t[2] : 1 - t[2]), j = (((i[2] + e) * n + i[1] + b) * n + i[0] + a) * 3; for (let k = 0; k < 3; k++) o[k] += w * v[j + k]; } return o; }
    : (c) => c.map((x, k) => { const p = pos(x, k), i = min(n - 2, p | 0); return mix(v[i * 3 + k], v[(i + 1) * 3 + k], p - i); });
  return { name: title, size: n, f };
}

/** Owns the two tables on the graphics card and eases between "exploring" and "hunted". */
export class Grade {
  constructor(THREE, U) {
    this.U = U; const table = (f) => { const t = new THREE.Data3DTexture(bakeLut(f), N, N, N); t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = t.wrapR = THREE.ClampToEdgeWrapping; t.unpackAlignment = 1; t.needsUpdate = true; return t; };
    U.uLut.value = table(LOOKS.sick.f); U.uLutB.value = table(HUNTED); this.custom = null; this.id = ''; this.k = 0; this.set('sick');
  }
  set(id) {
    const look = id === 'file' ? this.custom : LOOKS[id]; if (!look || (id === this.id && id !== 'file')) return; this.id = id; const t = this.U.uLut.value; t.image.data.set(bakeLut(look.f)); t.needsUpdate = true;
    this.U.uGrade.value.x = id === 'off' ? 0 : 1; this.bleed = id === 'night' || id === 'off' ? 0 : id === 'file' ? 0.45 : 0.8; // infrared has no red to bleed into, and your own grade is mostly left alone
  }
  load(text) { this.custom = parseCube(text); this.set('file'); return this.custom; }
  update(dt, threat) { this.k += (threat - this.k) * (1 - exp(-dt * (threat > this.k ? 1.6 : 0.5))); this.U.uGrade.value.y = this.k * (this.bleed || 0); }
}
