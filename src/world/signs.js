import * as THREE from 'three';
import { signMaterial } from '../core/materials.js';

const S = 2048;
/** Packs all lettering, scribbles and handprints into one texture and one draw call. */
export class Signs {
  constructor() {
    this.cv = document.createElement('canvas'); this.cv.width = this.cv.height = S;
    this.g = this.cv.getContext('2d'); this.x = 4; this.y = 4; this.row = 0; this.cache = new Map();
    this.p = []; this.n = []; this.uv = []; this.gl = []; this.i = [];
  }
  slot(key, w, h, draw) {
    let r = this.cache.get(key); if (r) return r;
    if (this.x + w + 4 > S) { this.x = 4; this.y += this.row + 4; this.row = 0; }
    if (this.y + h > S) { console.warn('sign atlas full', key); return { u0: 0, v0: 0, u1: 0.001, v1: 0.001 }; }
    const g = this.g; g.save(); g.translate(this.x, this.y); g.beginPath(); g.rect(0, 0, w, h); g.clip(); draw(g, w, h); g.restore();
    r = { u0: this.x / S, v0: 1 - (this.y + h) / S, u1: (this.x + w) / S, v1: 1 - this.y / S };
    this.cache.set(key, r); this.x += w + 4; this.row = Math.max(this.row, h); return r;
  }
  // centre position, facing angle (0 = +z), size in metres; glow -1 = only visible in the flashlight
  quad(r, x, y, z, ry, w, h, glow = 0, roll = 0) {
    const c = Math.cos(ry), s = Math.sin(ry), b = this.p.length / 3, cr = Math.cos(roll), sr = Math.sin(roll);
    for (const [a, d, u, v] of [[-w / 2, -h / 2, r.u0, r.v0], [w / 2, -h / 2, r.u1, r.v0], [w / 2, h / 2, r.u1, r.v1], [-w / 2, h / 2, r.u0, r.v1]]) {
      const px = a * cr - d * sr, py = a * sr + d * cr;
      this.p.push(x + px * c, y + py, z - px * s); this.n.push(s, 0, c); this.uv.push(u, v); this.gl.push(glow);
    }
    this.i.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  board(text, x, y, z, ry, w = 1.5, color = '#ff2a14', glow = 1.6) {
    this.quad(this.slot('b' + text, 320, 64, (g, W, H) => {
      g.fillStyle = '#0b0506'; g.fillRect(0, 0, W, H); g.strokeStyle = color; g.lineWidth = 3; g.strokeRect(5, 5, W - 10, H - 10);
      g.fillStyle = color; g.textAlign = 'center'; g.textBaseline = 'middle'; let f = 40; do { g.font = `bold ${f}px "Arial Narrow", Impact, sans-serif`; f -= 2; } while (g.measureText(text).width > W - 34); g.fillText(text, W / 2, H / 2 + 2);
    }), x, y, z, ry, w, w * 0.2, glow);
  }
  scrawl(text, x, y, z, ry, w = 1.6, glow = 0, color = '#5a0705', roll = 0) {
    const lines = text.split('\n'), H = 54 * lines.length + 26;
    this.quad(this.slot('s' + text + color, 384, H, (g, W) => {
      g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = color; let k = 7;
      const rnd = () => ((k = (k * 16807) % 2147483647) / 2147483647);
      let f = 50; do { g.font = `${f}px "Segoe Print", "Bradley Hand", "Comic Sans MS", cursive`; f -= 2; } while (Math.max(...lines.map((l) => g.measureText(l).width)) > W - 24);
      lines.forEach((l, i) => { for (let q = 0; q < 3; q++) g.fillText(l, W / 2 + rnd() * 3 - 1.5, 30 + i * 54 + rnd() * 3); });
      for (let q = 0; q < 26; q++) { const dx = 20 + rnd() * (W - 40), dy = 20 + rnd() * (H - 40); if (g.getImageData ? rnd() > 0.35 : 1) { g.globalAlpha = 0.55; g.fillRect(dx, dy, 1.6, rnd() * 26); } } g.globalAlpha = 1;
    }), x, y, z, ry, w, (w * H) / 384, glow, roll);
  }
  hand(x, y, z, ry, w = 0.22, roll = 0) {
    this.quad(this.slot('hand', 128, 224, (g) => {
      g.fillStyle = '#170203'; g.strokeStyle = '#170203'; g.lineCap = 'round';
      g.beginPath(); g.ellipse(64, 96, 27, 31, 0, 0, 7); g.fill();
      for (const [a, b, c, d, t] of [[48, 74, 36, 22, 12], [60, 70, 58, 8, 13], [73, 72, 80, 14, 12], [84, 82, 99, 36, 10], [42, 104, 14, 78, 13]]) { g.lineWidth = t; g.beginPath(); g.moveTo(a, b); g.lineTo(c, d); g.stroke(); }
      for (const [a, l, t] of [[50, 84, 6], [64, 112, 8], [76, 60, 5], [36, 44, 4]]) { g.lineWidth = t; g.beginPath(); g.moveTo(a, 112); g.lineTo(a, 112 + l); g.stroke(); }
    }), x, y, z, ry, w, w * 1.75, 0, roll);
  }
  custom(key, w, h, draw, ...place) { this.quad(this.slot(key, w, h, draw), ...place); }
  mesh() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2)); g.setAttribute('glow', new THREE.Float32BufferAttribute(this.gl, 1)); g.setIndex(this.i);
    const t = new THREE.CanvasTexture(this.cv); t.anisotropy = 4;
    const m = new THREE.Mesh(g, signMaterial(t)); m.frustumCulled = false; m.renderOrder = 2; return m;
  }
}

/** One canvas-backed panel that can be redrawn at run time. */
export function screenPanel(w, h, px, py, o = {}) {
  const cv = document.createElement('canvas'); cv.width = px; cv.height = py;
  const tex = new THREE.CanvasTexture(cv); tex.minFilter = THREE.LinearFilter; tex.generateMipmaps = false;
  const g = new THREE.PlaneGeometry(w, h); g.setAttribute('glow', new THREE.Float32BufferAttribute([0, 0, 0, 0], 1));
  const mesh = new THREE.Mesh(g, signMaterial(tex, { emit: o.emit ?? 1.2, opaque: o.opaque ?? true }));
  return { mesh, g: cv.getContext('2d'), cv, tex, w: px, h: py, flush: () => { tex.needsUpdate = true; } };
}
