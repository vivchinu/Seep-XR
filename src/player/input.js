import * as THREE from 'three';

const q = new THREE.Quaternion(), v = new THREE.Vector3(), E = new THREE.Euler(0, 0, 0, 'YXZ');
// turns the back of the left wrist towards the eyes
const READ = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, -1), new THREE.Vector3(0, -1, 0), new THREE.Vector3(-1, 0, 0)));
const makeHand = (i) => ({
  i, side: i ? 1 : -1, on: false, pos: new THREE.Vector3(0, -9, 0), quat: new THREE.Quaternion(), aimPos: new THREE.Vector3(0, -9, 0), aim: new THREE.Vector3(0, 0, -1),
  tip: new THREE.Vector3(0, -9, 0), vel: 0, last: new THREE.Vector3(), grip: 0, trigger: 0, gripDown: false, triggerDown: false, gripUp: false, x: 0, y: 0, stick: false, stickDown: false, a: false, b: false, aDown: false, bDown: false, pad: null,
});

/** One view of the controls, whether they come from Quest controllers or a mouse and keyboard. */
export class Input {
  constructor(renderer, camera, rig, dom) {
    this.r = renderer; this.cam = camera; this.rig = rig; this.dom = dom;
    this.hands = [makeHand(0), makeHand(1)]; this.moveX = 0; this.moveY = 0; this.turn = 0; this.sprint = false; this.crouch = false;
    this.use = false; this.useDown = false; this.back = false; this.recharge = false; this.alt = false; this.altDown = false; this.xr = false; this.yaw = 0; this.pitch = 0; this.keys = new Set(); this.hit = new Set(); this.locked = false; this.turnLatch = false;
    this.src = [0, 1].map((i) => {
      const ray = renderer.xr.getController(i), grip = renderer.xr.getControllerGrip(i); rig.add(ray, grip); const s = { ray, grip, source: null };
      ray.addEventListener('connected', (e) => { s.source = e.data; }); ray.addEventListener('disconnected', () => { s.source = null; }); return s;
    });
    addEventListener('keydown', (e) => { if (e.repeat) return; this.keys.add(e.code); this.hit.add(e.code); if (this.locked && ['Space', 'ArrowUp', 'ArrowDown', 'Tab'].includes(e.code)) e.preventDefault(); });
    addEventListener('keyup', (e) => this.keys.delete(e.code)); addEventListener('blur', () => this.keys.clear());
    dom.addEventListener('mousedown', (e) => { if (!this.locked) return; const k = e.button === 0 ? 'Mouse0' : 'Mouse2'; this.keys.add(k); this.hit.add(k); }); addEventListener('mouseup', (e) => this.keys.delete(e.button === 0 ? 'Mouse0' : 'Mouse2'));
    dom.addEventListener('contextmenu', (e) => e.preventDefault());
    document.addEventListener('pointerlockchange', () => { this.locked = document.pointerLockElement === dom; if (!this.locked) this.keys.clear(); this.onLock?.(this.locked); });
    addEventListener('mousemove', (e) => { if (!this.locked) return; this.yaw -= e.movementX * 0.0022; this.pitch = Math.max(-1.45, Math.min(1.45, this.pitch - e.movementY * 0.0022)); });
  }
  haptic(i, amp, ms) { const s = this.src.find((c) => c.source?.handedness === (i ? 'right' : 'left')); const h = s?.source?.gamepad?.hapticActuators?.[0]; try { h?.pulse?.(Math.min(1, amp), ms); } catch {} }
  update(dt, playing) {
    this.xr = this.r.xr.isPresenting; this.turn = 0;
    const [L, R] = this.hands; for (const h of this.hands) { h.was = [h.grip > 0.5, h.trigger > 0.5, h.a, h.b, h.stick]; }
    if (this.xr) {
      for (const c of this.src) {
        const s = c.source; if (!s || !s.gamepad || s.hand) continue; const h = s.handedness === 'left' ? L : R; h.on = c.grip.visible || c.ray.visible; const b = s.gamepad.buttons, a = s.gamepad.axes;
        c.grip.updateWorldMatrix(true, false); c.ray.updateWorldMatrix(true, false); c.grip.matrixWorld.decompose(h.pos, h.quat, v); c.ray.matrixWorld.decompose(h.aimPos, q, v); h.aim.set(0, 0, -1).applyQuaternion(q); h.quat.copy(q); // the grip pose is pitched 45 degrees up on Quest controllers; the fist follows the pointing pose
        h.trigger = b[0]?.value || 0; h.grip = b[1]?.value || 0; h.stick = !!b[3]?.pressed; h.a = !!b[4]?.pressed; h.b = !!b[5]?.pressed; h.x = a[2] ?? a[0] ?? 0; h.y = a[3] ?? a[1] ?? 0;
      }
      const dz = (x) => (Math.abs(x) < 0.15 ? 0 : (x - Math.sign(x) * 0.15) / 0.85); this.moveX = dz(L.x); this.moveY = dz(L.y);
      this.sprint = L.stick || (this.sprint && Math.hypot(this.moveX, this.moveY) > 0.5); // click to sprint, release the stick to stop
      this.turnAxis = R.x; this.use = R.grip > 0.5 || L.grip > 0.5; this.useDown = false; this.back = L.b || R.b; this.recharge = false;
    } else {
      const K = this.keys, k = (...c) => c.some((x) => K.has(x)); this.moveX = (k('KeyD', 'ArrowRight') ? 1 : 0) - (k('KeyA', 'ArrowLeft') ? 1 : 0); this.moveY = (k('KeyS', 'ArrowDown') ? 1 : 0) - (k('KeyW', 'ArrowUp') ? 1 : 0);
      this.sprint = k('ShiftLeft', 'ShiftRight'); this.crouch = k('KeyC', 'ControlLeft'); this.use = k('KeyE'); this.useDown = this.hit.has('KeyE'); this.back = this.hit.has('KeyQ'); this.recharge = k('KeyR');
      E.set(this.pitch, this.yaw, 0); this.cam.quaternion.setFromEuler(E); this.cam.updateMatrixWorld(); this.cam.matrixWorld.decompose(v, q, new THREE.Vector3());
      const sway = Math.sin(performance.now() * 0.0016) * 0.004;
      for (const h of this.hands) { h.on = true; const up = h.i === 0 && k('Tab'); h.pos.set(up ? 0.1 : h.side * 0.26, up ? -0.075 : -0.29 + sway * h.side, up ? -0.27 : -0.47).applyQuaternion(q).add(v); if (up) h.quat.copy(READ).premultiply(q); else h.quat.setFromEuler(new THREE.Euler(0.08, h.side * 0.06, h.i ? 0.12 : -0.5, 'YXZ')).premultiply(q); h.aimPos.copy(h.pos); h.aim.set(0, 0, -5).applyQuaternion(q).add(v).sub(h.pos).normalize(); }
      R.trigger = K.has('Mouse0') ? 1 : 0; R.a = K.has('KeyF'); L.grip = R.grip = this.use ? 1 : 0; L.x = this.moveX; L.y = this.moveY; L.trigger = K.has('Space') ? 1 : 0;
    }
    const alt = this.xr ? L.trigger > 0.5 : this.keys.has('Mouse2') || this.keys.has('KeyG'); this.altDown = (alt && !this.alt) || (!this.xr && (this.hit.has('Mouse2') || this.hit.has('KeyG'))); this.alt = alt; // spray or throw what the left hand holds
    for (const h of this.hands) {
      const [g, t, a, b, s] = h.was; h.gripDown = h.grip > 0.5 && !g; h.gripUp = h.grip <= 0.5 && g; h.triggerDown = h.trigger > 0.5 && !t; h.aDown = h.a && !a; h.bDown = h.b && !b; h.stickDown = h.stick && !s;
      h.tip.set(-h.side * 0.012, 0.028, -0.115).applyQuaternion(h.quat).add(h.pos); v.copy(h.pos).sub(this.rig.position); h.vel = dt > 0 ? v.distanceTo(h.last) / dt : 0; h.last.copy(v);
    }
    this.hit.clear();
  }
}
