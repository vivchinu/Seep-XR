import * as THREE from 'three';

// Every sound is synthesised at start-up. Nothing is downloaded, and nothing is licensed from anywhere.
const { sin, PI, random, exp, min, max, abs, floor, pow } = Math;
const TAU = PI * 2, SR = 32000;
const env = (t, a, d) => (t < a ? t / a : exp(-(t - a) / d));
const lp = () => { let y = 0; return (x, k) => (y += (x - y) * k); };
const bp = () => { let a = 0, b = 0; return (x, f, q) => { const w = 2 * sin((PI * min(f, SR * 0.2)) / SR); a += w * b; const h = x - a - q * b; b += w * h; return b; }; };
const nz = () => random() * 2 - 1;
const soft = (x) => Math.tanh(x);
const smooth = (seed) => (t) => { const i = floor(t), f = t - i, h = (n) => { const s = sin((n + seed) * 91.7) * 47453.5; return s - floor(s); }, u = f * f * (3 - 2 * f); return h(i) * (1 - u) + h(i + 1) * u; };

const BANK = {
  // [seconds, sample function factory, seamless loop?]
  drone: [8, () => { const l = lp(), m = smooth(3); return (t) => { const q = 0.6 + 0.4 * sin((TAU * t) / 8); return soft((sin(TAU * 41 * t) * 0.5 + sin(TAU * 43.5 * t) * 0.35 * q + sin(TAU * 61.75 * t) * 0.2 * (1 - q) + sin(TAU * 87.25 * t + 2 * sin((TAU * t) / 4)) * 0.12) + l(nz(), 0.012) * 3.2 * (0.5 + 0.5 * m(t))) * 0.6; }; }, 1],
  hum: [2, () => { const l = lp(); return (t) => (sin(TAU * 120 * t) * 0.25 + sin(TAU * 240 * t) * 0.18 + sin(TAU * 360 * t) * 0.1 + Math.sign(sin(TAU * 120 * t)) * 0.03 + l(nz(), 0.4) * 0.05) * 0.5; }, 1],
  goo: [4, () => { const a = bp(), b = bp(), m = smooth(9), n = smooth(21); return (t) => { const p = pow(m(t * 7), 3); return soft((a(nz(), 180 + 900 * n(t * 9), 0.25) * p * 1.8 + b(nz(), 90 + 60 * m(t * 3), 0.2) * 0.9) * 1.6); }; }, 1],
  breath: [4, () => { const a = bp(), b = lp(); return (t) => { const p = (t % 4) / 4, i = p < 0.4 ? sin((p / 0.4) * PI) : p > 0.48 ? sin(((p - 0.48) / 0.52) * PI) * 0.8 : 0; return a(nz(), p < 0.4 ? 900 : 480, 0.5) * i * 0.5 + b(nz(), 0.05) * i * (0.6 + 0.4 * sin(TAU * 31 * t)); }; }, 1],
  chase: [4, () => { const l = lp(), h = bp(); return (t) => { const b = (t * 5) % 1, k = floor(t * 5) % 10, kick = [1, 0, 1, 1, 0, 1, 0, 1, 1, 1][k]; const n = [0, 0, 1, 0, 0, 6, 5, 1, 0, 1][k]; const f = 55 * pow(2, n / 12); return soft(sin(TAU * (52 + 60 * exp(-b * 22)) * b * 0.2) * exp(-b * 7) * kick * 1.3 + l((((t * f) % 1) * 2 - 1) + (((t * f * 1.011) % 1) * 2 - 1), 0.09) * 0.55 + h(nz(), 5200, 0.6) * exp(-b * 26) * 0.35 + (sin(TAU * 622 * t + 5 * sin(TAU * 6 * t)) + sin(TAU * 659 * t + 4 * sin(TAU * 5 * t))) * 0.045) * 0.75; }; }, 1],
  alarm: [2.4, () => (t) => { const p = (t % 1.2) / 1.2, f = 420 + 260 * p; return soft((((t * f) % 1) * 2 - 1) * 0.6 + sin(TAU * f * 0.5 * t)) * (p < 0.86 ? 0.5 : 0); }, 1],
  musicbox: [9.6, () => { const N = [76, 79, 83, 82, 79, 76, 75, 78, 82, 81, 78, 75, 74, 77, 81, 80, 77, 74, 71, 74, 77, 76, 0, 0]; return (t) => { let s = 0; for (let k = 0; k < 4; k++) { const i = floor(t / 0.4) - k, n = N[((i % 24) + 24) % 24]; if (!n) continue; const q = t - floor(t / 0.4) * 0.4 + k * 0.4, f = 440 * pow(2, (n - 69 - 0.35 * sin(i * 1.7)) / 12) * (1 + 0.004 * sin(TAU * 5 * t)); s += (sin(TAU * f * q) + 0.4 * sin(TAU * f * 3.01 * q) * exp(-q * 9) + 0.2 * sin(TAU * f * 5.4 * q) * exp(-q * 18)) * exp(-q * 3.2); } return s * 0.28; }; }, 1],
  snore: [5, () => { const l = lp(), b = bp(); return (t) => { const p = (t % 5) / 5, i = p < 0.45 ? sin((p / 0.45) * PI) : p > 0.55 ? sin(((p - 0.55) / 0.45) * PI) * 0.6 : 0; const f = p < 0.45 ? 34 : 27; return soft((l((((t * f) % 1) * 2 - 1), 0.12) * 2 + b(nz(), 320, 0.4) * 0.7) * i); }; }, 1],
  drip: [0.5, () => (t) => sin(TAU * (900 + 1500 * exp(-t * 30)) * t) * env(t, 0.002, 0.05) * 0.5],
  step: [0.22, () => { const l = lp(); return (t) => l(nz(), 0.12) * env(t, 0.004, 0.035) * 2.2 + sin(TAU * 70 * t) * exp(-t * 40) * 0.5; }],
  stepHard: [0.22, () => { const l = lp(); return (t) => l(nz(), 0.35) * env(t, 0.001, 0.02) * 1.3 + sin(TAU * 95 * t) * exp(-t * 45) * 0.6; }],
  splash: [0.6, () => { const a = bp(), m = smooth(4); return (t) => a(nz(), 420 + 700 * m(t * 20), 0.35) * env(t, 0.03, 0.13) * 1.5; }],
  wetstep: [0.35, () => { const a = bp(); return (t) => soft(a(nz(), 260 + 900 * t * 3, 0.18) * env(t, 0.008, 0.06) * 3 + sin(TAU * 52 * t) * exp(-t * 26)); }],
  splat: [1, () => { const a = bp(), b = lp(), m = smooth(6); return (t) => soft((a(nz(), 200 + 900 * m(t * 14), 0.2) * env(t, 0.006, 0.16) * 2.6 + b(nz(), 0.04) * env(t, 0.004, 0.09) * 5)); }],
  rise: [2.2, () => { const a = bp(), m = smooth(8); return (t) => { const k = t / 2.2; return soft((a(nz(), 120 + 1300 * k * k * m(t * 16), 0.14) * 2 + sin(TAU * (34 + 30 * k) * t) * 0.6) * pow(k, 1.5) * (k > 0.96 ? (1 - k) * 25 : 1)); }; }],
  scream: [2.4, () => { const a = bp(), b = bp(), c = bp(), m = smooth(2), n = smooth(13); return (t) => { const f = 330 + 520 * min(1, t * 5) - 160 * t + 90 * m(t * 34), s = ((t * f) % 1) * 2 - 1, u = ((t * f * 1.38) % 1) * 2 - 1, r = s * 0.7 + u * 0.5 + nz() * (0.5 + 0.6 * n(t * 25)); return soft((a(r, 1050 + 500 * m(t * 6), 0.18) * 2 + b(r, 2700, 0.25) * 1.5 + c(r, 480, 0.2) + sin(TAU * 46 * t) * 0.9) * 1.7) * min(1, t * 120) * exp(-max(0, t - 0.9) * 2.4); }; }],
  sting: [2.6, () => { const a = bp(); return (t) => { let s = 0; for (const f of [233, 247, 261, 277, 523, 554, 1174, 1244]) s += sin(TAU * f * t * (1 + 0.004 * sin(TAU * 7 * t + f))) / 4; return soft(s * 1.3 + a(nz(), 3200, 0.3) * exp(-t * 5) + sin(TAU * 38 * t) * 1.2 * exp(-t * 2)) * env(t, 0.003, 0.7); }; }],
  whisper: [2.6, () => { const a = bp(), b = bp(), m = smooth(5), n = smooth(17), g = smooth(33); return (t) => { const s = pow(g(t * 6.5), 2.2); return (a(nz(), 600 + 900 * m(t * 7), 0.12) + b(nz(), 1900 + 1500 * n(t * 8), 0.14) * 0.8) * s * sin((t / 2.6) * PI) * 1.1; }; }],
  roar: [2.4, () => { const l = lp(), a = bp(), m = smooth(7); return (t) => { const f = 62 - 14 * t + 12 * m(t * 18); return soft((l((((t * f) % 1) * 2 - 1) + nz() * 0.7, 0.18) * 2.6 + a(nz(), 420 + 260 * m(t * 5), 0.2) * 1.4)) * env(t, 0.06, 0.95); }; }],
  honk: [0.9, () => { const l = lp(); return (t) => soft(l((((t * 196) % 1) * 2 - 1) + (((t * 207) % 1) * 2 - 1), 0.3) * 1.4) * env(t, 0.01, 0.3); }],
  chatter: [1.3, () => { const b = bp(), m = smooth(19); return (t) => soft(b(nz(), 2300 + 1500 * m(t * 9), 0.1) * (sin(TAU * 17 * t) > 0.2 ? 1 : 0) * 2.4 + (sin(TAU * (900 + 700 * m(t * 13)) * t) > 0 ? 0.14 : -0.14)) * env(t, 0.01, 0.6); }],
  glitch: [0.7, () => { let h = 0, k = 0; return (t) => { const i = floor(t * 70); if (i !== k) { k = i; h = random(); } return (h > 0.35 ? (((t * (80 + 3400 * h * h)) % 1) > 0.5 ? 1 : -1) * 0.4 + nz() * 0.4 * h : 0) * env(t, 0.001, 0.4); }; }],
  click: [0.08, () => (t) => (nz() * 0.6 + sin(TAU * 1500 * t)) * exp(-t * 130)],
  clunk: [0.4, () => { const l = lp(); return (t) => soft((l(nz(), 0.3) * 1.6 + sin(TAU * 118 * t) + sin(TAU * 311 * t) * 0.5) * env(t, 0.001, 0.05) * 1.6); }],
  creak: [0.7, () => { const a = bp(), m = smooth(23); return (t) => a((((t * (70 + 60 * m(t * 5))) % 1) < 0.08 ? 1 : 0) + nz() * 0.05, 760 + 420 * m(t * 3), 0.07) * sin((t / 0.7) * PI) * 1.9; }],
  spark: [0.5, () => { const m = smooth(11); return (t) => nz() * (m(t * 90) > 0.62 ? 1 : 0.05) * env(t, 0.001, 0.13); }],
  power: [2.2, () => (t) => { const k = min(1, t / 1.5); return soft(sin(TAU * 60 * k * t) * 0.9 + sin(TAU * 120 * k * t) * 0.5 + sin(TAU * 240 * k * t) * 0.2) * (t > 1.9 ? (2.2 - t) / 0.3 : min(1, t * 8)) * 0.8; }],
  core: [1.8, () => (t) => [523, 659, 784, 1046].reduce((s, f, i) => { const q = t - i * 0.09; return q > 0 ? s + (sin(TAU * f * q) + 0.3 * sin(TAU * f * 2.01 * q)) * exp(-q * 3.4) * 0.22 : s; }, 0)],
  gate: [3.6, () => { const l = lp(), m = smooth(29); return (t) => soft((l(nz(), 0.03) * 7 * (0.6 + 0.4 * m(t * 22)) + sin(TAU * 43 * t) * 0.6) * min(1, t * 4) * (t > 3 ? (3.6 - t) / 0.6 : 1)); }],
  ding: [1.6, () => (t) => (sin(TAU * 880 * t) + 0.5 * sin(TAU * 1760 * t) + 0.25 * sin(TAU * 2637 * t)) * exp(-t * 3) * 0.35],
  burst: [0.9, () => { const a = bp(); return (t) => soft(a(nz(), 3800 * exp(-t * 4) + 300, 0.3) * 1.6 + sin(TAU * (1400 * exp(-t * 9) + 60) * t) * 0.7) * env(t, 0.004, 0.22); }],
  tear: [0.9, () => { const a = bp(), b = lp(), m = smooth(37); return (t) => { const k = m(t * 60) > 0.52 ? 1 : 0.12; return soft((a(nz(), 1500 + 1700 * m(t * 11), 0.3) * k * 1.7 + b(nz(), 0.06) * 3.5 * m(t * 24)) * env(t, 0.05, 0.3)); }; }],
  snap: [0.5, () => { const a = bp(); return (t) => soft(a(nz(), 900 + 2600 * exp(-t * 60), 0.2) * env(t, 0.001, 0.035) * 3 + sin(TAU * (90 + 240 * exp(-t * 50)) * t) * exp(-t * 17) * 0.9); }],
  rewind: [1.7, () => { const a = bp(), m = smooth(41); return (t) => soft((a(nz(), 2600 + 1400 * m(t * 26), 0.12) * 1.4 + sin(TAU * (900 + 700 * t + 160 * m(t * 34)) * t) * 0.35 + (((t * (31 + 9 * t)) % 1) < 0.2 ? 0.35 : 0)) * min(1, t * 12) * min(1, (1.7 - t) * 9)) * 0.7; }],
  shake: [0.13, () => { const a = bp(); return (t) => a(nz(), 3000, 0.2) * env(t, 0.004, 0.02) * 1.1 + sin(TAU * 420 * t) * exp(-t * 60) * 0.3; }],
  heart: [0.5, () => (t) => (sin(TAU * 52 * t) * env(t, 0.008, 0.055) + (t > 0.17 ? sin(TAU * 46 * (t - 0.17)) * env(t - 0.17, 0.008, 0.06) * 0.8 : 0)) * 1.2],
  buzz: [0.6, () => (t) => soft((((t * 98) % 1) > 0.5 ? 1 : -1) * 0.7 + (((t * 104) % 1) > 0.5 ? 1 : -1) * 0.5) * env(t, 0.004, 0.25) * 0.6],
  hiss: [2, () => { const a = bp(), l = lp(); return (t) => soft(a(nz(), 5200, 0.7) * 0.9 + (nz() - l(nz(), 0.5)) * 0.35 + l(nz(), 0.03) * 1.5) * 0.7; }, 1],
  sizzle: [1.6, () => { const a = bp(), m = smooth(51); return (t) => soft(a(nz(), 3300 + 2600 * m(t * 40), 0.4) * (0.5 + (m(t * 110) > 0.7 ? 1.3 : 0)) + sin(TAU * 58 * t) * 0.25); }, 1],
  freeze: [1.5, () => { const a = bp(), m = smooth(43); return (t) => { const c = m(t * (140 - 60 * t)) > 0.74 ? 1 : 0.06; return soft((a(nz(), 2400 + 3600 * min(1, t * 1.4), 0.12) * c * 2.4 + sin(TAU * (1900 + 700 * t) * t) * 0.12 * c + sin(TAU * 70 * t) * exp(-t * 5) * 0.8) * env(t, 0.02, 0.55)); }; }],
  shatter: [1.7, () => { const a = bp(), b = bp(), l = lp(), m = smooth(47); return (t) => soft(a(nz(), 4200, 0.25) * env(t, 0.001, 0.09) * 3 + b(nz(), 2900 + 2600 * m(t * 50), 0.08) * (m(t * 70) > 0.66 ? 1.5 : 0) * env(t, 0.04, 0.42) * 1.6 + l(nz(), 0.06) * env(t, 0.001, 0.12) * 5); }],
  smash: [0.9, () => { const a = bp(), m = smooth(53); return (t) => { let s = a(nz(), 5200, 0.35) * env(t, 0.001, 0.05) * 3; for (const [f, d] of [[3120, 0], [4410, 0.03], [2650, 0.07], [5230, 0.12]]) if (t > d) s += sin(TAU * f * (t - d)) * exp(-(t - d) * 24) * 0.45; return soft(s + a(nz(), 6100, 0.2) * (m(t * 60) > 0.75 ? 0.7 : 0) * exp(-t * 6)); }; }],
  clink: [0.4, () => (t) => (sin(TAU * 2480 * t) + 0.7 * sin(TAU * 3910 * t) + 0.4 * sin(TAU * 6120 * t)) * exp(-t * 26) * 0.5 + nz() * exp(-t * 180) * 0.4],
  clank: [0.6, () => (t) => soft((sin(TAU * 612 * t) + 0.8 * sin(TAU * 1377 * t) + 0.6 * sin(TAU * 2213 * t) + 0.3 * sin(TAU * 3480 * t)) * exp(-t * 13) * 0.6 + nz() * exp(-t * 120))],
  ring: [1.5, () => (t) => { const a = t < 0.95 ? 0.5 + 0.5 * Math.sign(sin(TAU * 23 * t)) : 0, d = t < 0.95 ? 1 : exp(-(t - 0.95) * 9); return soft((sin(TAU * 1318 * t) + 0.8 * sin(TAU * 1661 * t) + 0.3 * sin(TAU * 3960 * t)) * (0.35 + 0.65 * a) * d * min(1, t * 90) * 0.6); }],
  // an old record on a small speaker, and a voice with its mouth closed
  waltz: [7.2, () => { const R = [45, 50, 40, 45, 53, 40], C = [[57, 60, 64], [57, 62, 65], [56, 59, 64], [57, 60, 64], [57, 60, 65], [56, 59, 62]], M = [76, 0, 72, 77, 0, 74, 76, 74, 71, 72, 0, 69, 77, 76, 72, 71, 0, 68], a = bp(), l = lp(), m = smooth(61), hz = (n) => 440 * pow(2, (n - 69) / 12); return (t) => { const b = floor(t / 0.4) % 18, bar = floor(b / 3), q = t % 0.4, wow = 1 + 0.003 * sin(TAU * 0.55 * t); let s = 0; if (b % 3 === 0) s += sin(TAU * hz(R[bar]) * wow * q) * exp(-q * 5) * 0.9; else for (const n of C[bar]) s += (((q * hz(n) * wow) % 1) - 0.5) * exp(-q * 11) * 0.4; if (M[b]) s += (sin(TAU * hz(M[b]) * wow * q + 1.5 * sin(TAU * 5.5 * t)) + 0.4 * sin(TAU * 2 * hz(M[b]) * wow * q)) * min(1, q * 30) * exp(-q * 2.5) * 0.5; return soft(a(soft(s * 1.6), 1250, 0.7) * 1.5 + (m(t * 160) > 0.93 ? nz() * 0.35 : 0) + l(nz(), 0.6) * 0.05); }; }, 1],
  lull: [9.6, () => { const N = [69, 72, 71, 69, 64, 64, 65, 68, 69, 71, 72, 68, 69, 69, 0, 0], l = lp(); let f = 440, ph = 0, g = 0; return (t) => { const i = floor(t / 0.6) % 16, n = N[i], q = (t % 0.6) / 0.6; f += ((n ? 440 * pow(2, (n - 69) / 12) : f) - f) * 0.0009; g += ((n ? 0.75 + 0.25 * sin(q * PI) : 0) - g) * 0.0006; ph += (f * (1 + 0.011 * sin(TAU * 5.1 * t) * min(1, q * 2))) / SR; const p = TAU * ph; return (sin(p) + 0.32 * sin(2 * p) + 0.13 * sin(3 * p) + 0.05 * sin(4 * p) + l(nz(), 0.2) * 0.16) * g * 0.5; }; }, 1],
};

