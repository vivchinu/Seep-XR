import * as THREE from 'three';
import { GooSkin } from '../monsters/gooSkin.js';

// Gloved hands built from the same liquid skin as the monster. That is not an accident: see the ending.
const D = []; for (let i = 0; i < 19; i++) D.push(i === 0 ? [12, 3, 2, 1] : i < 4 ? [9, 3, 3, 1] : [8, 2, 3, 1]);
const a = new THREE.Vector3(), b = new THREE.Vector3();

export class Hand {
  constructor(i, scene) {
    const g = [0.17, 0.085, 0.012]; this.i = i; this.s = i ? 1 : -1; this.skin = new GooSkin({ detail: D, seed: 5 + i, shirt: g, pants: g, skin: g }); const u = this.skin.uniforms;
    u.uK.value = 0.0062; u.uRipple.value = 0.004; u.uDrip.value = 0.35; u.uDisguise.value = 1; u.uFloor.value = 0; u.uEyes.value = 0; this.curl = [0, 0, 0, 0, 0]; scene.add(this.skin.mesh);
  }
  update(h, dt, holding, point) {
    this.skin.mesh.visible = h.on; if (!h.on) return; const k = Math.min(1, dt * 18), grip = holding ? 0.86 : h.grip, want = [holding ? 0.72 : Math.max(h.grip * 0.7, 0.1), holding ? 0.7 : point ? 0.02 : Math.max(h.trigger * 0.85, h.grip * 0.55, 0.1), Math.max(grip, point ? 0.9 : 0.14), Math.max(grip, point ? 0.92 : 0.18), Math.max(grip, point ? 0.95 : 0.22)];
    want.forEach((w, i) => { this.curl[i] += (w - this.curl[i]) * k; });
    const s = this.s, put = (i, p, r, q, t) => { a.set(...p).applyQuaternion(h.quat).add(h.pos); b.set(...q).applyQuaternion(h.quat).add(h.pos); this.skin.set(i, a.x, a.y, a.z, r, b.x, b.y, b.z, t); };
    // grip space: -z runs forward along the fist, +y towards the thumb; the palm faces the other hand
    put(0, [s * 0.022, -0.004, 0.2], 0.043, [s * 0.02, -0.002, 0.07], 0.031);
    for (let f = 0; f < 3; f++) { const y = 0.026 - f * 0.026; put(1 + f, [s * 0.022, y * 0.7, 0.052], 0.017, [s * 0.024, y, -0.028], 0.0155); }
    for (let f = 0; f < 4; f++) {
      const c = this.curl[f + 1], y = 0.034 - f * 0.0205, l = [0.041, 0.045, 0.042, 0.033][f]; let x = s * 0.024, z = -0.036, ang = 0.12 + c * 1.25; let px = x, pz = z, py = y;
      for (let j = 0; j < 3; j++) { const ln = l * [1, 0.72, 0.56][j]; const nx = px - s * Math.sin(ang) * ln, nz = pz - Math.cos(ang) * ln, ny = py - (f - 1) * 0.0012; put(4 + f * 3 + j, [px, py, pz], 0.0102 - j * 0.0009, [nx, ny, nz], 0.0094 - j * 0.0011); px = nx; pz = nz; py = ny; ang += c * [1.45, 1.05, 0][j] + 0.08; }
    }
    const c = this.curl[0]; let p = [s * 0.012, 0.03, 0.03]; const t1 = [p[0] - s * (0.012 + c * 0.014), 0.052 - c * 0.004, 0.0], t2 = [t1[0] - s * (0.004 + c * 0.018), 0.062 - c * 0.012, -0.032], t3 = [t2[0] - s * (0.0 + c * 0.014), 0.064 - c * 0.018, -0.056 + c * 0.006]; put(16, p, 0.0155, t1, 0.013); put(17, t1, 0.0122, t2, 0.0112); put(18, t2, 0.0108, t3, 0.0094);
  }
  set corruption(v) { this.skin.uniforms.uDisguise.value = 1 - v; this.skin.uniforms.uRipple.value = 0.004 + v * 0.006; }
}
