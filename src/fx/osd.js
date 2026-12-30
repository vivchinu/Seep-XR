import * as THREE from 'three';

// Camcorder lettering: every character, bar and frame is a quad from one font sheet, so the whole display is one draw call.
export const FONT = 'VT323', DIST = 1.4; // metres in front of the eyes: far enough to be comfortable in a headset
const GLYPHS = ' !"#$%&\'()*+,-./0123456789:;<=>?@ABCDEFGHIJKLMNOPQRSTUVWXYZ[\\]^_`abcdefghijklmnopqrstuvwxyz{|}~\u25CF\u25B6\u25C0\u25A0\u275A', EM = 88, CW = 53, CH = 100, S = 1024, COLS = Math.floor(S / CW), MAX = 1100;
const at = new Map([...GLYPHS].map((c, i) => [c, i]));

export class Osd {
  constructor(camera) {
    const cv = document.createElement('canvas'); cv.width = cv.height = S; const g = cv.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, S, S); g.textBaseline = 'middle'; g.textAlign = 'center'; g.lineJoin = 'round';
    [...GLYPHS].forEach((c, i) => { // red = letter, green = the dark outline round it
      const x = (i % COLS) * CW + CW / 2, y = Math.floor(i / COLS) * CH + CH / 2; if (!i) { g.fillStyle = '#ff0'; g.fillRect(x - CW / 2 + 4, y - CH / 2 + 4, CW - 8, CH - 8); return; }
      const shape = { '\u25CF': () => g.arc(x, y, 17, 0, 7), '\u25B6': () => { g.moveTo(x - 14, y - 18); g.lineTo(x + 17, y); g.lineTo(x - 14, y + 18); g.closePath(); }, '\u25C0': () => { g.moveTo(x + 14, y - 18); g.lineTo(x - 17, y); g.lineTo(x + 14, y + 18); g.closePath(); }, '\u25A0': () => g.rect(x - 15, y - 15, 30, 30), '\u275A': () => g.rect(x - 6, y - 18, 11, 36) }[c];
      g.save(); g.beginPath(); g.rect(x - CW / 2 + 1, y - CH / 2 + 1, CW - 2, CH - 2); g.clip(); g.beginPath(); g.strokeStyle = '#0f0'; g.lineWidth = 10; g.fillStyle = '#ff0'; if (shape) { shape(); g.stroke(); g.fill(); } else { g.font = `${EM}px ${FONT}, "Courier New", monospace`; g.strokeText(c, x, y); g.fillText(c, x, y); } g.restore();
    });
    const tex = new THREE.CanvasTexture(cv); tex.anisotropy = 4; const geo = (this.geo = new THREE.BufferGeometry()); this.p = new Float32Array(MAX * 12); this.u = new Float32Array(MAX * 8); this.c = new Float32Array(MAX * 16); const I = new Uint16Array(MAX * 6); for (let k = 0; k < MAX; k++) I.set([0, 1, 2, 0, 2, 3].map((q) => q + k * 4), k * 6);
    for (const [n, a, s] of [['position', this.p, 3], ['uv', this.u, 2], ['col', this.c, 4]]) geo.setAttribute(n, new THREE.BufferAttribute(a, s).setUsage(THREE.DynamicDrawUsage)); geo.setIndex(new THREE.BufferAttribute(I, 1));
    this.mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: { sheet: { value: tex }, fade: { value: 1 } }, transparent: true, depthTest: false, depthWrite: false,
      vertexShader: 'attribute vec4 col; varying vec4 vC; varying vec2 vU; void main(){ vC=col; vU=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: 'precision highp float; uniform sampler2D sheet; uniform float fade; varying vec4 vC; varying vec2 vU; void main(){ vec2 s=texture(sheet,vU).rg; gl_FragColor=vec4(vC.rgb*s.r,max(s.r,s.g*.62)*vC.a*fade); }' }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 102; this.mesh.position.z = -DIST; camera.add(this.mesh); this.cam = camera; this.n = 0; this.jolt = 0; this.k = 1; this.hw = 0.56; this.hh = 0.4;
  }
  /** In a headset the frame sits well inside your view. On a monitor it runs along the edges. */
  layout(xr) { if (xr) { this.hw = 0.56; this.hh = 0.4; this.k = 1; return; } const H = DIST * Math.tan((this.cam.fov * Math.PI) / 360); this.hh = H * 0.915; this.hw = H * this.cam.aspect - H * 0.085; this.k = Math.min(1.75, this.hw / 0.62); }
  /** In a headset, keep the display in front of whatever is nearest, at the same apparent size, so your eyes never have to look through a wall at it. */
  depth(near, fade, dt, xr) { const d = xr ? Math.max(0.55, Math.min(DIST, near * 0.88)) : DIST; this.d = xr ? (this.d || DIST) + (d - (this.d || DIST)) * Math.min(1, dt * (d < this.d ? 9 : 2.5)) : DIST; this.mesh.position.z = -this.d; this.mesh.scale.setScalar(this.d / DIST); const f = this.mesh.material.uniforms.fade; f.value += ((xr ? 1 - 0.8 * fade : 1) - f.value) * Math.min(1, dt * 8); }
  begin() { this.n = 0; }
  quad(x, y, w, h, i, col, a) {
    if (this.n >= MAX) return; const n = this.n++, X = (i % COLS) * CW, Y = Math.floor(i / COLS) * CH; let u0 = X / S, u1 = (X + CW) / S, v1 = 1 - Y / S, v0 = 1 - (Y + CH) / S; if (!i) { u0 = u1 = (X + CW / 2) / S; v0 = v1 = 1 - (Y + CH / 2) / S; }
    this.p.set([x, y, 0, x + w, y, 0, x + w, y + h, 0, x, y + h, 0], n * 12); this.u.set([u0, v0, u1, v0, u1, v1, u0, v1], n * 8); for (let q = 0; q < 4; q++) this.c.set([col[0], col[1], col[2], a], (n * 4 + q) * 4);
  }
  rect(x, y, w, h, col = WHITE, a = 1) { this.quad(x, y, w, h, 0, col, a); }
  width(s, h) { return s.length * h * 0.4; }
  /** y is the middle of the line, h the letter height. jolt tears lines sideways and swaps letters. */
  text(s, x, y, h, { col = WHITE, a = 1, al = 'l' } = {}) {
    const adv = h * 0.4, w = s.length * adv, qw = (h * CW) / EM, qh = (h * CH) / EM; let px = x - (al === 'c' ? w / 2 : al === 'r' ? w : 0); if (this.jolt > 0.05 && Math.random() < this.jolt * 0.5) px += (Math.random() - 0.5) * this.jolt * 0.12 * this.k;
    for (const ch of s) { let i = at.get(ch) ?? at.get('?'); if (i) { if (this.jolt > 0.25 && Math.random() < this.jolt * 0.16) i = 1 + Math.floor(Math.random() * 90); this.quad(px + adv / 2 - qw / 2, y - qh / 2, qw, qh, i, col, a); } px += adv; } return w;
  }
  /** Four corners of a frame. */
  frame(x, y, w, h, len, t, col = WHITE, a = 1) { for (const sx of [-1, 1]) for (const sy of [-1, 1]) { const cx = x + sx * w, cy = y + sy * h; this.rect(sx < 0 ? cx : cx - len, sy < 0 ? cy : cy - t, len, t, col, a); this.rect(sx < 0 ? cx : cx - t, sy < 0 ? cy : cy - len, t, len, col, a); } }
  end() { const g = this.geo; g.setDrawRange(0, this.n * 6); this.mesh.visible = this.n > 0; for (const [k, s] of [['position', 12], ['uv', 8], ['col', 16]]) { const at2 = g.attributes[k]; at2.clearUpdateRanges(); at2.addUpdateRange(0, this.n * s); at2.needsUpdate = true; } }
}
export const WHITE = [0.95, 0.95, 0.9], RED = [1, 0.14, 0.08], AMBER = [1, 0.86, 0.32], GREY = [0.62, 0.62, 0.58];
