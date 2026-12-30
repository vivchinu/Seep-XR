// Three short arcade games. No DOM or three.js in the logic, so bots can play them in tests.
export const W = 256, H = 216;
const BONE = '#ffd9b8', RED = '#ff2a14', DK = '#3a0805', YEL = '#ffc21a';
const text = (g, s, x, y, c = BONE, f = 12, al = 'center') => { g.font = `bold ${f}px "Courier New", monospace`; g.textAlign = al; g.textBaseline = 'middle'; g.fillStyle = c; g.fillText(s, x, y); };

class Base {
  constructor(o = {}) { this.beep = o.beep || (() => {}); this.R = o.rng || Math.random; this.state = 'play'; this.t = 0; this.shake = 0; }
  win() { this.state = 'win'; [523, 659, 784, 1046, 1318].forEach((f, i) => this.beep(f, 0.14, { delay: i * 0.09 })); }
  lose() { this.state = 'lose'; this.shake = 1; this.beep(320, 0.7, { to: 40, type: 'sawtooth', vol: 0.2 }); }
}

/** Light every candle in the maze while it seeps after you. Each candle makes it recoil. */
export class SeepMan extends Base {
  constructor(o) {
    super(o); this.cw = 15; this.ch = 11; const { cw, ch } = this; this.wall = new Uint8Array(cw * ch).fill(1);
    const st = [[1, 1]]; this.wall[cw + 1] = 0; // carve, then braid so there are always loops to run around
    while (st.length) { const [x, y] = st[st.length - 1], n = [[2, 0], [-2, 0], [0, 2], [0, -2]].filter(([a, b]) => x + a > 0 && y + b > 0 && x + a < cw && y + b < ch && this.wall[(y + b) * cw + x + a]); if (!n.length) { st.pop(); continue; } const [a, b] = n[(this.R() * n.length) | 0]; this.wall[(y + b / 2) * cw + x + a / 2] = 0; this.wall[(y + b) * cw + x + a] = 0; st.push([x + a, y + b]); }
    for (let y = 1; y < ch - 1; y++) for (let x = 1; x < cw - 1; x++) if (this.wall[y * cw + x] && (x + y) % 2 && this.R() < 0.42) this.wall[y * cw + x] = 0;
    const free = []; for (let y = 1; y < ch; y += 2) for (let x = 1; x < cw; x += 2) if (x + y > 4) free.push([x, y]); this.dots = []; while (this.dots.length < 9) this.dots.push(free.splice((this.R() * free.length) | 0, 1)[0]);
    this.need = 9; this.p = { x: 1, y: 1, dx: 0, dy: 0, fx: 1, fy: 0 }; this.goo = [{ x: cw - 2, y: ch - 2 }, { x: cw - 2, y: 1 }].map((g) => ({ ...g, tx: g.x, ty: g.y })); this.stun = 1.5; this.trail = [];
  }
  get progress() { return 1 - this.dots.length / this.need; }
  open(x, y) { return !this.wall[y * this.cw + x]; }
  flow() { const { cw, ch } = this, d = new Int16Array(cw * ch).fill(999), q = [Math.round(this.p.y) * cw + Math.round(this.p.x)]; d[q[0]] = 0; for (let k = 0; k < q.length; k++) for (const n of [q[k] + 1, q[k] - 1, q[k] + cw, q[k] - cw]) if (!this.wall[n] && d[n] === 999) { d[n] = d[q[k]] + 1; q.push(n); } return d; }
  update(dt, i) {
    this.t += dt; this.shake = Math.max(0, this.shake - dt * 2); if (this.state !== 'play') return; const p = this.p; let wx = 0, wy = 0; if (Math.abs(i.x) > Math.abs(i.y)) wx = Math.abs(i.x) > 0.35 ? Math.sign(i.x) : 0; else wy = Math.abs(i.y) > 0.35 ? Math.sign(i.y) : 0;
    let mv = 4.7 * dt; // tile-to-tile movement that remembers the turn you asked for
    if (wx || wy) { p.wx = wx; p.wy = wy; } const cx = Math.round(p.x), cy = Math.round(p.y); if (p.wx === -p.dx && p.wy === -p.dy && (p.wx || p.wy)) { p.dx = p.wx; p.dy = p.wy; }
    const off = (cx - p.x) * p.dx + (cy - p.y) * p.dy; const stopped = !p.dx && !p.dy;
    if (stopped || (off >= 0 && off <= mv)) { p.x = stopped ? p.x : cx; p.y = stopped ? p.y : cy; mv -= Math.max(0, off); if ((p.wx || p.wy) && this.open(cx + (p.wx || 0), cy + (p.wy || 0))) { p.dx = p.wx; p.dy = p.wy; } else if (!this.open(cx + p.dx, cy + p.dy)) p.dx = p.dy = 0; } p.x += p.dx * mv; p.y += p.dy * mv; if (p.dx || p.dy) { p.fx = p.dx; p.fy = p.dy; }
    this.dots = this.dots.filter(([x, y]) => { if (Math.hypot(x - p.x, y - p.y) > 0.55) return true; this.stun = 1.15; this.beep(700 + 60 * (this.need - this.dots.length), 0.09); return false; }); if (!this.dots.length) return this.win();
    this.stun -= dt; const d = this.flow(), sp = this.stun > 0 ? 0.7 : 2.75 + this.progress * 0.85;
    for (const g of this.goo) { let m = sp * dt; const dx = g.tx - g.x, dy = g.ty - g.y, l = Math.hypot(dx, dy); if (l <= m) { g.x = g.tx; g.y = g.ty; const opts = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([a, b]) => this.open(g.x + a, g.y + b)); opts.sort((a, b) => d[(g.y + a[1]) * this.cw + g.x + a[0]] - d[(g.y + b[1]) * this.cw + g.x + b[0]]); const o = this.R() < 0.2 ? opts[(this.R() * opts.length) | 0] : opts[0]; if (o) { g.tx = g.x + o[0]; g.ty = g.y + o[1]; } } else { g.x += (dx / l) * m; g.y += (dy / l) * m; } if (this.stun <= 0 && Math.hypot(g.x - p.x, g.y - p.y) < 0.6) return this.lose(); }
    if (((this.t * 4) | 0) !== this.lt) { this.lt = (this.t * 4) | 0; for (const g of this.goo) this.trail.push([g.x, g.y, 1]); this.beep(this.lt % 2 ? 70 : 62, 0.05, { vol: 0.07 }); } for (const q of this.trail) q[2] -= dt * 0.35; this.trail = this.trail.filter((q) => q[2] > 0);
  }
  draw(g) {
    const S = 16, ox = 8, oy = 32; g.fillStyle = '#050102'; g.fillRect(0, 0, W, H); text(g, 'LIGHT THE CANDLES', 8, 13, RED, 13, 'left'); text(g, `${this.need - this.dots.length}/${this.need}`, W - 8, 13, BONE, 14, 'right'); g.save(); g.translate(ox, oy);
    for (let y = 0; y < this.ch; y++) for (let x = 0; x < this.cw; x++) if (this.wall[y * this.cw + x]) { g.fillStyle = '#4a0a08'; g.fillRect(x * S, y * S, S, S); g.fillStyle = '#7e130d'; g.fillRect(x * S + 1, y * S + 1, S - 2, 5); }
    for (const [x, y, a] of this.trail) { g.fillStyle = `rgba(110,4,8,${a * 0.6})`; g.beginPath(); g.arc(x * S + 8, y * S + 9, 5, 0, 7); g.fill(); }
    for (const [x, y] of this.dots) { g.fillStyle = BONE; g.fillRect(x * S + 6, y * S + 6, 4, 8); g.fillStyle = (this.t * 9 + x) % 2 < 1 ? YEL : '#ff7a1a'; g.fillRect(x * S + 6, y * S + 1, 4, 5); }
    const p = this.p; g.fillStyle = YEL; g.fillRect(p.x * S + 3, p.y * S + 2, 10, 12); g.fillStyle = '#111'; g.fillRect(p.x * S + 5 + p.fx * 2, p.y * S + 4 + p.fy, 6, 4);
    for (const q of this.goo) { const w = Math.sin(this.t * 11 + q.x) * 1.5; g.fillStyle = this.stun > 0 ? '#6b2a55' : '#c00a12'; g.beginPath(); g.arc(q.x * S + 8, q.y * S + 7, 7 + w * 0.4, Math.PI, 0); g.lineTo(q.x * S + 15, q.y * S + 15 + w); g.lineTo(q.x * S + 11, q.y * S + 11); g.lineTo(q.x * S + 8, q.y * S + 16 - w); g.lineTo(q.x * S + 5, q.y * S + 11); g.lineTo(q.x * S + 1, q.y * S + 15); g.fill(); g.fillStyle = '#fff'; g.fillRect(q.x * S + 4, q.y * S + 5, 3, 3); g.fillRect(q.x * S + 9, q.y * S + 5, 3, 3); } g.restore();
  }
}

