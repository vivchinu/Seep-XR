import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { creatureMaterial } from '../core/materials.js';

const LOOK = {
  bigtop: { spec: 0.07, rough: 0.55, goo: 0.12, em: 2.4, amb: 0.03, tint: [1.9, 1.7, 1.7] }, cabin: { spec: 0.07, rough: 0.6, em: 2.2, goo: 0.18, amb: 0.012 },
  mimic: { spec: 0.14, rough: 0.5, em: 1.0, goo: 0.12 }, hands: {}, hand: null, source: { spec: 0.34, rough: 0.35, goo: 0.72, tint: [0.42, 0.34, 0.3] },
};
export async function loadAssets(base, onProgress) {
  const l = new GLTFLoader(); l.setMeshoptDecoder(MeshoptDecoder); const out = {}, names = Object.keys(LOOK); let done = 0;
  await Promise.all(names.map(async (n) => {
    const g = await l.loadAsync(`${base}models/${n}.glb`); if (!LOOK[n]) { out[n] = g; onProgress?.(++done / names.length); return; } const cache = new Map(); // the player's own hands bring their own shader
    g.scene.traverse((o) => { if (!o.isMesh) return; o.frustumCulled = false; if (!cache.has(o.material)) cache.set(o.material, creatureMaterial(o.material, LOOK[n])); const nm = o.material.name; o.material = cache.get(o.material); o.userData.mat = nm; });
    out[n] = g; onProgress?.(++done / names.length);
  })); return out;
}
/** Same shader and shared uniforms, but its own emissive strength and goo level. */
export function own(m) {
  const { uEm, uGooed } = m.uniforms;
  return new THREE.ShaderMaterial({ vertexShader: m.vertexShader, fragmentShader: m.fragmentShader, side: m.side, uniforms: { ...m.uniforms, uEm: { value: uEm.value.clone() }, uGooed: { value: uGooed.value }, uFront: { value: 0 } } });
}
/** An animated instance of a creature, turned so that +z is its front. */
export class Creature {
  constructor(asset, { scale = 1, turn = 0, share = false } = {}) {
    this.root = new THREE.Group(); this.body = share ? asset.scene : cloneSkinned(asset.scene); this.body.rotation.y = turn; this.body.scale.setScalar(scale); this.root.add(this.body); this.mixer = new THREE.AnimationMixer(this.body); this.clips = asset.animations; this.cur = null; this.mats = [];
    this.body.traverse((o) => { if (o.isMesh) { o.material = own(o.material); this.mats.push(o.material); } });
  }
  clip(name, from, to) { const c = this.clips.find((q) => q.name.includes(name)); if (from === undefined) return c; return THREE.AnimationUtils.subclip(c, name + from, from * 30, to * 30, 30); }
  play(clip, { fade = 0.25, loop = true, speed = 1, at = 0 } = {}) { const c = typeof clip === 'string' ? this.clip(clip) : clip, a = this.mixer.clipAction(c); if (this.cur === a) { a.timeScale = speed; return a; } a.reset(); a.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce); a.clampWhenFinished = true; a.timeScale = speed; a.time = at; a.fadeIn(fade).play(); this.cur?.fadeOut(fade); this.cur = a; return a; }
  /** Weight: leans into turns, pitches with its own acceleration, dips on every heavy step, and moves its legs only as fast as it travels. */
  heavy(dt, v, { bank = 0.05, pitch = 0.03, perMetre = 0 } = {}) {
    const r = this.root, h = (this.hv ||= { yaw: r.rotation.y, v: 0, w: 0, a: 0, dip: 0, dv: 0 }); if (dt <= 0) return; let dy = (r.rotation.y - h.yaw) % (Math.PI * 2); if (dy > Math.PI) dy -= Math.PI * 2; if (dy < -Math.PI) dy += Math.PI * 2; h.yaw = r.rotation.y; const k = 1 - Math.exp(-dt * 7), c = (x, m) => Math.max(-m, Math.min(m, x));
    h.w += (c(dy / dt, 6) - h.w) * k; h.a += (c((v - h.v) / dt, 14) - h.a) * k; h.v = v; h.dv += (-h.dip * 210 - h.dv * 13) * dt; h.dip += h.dv * dt; r.rotation.order = 'YXZ'; r.rotation.z = c(-h.w * v * bank, 0.22); r.rotation.x = c(h.a * pitch, 0.2) + h.dip * 0.6; this.body.position.y = h.dip; if (perMetre && this.cur) this.cur.timeScale = v < 0 ? v * perMetre : Math.max(0.25, v * perMetre);
  }
  dip(f) { if (this.hv) this.hv.dv -= f; }
  upright() { this.root.rotation.x = this.root.rotation.z = 0; this.body.position.y = 0; this.hv = null; }
  /** Turns the neck and head, on top of whatever clip is playing, towards a yaw and pitch given relative to the body. */
  gaze(yaw, pitch, names) {
    this.nk ||= names.map((n) => { let b = null; this.body.traverse((o) => { if (!b && o.isBone && o.name.startsWith(n)) b = o; }); return b; }).filter(Boolean); const n = this.nk.length; if (!n) return; this.root.updateWorldMatrix(true, true); const Y = this.root.rotation.y, D = new THREE.Quaternion().setFromEuler(new THREE.Euler(-pitch / n, yaw / n, 0, 'YXZ')), F = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Y); D.premultiply(F).multiply(F.clone().invert());
    for (const b of this.nk) { const P = b.parent.getWorldQuaternion(new THREE.Quaternion()), L = P.clone().invert().multiply(D).multiply(P); b.quaternion.premultiply(L); b.updateWorldMatrix(false, true); }
  }
  front(on) { for (const m of this.mats) m.uniforms.uFront.value = on ? 1 : 0; }
  em(v) { for (const m of this.mats) { m.userData.em ??= m.uniforms.uEm.value.clone(); m.uniforms.uEm.value.copy(m.userData.em).multiplyScalar(v); } }
}
