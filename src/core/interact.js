import * as THREE from 'three';
import { screenPanel } from '../world/signs.js';

const v = new THREE.Vector3(), d = new THREE.Vector3(), Y = new THREE.Vector3();
const wrap = (k) => (k > Math.PI ? k - 2 * Math.PI : k < -Math.PI ? k + 2 * Math.PI : k);
/** Things you can touch. Controllers poke, grab and twist; on desktop you look and press E. */
export class Interact {
  constructor(game) { this.g = game; this.items = []; this.busy = false; this.pointing = -1; this.hot = null; const s = (this.label = screenPanel(0.34, 0.075, 384, 84, { emit: 1.1, opaque: false })); s.mesh.renderOrder = 6; s.mesh.visible = false; game.scene.add(s.mesh); }
  /** o: { pos, r, kind: 'press' | 'twist' | 'grab' (left hand, by gripping), axis?, label?, on?(), act(hand) | twist(delta, hand) } */
  add(o) { const it = { r: 0.09, kind: 'press', on: () => true, touching: [false, false], held: -1, ...o }; this.items.push(it); return it; }
  remove(it) { this.items = this.items.filter((x) => x !== it); }
  update(dt, input, player, blocked) {
    this.busy = false; this.pointing = -1; let hot = null, best = 9; const { hands } = input;
    if (!input.xr) {
      const o = player.head; for (const it of this.items) { if (!it.on()) continue; v.copy(it.pos).sub(o); const t = v.dot(player.fwd); if (t < 0 || t > 2.3) continue; const off = d.copy(player.fwd).multiplyScalar(t).add(o).distanceTo(it.pos); if (off < Math.max(it.r, 0.07) * 1.25 && off + t * 0.05 < best) { best = off + t * 0.05; hot = it; } }
      if (hot && !blocked) { this.busy = hot.kind === 'twist' && input.use; if (hot.kind === 'twist') { if (input.use) hot.twist(dt * 3.1, 1); } else if (input.useDown) hot.act(hot.kind === 'grab' ? 0 : 1); }
    } else for (const h of hands) {
      if (!h.on) continue; let near = null, nd = 9, take = null, td = 9; for (const it of this.items) { if (!it.on()) { if (it.held === h.i) it.held = -1; continue; } if (it.kind === 'grab' && h.i) continue; // the right hand has the torch
        const a = h.tip.distanceTo(it.pos), b = h.pos.distanceTo(it.pos), r = it.r; const x = Math.min(a, b);
        if (it.kind === 'twist') { if (h.gripDown && b < r + 0.12 && it.held < 0) { it.held = h.i; it.ang = this.angle(it, h); it.rol = this.roll(it, h); input.haptic(h.i, 0.5, 40); } if (it.held === h.i) { if (h.grip < 0.5 || b > r + 0.4) it.held = -1; else { const n = this.angle(it, h), o = this.roll(it, h), k = wrap(n - it.ang) * Math.min(1, Math.max(0, b - 0.03) / 0.08), l = wrap(o - it.rol); it.ang = n; it.rol = o; const m = Math.max(Math.abs(k), Math.abs(l)); if (m > 0.002 && m < 1.2) it.twist(m, h.i); // walk the wheel round, or turn the wrist on it
          this.busy = true; near = it; nd = 0; } } }
        else if (it.kind === 'grab') { if (h.gripDown && x < r + 0.1 && x < td && !blocked) { td = x; take = it; } }
        else { const touch = a < r * 0.75 + 0.012; if (touch && !it.touching[h.i] && !blocked) { it.act(h.i); input.haptic(h.i, 0.7, 45); } it.touching[h.i] = touch; if (!touch && x < r + 0.1 && (h.gripDown || h.triggerDown) && !blocked) { it.act(h.i); input.haptic(h.i, 0.7, 45); } if (a < r + 0.16) this.pointing = h.i; }
        if (x < r + 0.17 && x < nd) { nd = x; near = it; } }
      if (take) { take.act(0); input.haptic(0, 0.7, 45); }
      if (near && nd < best) { best = nd; hot = near; } if (near && h.i === 1 && nd < near.r + 0.1) this.busy = true;
    }
    if (hot !== this.hot) { this.hot = hot; if (hot && input.xr) input.haptic(1, 0.12, 12); if (hot) this.paint(hot, input.xr); }
    const m = this.label.mesh; m.visible = !!(input.xr && hot && hot.label && !blocked); if (m.visible) { const L = typeof hot.label === 'function' ? hot.label() : hot.label; if (L !== this.txt) this.paint(hot, input.xr); m.position.copy(hot.pos); m.position.y += (hot.lift ?? hot.r) + 0.09; Y.copy(player.head); m.lookAt(Y); m.position.addScaledVector(d.copy(Y).sub(m.position).normalize(), 0.12); }
  }
  angle(it, h) { v.copy(h.pos).sub(it.pos); const a = it.axis || Y.set(0, 0, 1); const u = d.set(0, 1, 0), r = new THREE.Vector3().crossVectors(u, a).normalize(); return Math.atan2(v.dot(u), v.dot(r)); }
  roll(it, h) { v.set(0, 1, 0).applyQuaternion(h.quat); const a = it.axis || Y.set(0, 0, 1), u = d.set(0, 1, 0), r = new THREE.Vector3().crossVectors(u, a).normalize(); return Math.atan2(v.dot(u), v.dot(r)); }
  paint(it, xr) { const s = this.label, L = typeof it.label === 'function' ? it.label() : it.label; this.txt = L; const { g, w, h } = s; g.clearRect(0, 0, w, h); if (!L) return; const pre = it.kind === 'twist' ? (xr ? 'GRIP + TWIST: ' : 'HOLD E: ') : xr ? (it.kind === 'grab' ? 'GRIP: ' : '') : 'E: '; g.font = '46px VT323, monospace'; const t = pre + L, tw = Math.min(w - 8, g.measureText(t).width + 34); g.fillStyle = 'rgba(10,2,2,.86)'; g.fillRect((w - tw) / 2, 8, tw, h - 16); g.fillStyle = '#f2f1e6'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, w / 2, h / 2 + 2, w - 24); s.flush(); }
}