/** A light-gun gallery. Shoot the things wearing clown faces. Do not shoot the people. */
export class Headliners extends Base {
  constructor(o) { super(o); this.need = 14; this.score = 0; this.bad = 0; this.time = 42; this.T = []; this.next = 0.8; this.aim = { x: W / 2, y: H / 2 }; this.fx = []; }
  get progress() { return this.score / this.need; }
  update(dt, i) {
    this.t += dt; this.shake = Math.max(0, this.shake - dt * 2); if (i.aim) this.aim = i.aim; for (const f of this.fx) f.a -= dt * 2.5; this.fx = this.fx.filter((f) => f.a > 0); if (this.state !== 'play') return; this.time -= dt; this.next -= dt;
    if (this.next <= 0) { const k = this.progress; this.next = 0.62 - k * 0.2; const slot = (this.R() * 10) | 0; if (!this.T.some((q) => q.slot === slot)) this.T.push({ slot, x: 30 + (slot % 5) * 49, y: slot < 5 ? 82 : 150, person: this.R() < 0.27, a: 0, life: 1.75 - k * 0.55 }); }
    for (const q of this.T) q.a += dt; this.T = this.T.filter((q) => q.a < q.life);
    if (i.btnDown) { this.beep(1400, 0.09, { to: 120, vol: 0.16 }); this.fx.push({ x: this.aim.x, y: this.aim.y, a: 1, c: BONE }); const q = this.T.find((e) => Math.abs(e.x - this.aim.x) < 19 && Math.abs(e.y - 8 - this.aim.y) < 25);
      if (q) { this.T = this.T.filter((e) => e !== q); if (q.person) { this.bad++; this.shake = 0.6; this.beep(150, 0.4, { type: 'sawtooth', to: 60, vol: 0.2 }); if (this.bad >= 3) return this.lose(); } else { this.score++; this.fx.push({ x: q.x, y: q.y - 8, a: 1.4, c: RED, big: 1 }); this.beep(300 + this.score * 45, 0.12); if (this.score >= this.need) return this.win(); } } }
    if (this.time <= 0) this.lose();
  }
  draw(g) {
    g.fillStyle = '#0a0203'; g.fillRect(0, 0, W, H); for (let k = 0; k < 16; k++) { g.fillStyle = k % 2 ? '#2a0606' : '#3b0a08'; g.fillRect(k * 16, 24, 16, H); } text(g, `${this.score}/${this.need}`, 8, 13, BONE, 14, 'left'); text(g, 'SPARE THE PEOPLE', W / 2, 13, RED, 11); text(g, Math.ceil(this.time) + '', W - 8, 13, this.time < 10 ? RED : BONE, 14, 'right'); for (let k = 0; k < 3; k++) { g.fillStyle = k < this.bad ? RED : '#1a0403'; g.fillRect(100 + k * 20, H - 14, 14, 8); }
    for (const row of [106, 174]) { for (const q of this.T) if ((q.y < 100) === (row < 120)) { const up = Math.min(1, q.a * 7, (q.life - q.a) * 7), y = q.y + (1 - up) * 46; if (q.person) { g.fillStyle = YEL; g.fillRect(q.x - 13, y + 2, 26, 30); g.fillRect(q.x - 11, y - 26, 22, 26); g.fillStyle = '#d9a07a'; g.fillRect(q.x - 7, y - 20, 14, 16); g.fillStyle = '#221'; g.fillRect(q.x - 4, y - 14, 3, 3); g.fillRect(q.x + 2, y - 14, 3, 3); g.fillRect(q.x - 2, y - 8, 5, 2); } else { g.fillStyle = '#7a0a0a'; g.fillRect(q.x - 13, y + 2, 26, 30); g.fillStyle = '#efe3d0'; g.beginPath(); g.arc(q.x, y - 12, 15, 0, 7); g.fill(); g.fillStyle = RED; g.beginPath(); g.arc(q.x, y - 9, 4, 0, 7); g.fill(); g.fillRect(q.x - 21, y - 22, 8, 12); g.fillRect(q.x + 13, y - 22, 8, 12); g.fillStyle = '#000'; g.fillRect(q.x - 9, y - 19, 6, 7); g.fillRect(q.x + 3, y - 19, 6, 7); g.fillRect(q.x - 9, y - 4, 18, 5 + Math.sin(this.t * 20) * 2); } } g.fillStyle = '#5a2412'; g.fillRect(0, row, W, 14); g.fillStyle = '#7d3a1c'; g.fillRect(0, row, W, 3); }
    for (const f of this.fx) { g.strokeStyle = f.c; g.globalAlpha = Math.min(1, f.a); g.lineWidth = 2; g.beginPath(); g.arc(f.x, f.y, (f.big ? 26 : 10) * (1.5 - f.a), 0, 7); g.stroke(); g.globalAlpha = 1; } const a = this.aim; g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.arc(a.x, a.y, 9, 0, 7); g.moveTo(a.x - 14, a.y); g.lineTo(a.x - 5, a.y); g.moveTo(a.x + 5, a.y); g.lineTo(a.x + 14, a.y); g.moveTo(a.x, a.y - 14); g.lineTo(a.x, a.y - 5); g.moveTo(a.x, a.y + 5); g.lineTo(a.x, a.y + 14); g.stroke();
  }
}

