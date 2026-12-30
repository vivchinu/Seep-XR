import * as THREE from 'three';
import { Builder, L } from '../world/builder.js';
import { screenPanel } from '../world/signs.js';
import { Hand } from './hands.js';
import { U, shared, LIGHTING, LIGHT_CORE, NO_SHADOW } from '../core/gl.js';
import { idx, Z } from '../world/map.js';

const v = new THREE.Vector3(), w = new THREE.Vector3(), q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0);
export const EYE = 1.64;

export class Player {
  constructor(game) {
    this.g = game; const { scene, camera, rig, input } = game; this.cam = camera; this.rig = rig; this.in = input;
    this.head = new THREE.Vector3(); this.fwd = new THREE.Vector3(0, 0, -1); this.speed = 0; this.stamina = 1; this.battery = 1; this.health = 1; this.hurtT = 9; this.lamp = true; this.burst = 0; this.burstCd = 0; this.dist = 0; this.beat = 0; this.shakeE = 0; this.still = 1; this.eye = EYE; this.corrupt = 0; this.frozen = false; this.held = null; this.hiding = null;
    this.hands = [new Hand(0, scene, game.assets.hand), new Hand(1, scene, game.assets.hand)]; this.sway = new THREE.Vector3(); this.lastE = new THREE.Euler(); this.camQ = new THREE.Quaternion(); this.motion = { sway: this.sway, cam: this.camQ, bob: { d: 0, v: 0, k: 0 } }; this.reachT = 0;
    const b = new Builder(); b.place(); // torch, held along -z
    b.tube([0, 0, 0.09], [0, 0, -0.075], 0.0165, L.RUBBER, [0.05, 0.05, 0.055], { goo: 0 }, 12); for (let k = 0; k < 5; k++) b.tube([0, 0, 0.06 - k * 0.022], [0, 0, 0.052 - k * 0.022], 0.0185, L.RUBBER, [0.03, 0.03, 0.03], { goo: 0 }, 12);
    b.tube([0, 0, -0.07], [0, 0, -0.115], 0.018, L.PAINT, [0.16, 0.03, 0.02], { goo: 0 }, 14, 0.031); b.tube([0, 0, -0.115], [0, 0, -0.142], 0.031, L.PAINT, [0.16, 0.03, 0.02], { goo: 0 }, 14); b.sphere(0, 0, -0.139, 0.026, L.LAMP, [1, 0.92, 0.78], { em: 9, goo: 0 }, 10, 1);
    this.torch = b.mesh(game.level.material); this.torch.renderOrder = -1; scene.add(this.torch);
    const cone = new THREE.ConeGeometry(1.9, 7, 28, 1, true).translate(0, -3.5, 0).rotateX(Math.PI / 2);
    this.cone = new THREE.Mesh(cone, new THREE.ShaderMaterial({
      uniforms: shared({ uI: { value: 0 } }), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: 'varying vec3 vP,vN; varying float vZ; void main(){ vec4 w=modelMatrix*vec4(position,1.); vP=w.xyz; vN=mat3(modelMatrix)*normal; vZ=-position.z/7.; gl_Position=projectionMatrix*viewMatrix*w; }',
      fragmentShader: `${LIGHTING} varying vec3 vP,vN; varying float vZ; uniform float uI; void main(){ float f=pow(abs(dot(normalize(vN),normalize(cameraPosition-vP))),2.2); float n=.45+.8*vnoise(vP*2.4+vec3(0,-uTime*.12,uTime*.1)); gl_FragColor=vec4(vec3(1.,.9,.74)*uI*f*n*smoothstep(0.,.03,vZ)*pow(1.-vZ,2.),1.); }`,
    })); this.cone.frustumCulled = false; scene.add(this.cone);
    // wrist device
    const c = new Builder(); c.place(); c.box(0, 0, 0, 0.088, 0.066, 0.016, L.RUBBER, [0.05, 0.055, 0.05], { goo: 0 }); c.box(0, 0, -0.0105, 0.074, 0.054, 0.008, L.RUBBER, [0.03, 0.03, 0.03], { goo: 0 }); for (const x of [-0.03, 0, 0.03]) c.box(x, -0.036, 0.002, 0.014, 0.008, 0.01, L.PAINT, [0.5, 0.05, 0.03], { goo: 0 });
    for (const z of [-0.0225, 0.0225]) { const P = (k, e, o) => { const t = (k / 22) * Math.PI * 2; return [z + e, Math.sin(t) * (0.0412 + o), -0.0385 + Math.cos(t) * (0.0352 + o)]; }; for (let k = 0; k < 22; k++) { c.quad(P(k, 0.009, 0.0016), P(k, -0.009, 0.0016), P(k + 1, -0.009, 0.0016), P(k + 1, 0.009, 0.0016), L.RUBBER, [0.045, 0.043, 0.04], { goo: 0 }); for (const e of [-1, 1]) { const q = [P(k, e * 0.009, 0.0016), P(k, e * 0.009, -0.003), P(k + 1, e * 0.009, -0.003), P(k + 1, e * 0.009, 0.0016)]; c.quad(...(e > 0 ? q.reverse() : q), L.RUBBER, [0.03, 0.03, 0.03], { goo: 0 }); } } } // straps over the sleeve
    this.wrist = new THREE.Group(); this.wrist.add(c.mesh(game.level.material)); this.scr = screenPanel(0.078, 0.053, 256, 174, { emit: 1.15 }); this.scr.mesh.position.z = 0.0085; this.wrist.add(this.scr.mesh); scene.add(this.wrist); this.scrT = 0;
    this.WR = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, -1), new THREE.Vector3(0, -1, 0), new THREE.Vector3(-1, 0, 0)));
    this.dust = this.makeDust(); scene.add(this.dust);
  }
  makeDust() {
    const n = 260, p = new Float32Array(n * 3); for (let i = 0; i < n * 3; i++) p[i] = Math.random() * 6; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    const m = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: shared(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `${LIGHT_CORE}${NO_SHADOW} varying vec3 vC; void main(){ vec3 p=position+vec3(sin(uTime*.2+position.y),-uTime*.07,cos(uTime*.17+position.x))*.35; p=cameraPosition+mod(p-cameraPosition,6.)-3.; vec4 mv=viewMatrix*vec4(p,1.); gl_Position=projectionMatrix*mv; gl_PointSize=clamp(5./-mv.z,1.,5.);
        vec3 L=p-uFlPos; float d=length(L); float c=smoothstep(uFlCone.x,uFlCone.y,dot(L/d,uFlDir)); vC=(uFlCol*c*.05/(1.+d*d*.2)+bakedLight(p,vec3(0.))*.12)*smoothstep(3.,1.5,length(p-cameraPosition)); }`,
      fragmentShader: 'precision highp float; varying vec3 vC; void main(){ float d=length(gl_PointCoord-.5); gl_FragColor=vec4(vC*smoothstep(.5,.1,d),1.); }' })); m.frustumCulled = false; return m;
  }
  zone() { const k = idx(this.head.x | 0, this.head.z | 0); return this.g.level.map.zone[k]; }
  get safe() { const z = this.zone(); return z === Z.SAFE || z === Z.LIFT; }
  teleport(x, z, yaw = 0) { this.cam.updateWorldMatrix(true, false); if (this.in.xr) { this.cam.getWorldDirection(v); const cur = Math.atan2(-v.x, -v.z); this.rotate(yaw - cur); v.setFromMatrixPosition(this.cam.matrixWorld); this.rig.position.x += x - v.x; this.rig.position.z += z - v.z; } else { this.rig.rotation.y = 0; this.rig.position.set(x, 0, z); this.in.yaw = yaw; this.in.pitch = 0; } this.rig.updateMatrixWorld(true); this.head.set(x, EYE, z); }
  rotate(a) { v.setFromMatrixPosition(this.cam.matrixWorld); this.rig.position.sub(v).applyAxisAngle(UP, a).add(v); this.rig.rotation.y += a; this.rig.position.y = this.lift || 0; this.rig.updateMatrixWorld(true); }

  update(dt, playing) {
    const I = this.in, g = this.g, A = g.audio, px = this.head.x, pz = this.head.z; const O = g.options;
    if (!I.xr) { this.eye += ((I.crouch ? 1.05 : EYE) - this.eye) * Math.min(1, dt * 9); this.cam.position.set(0, this.eye + Math.sin(this.dist * 4.2) * 0.022 * Math.min(1, this.speed / 2), 0); }
    this.rig.updateMatrixWorld(true); this.cam.updateWorldMatrix(true, false); this.head.setFromMatrixPosition(this.cam.matrixWorld);
    // turning
    if (I.xr && !this.frozen) { const x = playing ? 0 : I.turnAxis || 0; if (O.turn === 'smooth') { if (Math.abs(x) > 0.2) this.rotate(-x * dt * 2.1); } else if (Math.abs(x) > 0.65 && !this.latch) { this.rotate(-Math.sign(x) * Math.PI / 6); this.latch = true; } else if (Math.abs(x) < 0.35) this.latch = false; }
    // walking, relative to where you look
    let mx = I.moveX, my = I.moveY; if (playing || this.frozen || this.held || this.hiding) mx = my = 0; const len = Math.min(1, Math.hypot(mx, my)); this.cam.matrixWorld.decompose(v, q, w); this.fwd.set(0, 0, -1).applyQuaternion(q); const yaw = Math.atan2(-this.fwd.x, -this.fwd.z);
    const wade = this.zone() === Z.DRAIN ? 0.72 : 1, canRun = I.sprint && this.stamina > 0.03 && !this.winded; const top = (I.crouch ? 1 : canRun && len > 0.1 ? 4.3 : 2.15) * wade; if (canRun && len > 0.1) this.stamina -= dt / 7.5; else this.stamina += dt / (this.winded ? 5.5 : 7); if (this.stamina <= 0.03) this.winded = true; if (this.stamina > 0.45) this.winded = false; this.stamina = Math.max(0, Math.min(1, this.stamina));
    const target = len * top; this.speed += (target - this.speed) * Math.min(1, dt * 10); if (len > 0.05) { const n = Math.hypot(mx, my); this.dx = (mx * Math.cos(yaw) + my * Math.sin(yaw)) / n; this.dz = (-mx * Math.sin(yaw) + my * Math.cos(yaw)) / n; }
    const pos = { x: this.head.x + (this.dx || 0) * this.speed * dt, z: this.head.z + (this.dz || 0) * this.speed * dt }; if (!this.hiding) { g.level.collide(pos, 0.27); g.lift.blocks(pos); } this.rig.position.x += pos.x - this.head.x; this.rig.position.z += pos.z - this.head.z; this.head.x = pos.x; this.head.z = pos.z; this.rig.updateMatrixWorld(true);
    const moved = Math.hypot(this.head.x - px, this.head.z - pz); this.moveRate = dt > 0 ? moved / dt : 0; this.dist += Math.min(moved, 0.3);
    if (this.dist - (this.stepAt || 0) > (this.speed > 3 ? 1.05 : 0.78)) { this.stepAt = this.dist; const z = this.zone(), hard = z !== Z.HALL && z !== Z.ARCADE; if (this.moveRate > 0.5) A.play(z === Z.DRAIN ? 'splash' : hard ? 'stepHard' : 'step', { vol: (z === Z.DRAIN ? 0.3 : 0.32) * (this.speed > 3 ? 1.5 : I.crouch ? 0.35 : 1), vary: 0.3, wet: 0.35 }); }
    // hands and torch
    const [Lh, Rh] = I.hands, near = g.interact, M = this.motion, [LH, RH] = this.hands; this.arms(dt, near, playing);
    for (const h of I.hands) { M.reach = h.i === 0 ? this.reach : null; M.carry = h.i === 0 && g.things.carry ? 0.72 : 0; M.up = !I.xr && h.i === 0 && I.keys.has('Tab'); this.hands[h.i].update(h, dt, h.i === 1, near.pointing === h.i, M); }
    for (const h of this.hands) h.corruption = Math.max(this.corrupt, (1 - this.health) * 0.55);
    this.torch.visible = Rh.on; this.torch.position.copy(RH.pos); this.torch.quaternion.copy(RH.quat); if (I.xr) { w.set(0, 0, -1).applyQuaternion(Rh.quat); q.setFromUnitVectors(w, Rh.aim); this.torch.quaternion.premultiply(q); }
    this.wrist.visible = Lh.on; this.wrist.quaternion.copy(LH.quat).multiply(this.WR); this.wrist.position.set(-0.0655, 0.0012, 0.121).applyQuaternion(LH.quat).add(LH.pos);
    if (this.hiding && !I.xr) { this.torch.visible = this.wrist.visible = false; for (const h of this.hands) h.root.visible = false; } // no room for arms in there
    if (Rh.aDown && !playing) { this.lamp = !this.lamp; A.play('click', { vol: 0.5, wet: 0.1 }); }
    // shaking the torch charges it
    const shaking = I.xr ? Rh.vel > 1.5 : I.recharge; if (shaking && this.battery < 1) { this.battery = Math.min(1, this.battery + dt * 0.3); this.shakeE += dt; if (this.shakeE > 0.16) { this.shakeE = 0; A.play('shake', { vol: 0.5, vary: 0.3, wet: 0.1 }); I.haptic(1, 0.35, 30); } }
    this.burstCd -= dt; this.burst = Math.max(0, this.burst - dt * 1.7);
    if (Rh.triggerDown && !playing && !this.frozen && this.burstCd <= 0 && !near.busy && !this.hiding) { if (this.battery >= 0.3 && this.lamp) { this.battery -= 0.3; this.burst = 1; this.burstCd = 0.9; A.play('burst', { vol: 0.8 }); I.haptic(1, 1, 160); RH.recoil(I.xr ? 0.35 : 1); g.onBurst(); } else { A.play('click', { vol: 0.6, rate: 0.7, wet: 0.1 }); this.burstCd = 0.3; } }
    if (this.lamp) this.battery = Math.max(0, this.battery - dt / 210); const low = this.battery < 0.14 ? (Math.sin(g.time * 37) * Math.sin(g.time * 13.7) > this.battery * 6 - 0.6 ? 0.25 : 1) : 1; const I0 = (this.lamp && this.battery > 0 ? 3.7 * low * (0.55 + 0.45 * Math.min(1, this.battery * 2.5)) : 0) * (g.torchGain ?? 1);
    const power = I0 + this.burst * this.burst * 34; w.set(0, 0, -0.142).applyQuaternion(this.torch.quaternion); U.uFlPos.value.copy(this.torch.position).add(w); U.uFlDir.value.set(0, 0, -1).applyQuaternion(this.torch.quaternion); U.uFlCol.value.set(1, 0.9, 0.74).multiplyScalar(power); U.uFlCone.value.set(0.84 - this.burst * 0.25, 0.965 - this.burst * 0.2);
    this.cone.visible = power > 0.05 && Rh.on && !this.hiding; this.cone.position.copy(U.uFlPos.value); this.cone.quaternion.copy(this.torch.quaternion); this.cone.material.uniforms.uI.value = Math.min(0.5, power * 0.016 + this.burst * 0.25);
    // body
    this.hurtT += dt; if (this.hurtT > 7) this.health = Math.min(1, this.health + dt * 0.06); this.beat -= dt; const fear = Math.max(g.threat, 1 - this.health, this.winded ? 0.5 : 0); if (fear > 0.12 && this.beat <= 0) { this.beat = 1.15 - fear * 0.72; A.play('heart', { vol: 0.25 + fear * 0.7, wet: 0, vary: 0.02 }); I.haptic(0, 0.15 + fear * 0.4, 45); if (fear > 0.6) I.haptic(1, fear * 0.3, 45); }
    this.still = this.moveRate > 0.24 || (I.xr && Math.max(Lh.vel, Rh.vel) > 1.15) || len > 0.12 ? 0 : 1;
    this.scrT -= dt; if (this.scrT <= 0) { this.scrT = 0.12; this.drawWrist(); }
  }
  /** What the arms need to know about the body: how the view swings, the walk, fear, and what is being touched. */
  arms(dt, near, playing) {
    const I = this.in, M = this.motion, e = this.lastE, k = dt > 0 ? 1 / dt : 0; M.xr = I.xr; M.fear = Math.max(this.g.threat || 0, 1 - this.health); M.strain = !!this.held; M.bob.d = this.dist; M.bob.v = this.moveRate; M.bob.k += (Math.min(1, this.moveRate / 1.8) - M.bob.k) * Math.min(1, dt * 7); this.reach = null; if (I.xr) return;
    const dy = I.yaw - e.y, dp = I.pitch - e.x; e.set(I.pitch, I.yaw, 0); this.sway.set(Math.max(-6, Math.min(6, dp * k)), Math.max(-6, Math.min(6, dy * k)), 0); if (Math.abs(dy) > 1) this.sway.set(0, 0, 0); this.cam.getWorldQuaternion(this.camQ);
    const it = near.hot; if (it && it.kind === 'twist' && I.use && !playing) { this.grab = (this.grab || 0) + dt * 3.1; const at = (this.at ||= new THREE.Vector3()), ax = it.axis || v.set(0, 0, 1), s = Math.sin(this.grab), c = Math.cos(this.grab); w.set(ax.z, 0, -ax.x); if (w.lengthSq() < 0.01) w.set(1, 0, 0); w.normalize(); at.copy(it.pos).addScaledVector(w, c * it.r * 0.8); at.y += s * it.r * 0.8; this.reach = { at, grip: true }; }
    else { if (it && it.kind === 'press' && I.useDown && !playing) { this.reachT = 0.34; (this.at ||= new THREE.Vector3()).copy(it.pos); } this.reachT = Math.max(0, this.reachT - dt); if (this.reachT > 0) this.reach = { at: this.at, grip: false }; }
  }
  hurt(d) { this.g.things.eject(); this.health -= d; this.hurtT = 0; this.in.haptic(0, 1, 260); this.in.haptic(1, 1, 260); return this.health <= 0; }
  // turn your left wrist (or hold TAB) to read it
  drawWrist() {
    const { g: c, w: W, h: H } = this.scr, g = this.g, s = g.hud(); c.fillStyle = '#0a0302'; c.fillRect(0, 0, W, H); c.textBaseline = 'middle'; c.textAlign = 'left'; const red = '#ff3a1e', dim = '#7a1c10'; c.fillStyle = red; c.font = '25px VT323, monospace'; const words = s.text.split(' '); let line = '', y = 20; for (const t of words) { if (c.measureText(line + t).width > W - 78) { c.fillText(line, 10, y); y += 21; line = ''; } line += t + ' '; } c.fillText(line, 10, y);
    if (s.target) { const a = Math.atan2(s.target.x - this.head.x, -(s.target.z - this.head.z)) - Math.atan2(this.fwd.x, -this.fwd.z), d = Math.hypot(s.target.x - this.head.x, s.target.z - this.head.z); c.save(); c.translate(W - 34, 34); c.strokeStyle = dim; c.lineWidth = 2; c.beginPath(); c.arc(0, 0, 25, 0, 7); c.stroke(); c.rotate(a); c.fillStyle = '#ffd0a0'; c.beginPath(); c.moveTo(0, -21); c.lineTo(11, 13); c.lineTo(0, 6); c.lineTo(-11, 13); c.fill(); c.restore(); c.fillStyle = dim; c.font = '20px VT323, monospace'; c.textAlign = 'center'; c.fillText(d.toFixed(0) + 'm', W - 34, 70); c.textAlign = 'left'; }
    const bar = (x, yy, ww, f, col, l) => { c.fillStyle = dim; c.font = '18px VT323, monospace'; c.fillText(l, x, yy); c.strokeStyle = dim; c.lineWidth = 1.5; c.strokeRect(x, yy + 8, ww, 11); c.fillStyle = col; c.fillRect(x + 2, yy + 10, (ww - 4) * Math.max(0, f), 7); };
    bar(10, 122, 108, this.battery, this.battery < 0.3 ? '#ff2a10' : '#ffd0a0', this.battery < 0.3 ? 'SHAKE TORCH' : 'TORCH'); bar(138, 122, 108, this.stamina, this.winded ? '#ff2a10' : '#ff7a4a', 'BREATH');
    for (let k = 0; k < 3; k++) { c.beginPath(); c.arc(20 + k * 25, 100, 8, 0, 7); c.fillStyle = k < g.socketed ? '#7dff9a' : k < g.socketed + g.carried ? '#ffd0a0' : '#260a06'; c.fill(); c.strokeStyle = dim; c.stroke(); }
    c.strokeStyle = g.threat > 0.5 ? '#ff1a0a' : '#c0351c'; c.lineWidth = 2; c.beginPath(); for (let x = 0; x < 150; x += 3) { const p = ((x / 150) * 3 + g.time * (0.7 + g.threat * 1.6)) % 1, k = p > 0.42 && p < 0.5 ? -1 : p >= 0.5 && p < 0.56 ? 0.6 : 0; c.lineTo(96 + x, 100 + k * (5 + g.threat * 15) + (Math.random() - 0.5) * g.threat * 5); } c.stroke();
    if (s.big) { c.fillStyle = '#ffd0a0'; c.font = '42px VT323, monospace'; c.fillText(s.big, 10, 72); } this.scr.flush();
  }
}