export class Audio {
  constructor() { this.ctx = null; this.buf = {}; this.loops = []; this.volume = 1; }
  async start() {
    if (this.ctx) return this.ctx.resume();
    const c = (this.ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' }));
    this.master = c.createDynamicsCompressor(); this.master.threshold.value = -14; this.master.ratio.value = 8; this.master.connect(c.destination); this.ear = c.createAnalyser(); this.ear.fftSize = 512; this.earBuf = new Float32Array(512); this.master.connect(this.ear);
    this.out = c.createGain(); this.out.gain.value = this.volume; this.out.connect(this.master);
    // long concrete tail
    const n = (c.sampleRate * 2.4) | 0, ir = c.createBuffer(2, n, c.sampleRate); // a convolver only accepts the context's own rate
    for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch), l = lp(); for (let i = 0; i < n; i++) d[i] = l(nz(), 0.35) * pow(1 - i / n, 3.2); }
    this.verb = c.createConvolver(); this.verb.buffer = ir; const vg = c.createGain(); vg.gain.value = 0.55; this.verb.connect(vg).connect(this.out);
    for (const [name, [dur, make, loop]] of Object.entries(BANK)) {
      const len = (dur * SR) | 0, f = make(), fade = loop ? (0.05 * SR) | 0 : 0, raw = new Float32Array(len + fade);
      for (let i = 0; i < len + fade; i++) raw[i] = f(i / SR);
      for (let i = 0; i < fade; i++) { const k = i / fade; raw[i] = raw[i] * k + raw[len + i] * (1 - k); } // hide the seam
      let pk = 1; for (let i = 0; i < len; i++) pk = max(pk, abs(raw[i])); if (pk > 1) for (let i = 0; i < len; i++) raw[i] /= pk;
      const b = c.createBuffer(1, len, SR); b.copyToChannel(raw.subarray(0, len), 0); this.buf[name] = b;
      await new Promise((r) => setTimeout(r)); // keep the page responsive
    }
    this.ready = true; return c.resume();
  }
  node(name, o) {
    const c = this.ctx, s = c.createBufferSource(), g = c.createGain(); s.buffer = this.buf[name]; s.playbackRate.value = o.rate ?? 1; g.gain.value = o.vol ?? 1; let end = s.connect(g), pan = null;
    if (o.pos) { pan = c.createPanner(); pan.panningModel = 'HRTF'; pan.distanceModel = 'inverse'; pan.refDistance = o.ref ?? 1.4; pan.rolloffFactor = o.roll ?? 1.3; pan.maxDistance = 60; pan.positionX.value = o.pos.x; pan.positionY.value = o.pos.y ?? 1; pan.positionZ.value = o.pos.z; end = end.connect(pan); }
    end.connect(this.out); if ((o.wet ?? 0.5) > 0) { const w = c.createGain(); w.gain.value = o.wet ?? 0.5; end.connect(w).connect(this.verb); }
    return { s, g, pan };
  }
  play(name, o = {}) {
    if (!this.ready) return; const n = this.node(name, { ...o, rate: (o.rate ?? 1) * (1 + (random() - 0.5) * (o.vary ?? 0.08)) }); n.s.start(this.ctx.currentTime + (o.delay ?? 0)); n.s.onended = () => { n.s.disconnect(); n.g.disconnect(); n.pan?.disconnect(); };
  }
  loop(name, o = {}) {
    if (!this.ready) return NULL_LOOP; const n = this.node(name, { ...o, vol: 0 }); n.s.loop = true; n.s.start(0, random() * n.s.buffer.duration); const c = this.ctx;
    const h = { vol: (v, k = 0.12) => n.g.gain.setTargetAtTime(v, c.currentTime, k), rate: (v) => n.s.playbackRate.setTargetAtTime(v, c.currentTime, 0.1), move: (x, y, z) => { if (n.pan) { n.pan.positionX.value = x; n.pan.positionY.value = y; n.pan.positionZ.value = z; } }, stop: () => { try { n.s.stop(c.currentTime + 0.4); } catch {} n.g.gain.setTargetAtTime(0, c.currentTime, 0.1); this.loops = this.loops.filter((q) => q !== h); } };
    h.vol(o.vol ?? 1); this.loops.push(h); return h;
  }
  /** How loud the game is right now, 0..1: what the camcorder's microphone meter shows. */
  level() { if (!this.ready) return 0; this.ear.getFloatTimeDomainData(this.earBuf); let s = 0; for (const x of this.earBuf) s += x * x; return Math.min(1, Math.sqrt(s / 512) * 4.2); }
  // chip sounds for the cabinets
  beep(f, dur = 0.08, o = {}) {
    if (!this.ready) return; const c = this.ctx, t = c.currentTime + (o.delay ?? 0), w = c.createOscillator(), g = c.createGain(); w.type = o.type || 'square'; w.frequency.setValueAtTime(f, t); if (o.to) w.frequency.exponentialRampToValueAtTime(o.to, t + dur);
    g.gain.setValueAtTime((o.vol ?? 0.12), t); g.gain.exponentialRampToValueAtTime(0.0006, t + dur); let e = w.connect(g); if (o.pos) { const p = c.createPanner(); p.panningModel = 'HRTF'; p.refDistance = 1.2; p.positionX.value = o.pos.x; p.positionY.value = o.pos.y; p.positionZ.value = o.pos.z; e = e.connect(p); } e.connect(this.out); w.start(t); w.stop(t + dur + 0.02);
  }
  listen(cam) {
    if (!this.ready) return; const l = this.ctx.listener, p = (this._p ||= new THREE.Vector3()), f = (this._f ||= new THREE.Vector3()), u = (this._u ||= new THREE.Vector3()), e = cam.matrixWorld.elements; p.setFromMatrixPosition(cam.matrixWorld); f.set(-e[8], -e[9], -e[10]); u.set(e[4], e[5], e[6]);
    if (l.positionX) { l.positionX.value = p.x; l.positionY.value = p.y; l.positionZ.value = p.z; l.forwardX.value = f.x; l.forwardY.value = f.y; l.forwardZ.value = f.z; l.upX.value = u.x; l.upY.value = u.y; l.upZ.value = u.z; } else { l.setPosition(p.x, p.y, p.z); l.setOrientation(f.x, f.y, f.z, u.x, u.y, u.z); }
  }
  pause(on) { if (this.ctx) on ? this.ctx.suspend() : this.ctx.resume(); }
}
const NULL_LOOP = { vol() {}, rate() {}, move() {}, stop() {} };
export { abs };