/** Hold to swim, release to sink. Reach the surface before your air runs out. */
export class LastBreath extends Base {
  constructor(o) { super(o); this.y = 100; this.v = 0; this.len = 27; this.pipes = []; this.next = 1.6; this.bub = []; this.lg = 104; }
  get progress() { return Math.min(1, this.t / this.len); }
  update(dt, i) {
    this.shake = Math.max(0, this.shake - dt * 2); if (this.state !== 'play') { this.t += dt; return; } this.t += dt; this.v += (i.btn ? -300 : 235) * dt; this.v = Math.max(-118, Math.min(125, this.v)); this.y += this.v * dt; const sp = 66 + this.progress * 26; this.next -= dt;
    if (i.btnDown) this.beep(180, 0.07, { type: 'sine', to: 320, vol: 0.2 });
    if (this.next <= 0 && this.t < this.len - 2) { this.next = 1.75 - this.progress * 0.35; const gap = 88 - this.progress * 16; this.lg = Math.max(34 + gap / 2, Math.min(H - 16 - gap / 2, this.lg + (this.R() - 0.5) * 118)); this.pipes.push({ x: W + 20, c: this.lg, gap, hand: this.R() < 0.6 }); }
    for (const p of this.pipes) { p.x -= sp * dt; if (p.x < 72 && p.x > 32 && Math.abs(this.y - p.c) > p.gap / 2 - 6) return this.lose(); } this.pipes = this.pipes.filter((p) => p.x > -30); if (this.y < 30 || this.y > H - 8) return this.lose(); if (this.t >= this.len) this.win();
    if (this.R() < dt * 7) this.bub.push([54, this.y - 5, 1 + this.R() * 2]); for (const b of this.bub) { b[0] -= sp * dt * 0.6; b[1] -= 26 * dt; } this.bub = this.bub.filter((b) => b[0] > 0 && b[1] > 24);
  }
  draw(g) {
    const k = this.progress; g.fillStyle = `rgb(${8 + k * 60},${10 + k * 14},${14 + k * 8})`; g.fillRect(0, 0, W, H); g.fillStyle = 'rgba(120,14,10,.25)'; for (let q = 0; q < 6; q++) g.fillRect(0, 34 + q * 32 + Math.sin(this.t * 1.4 + q) * 6, W, 3);
    for (const p of this.pipes) { const a = p.c - p.gap / 2, b = p.c + p.gap / 2; g.fillStyle = '#4a1a10'; g.fillRect(p.x - 13, 24, 26, a - 24); g.fillRect(p.x - 13, b, 26, H - b); g.fillStyle = '#7d2f1c'; g.fillRect(p.x - 9, 24, 5, a - 24); g.fillRect(p.x - 9, b, 5, H - b); g.fillRect(p.x - 17, a - 9, 34, 9); g.fillRect(p.x - 17, b, 34, 9); if (p.hand) { g.fillStyle = '#0c0203'; const w = Math.sin(this.t * 6 + p.x * 0.05) * 3; g.fillRect(p.x - 4, b - 15, 8, 16); for (let f = 0; f < 4; f++) g.fillRect(p.x - 9 + f * 5, b - 26 + ((f * 7) % 5) + w, 3, 13); } }
    for (const [x, y, r] of this.bub) { g.strokeStyle = '#9fd0c8'; g.lineWidth = 1; g.beginPath(); g.arc(x, y, r, 0, 7); g.stroke(); } g.save(); g.translate(52, this.y); g.rotate(this.v * 0.004); g.fillStyle = YEL; g.fillRect(-16, -5, 24, 10); g.fillRect(-26, -5 + Math.sin(this.t * 14) * 3, 11, 4); g.fillRect(-26, 1 - Math.sin(this.t * 14) * 3, 11, 4); g.fillStyle = '#d9a07a'; g.beginPath(); g.arc(12, -1, 6, 0, 7); g.fill(); g.fillStyle = '#111'; g.fillRect(12, -4, 6, 4); g.restore();
    g.fillStyle = '#050102'; g.fillRect(0, 0, W, 24); text(g, 'SURFACE', 8, 13, BONE, 12, 'left'); g.strokeStyle = BONE; g.strokeRect(74, 7, 174, 11); g.fillStyle = '#5dff8a'; g.fillRect(76, 9, 170 * k, 7);
  }
}
export { text, BONE, RED, DK, YEL };
