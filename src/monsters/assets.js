import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { creatureMaterial } from '../core/materials.js';

const LOOK = {
  bigtop: { spec: 0.07, rough: 0.55, goo: 0.12, em: 2.4, amb: 0.03, tint: [1.9, 1.7, 1.7] }, cabin: { spec: 0.07, rough: 0.6, em: 2.2, goo: 0.18, amb: 0.012 },
  mimic: { spec: 0.14, rough: 0.5, em: 1.0, goo: 0.12 }, hands: {}, source: { spec: 0.34, rough: 0.35, goo: 0.72, tint: [0.42, 0.34, 0.3] },
};
export async function loadAssets(base, onProgress) {
  const l = new GLTFLoader(); l.setMeshoptDecoder(MeshoptDecoder); const out = {}, names = Object.keys(LOOK); let done = 0;
  await Promise.all(names.map(async (n) => {
    const g = await l.loadAsync(`${base}models/${n}.glb`); const cache = new Map();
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
  front(on) { for (const m of this.mats) m.uniforms.uFront.value = on ? 1 : 0; }
  em(v) { for (const m of this.mats) { m.userData.em ??= m.uniforms.uEm.value.clone(); m.uniforms.uEm.value.copy(m.userData.em).multiplyScalar(v); } }
}
