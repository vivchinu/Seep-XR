import * as THREE from 'three';
import { SCREEN, CABS } from '../world/props.js';
import { Builder, L } from '../world/builder.js';
import { shared, LIGHTING, U } from '../core/gl.js';
import { SeepMan, Headliners, LastBreath, W, H, text, BONE, RED } from './games.js';

const GAMES = { arcade: SeepMan, carnival: Headliners, drain: LastBreath };
const HOW = { arcade: ['STEER WITH THE STICK', 'LIGHT ALL 9 CANDLES'], carnival: ['AIM AT THE SCREEN', 'TRIGGER TO SHOOT'], drain: ['HOLD TRIGGER TO SWIM', 'IF IT WAKES: HOLD STILL'] };
const v = new THREE.Vector3(), n = new THREE.Vector3();

export class Cabinet {
  constructor(game, key) {
    this.g = game; this.key = key; const c = (this.c = CABS[key]); this.powered = false; this.playing = false; this.won = false; this.taken = false; this.game = null; this.t = 0; this.ghost = 0; this.glitch = 0; this.over = 0; this.tries = 0;
    const R = (this.rot = (x, y, z, out = new THREE.Vector3()) => out.set(c.x + x * Math.cos(c.ry) + z * Math.sin(c.ry), y, c.z - x * Math.sin(c.ry) + z * Math.cos(c.ry)));
    this.cv = document.createElement('canvas'); this.cv.width = W; this.cv.height = H; this.x = this.cv.getContext('2d'); this.tex = new THREE.CanvasTexture(this.cv); this.tex.generateMipmaps = false; this.tex.minFilter = THREE.LinearFilter;
    this.mat = new THREE.ShaderMaterial({ uniforms: shared({ map: { value: this.tex }, uOn: { value: 0 }, uGhost: { value: 0 }, uTear: { value: 0 } }),
      vertexShader: 'varying vec2 vUv; varying vec3 vP,vN; void main(){ vUv=uv; vec4 w=modelMatrix*vec4(position,1.); vP=w.xyz; vN=mat3(modelMatrix)*normal; gl_Position=projectionMatrix*viewMatrix*w; }',
      fragmentShader: `${LIGHTING} varying vec2 vUv; varying vec3 vP,vN; uniform sampler2D map; uniform float uOn,uGhost,uTear;
        void main(){ vec2 c=vUv*2.-1.; vec2 q=c*(1.+dot(c,c)*.045); vec2 uv=q*.5+.5; float b=floor(uv.y*27.)+floor(uTime*9.)*3.; if(h11(b)<uTear*.5) uv.x+=(h11(b+3.)-.5)*.35*uTear;
          vec3 col=vec3(0.); if(uv.x>0.&&uv.x<1.&&uv.y>0.&&uv.y<1.){ float o=.0016+.012*uTear; col=vec3(texture(map,uv+vec2(o,0)).r,texture(map,uv).g,texture(map,uv-vec2(o,0)).b); col=col*col; col*=.72+.28*sin(uv.y*${H}.*6.2832); col*=.93+.07*sin(uTime*8.-uv.y*5.); }
          col=col*1.9*uOn+vec3(.012,.004,.004)*uOn; col*=1.-dot(c,c)*.22;
          // the glass reflects the room behind you, and whoever is standing in it
          vec2 g=c-vec2(.32,-.12); float body=smoothstep(.34,.27,length(g*vec2(1.,.52)+vec2(0.,.42))); body=max(body,smoothstep(.15,.11,length((g-vec2(0.,.52))*vec2(1.,.82)))); float eye=smoothstep(.022,.008,min(length(g-vec2(-.05,.55)),length(g-vec2(.05,.55)))); col=mix(col,col*.18+vec3(.02,.0,.0),body*uGhost)+vec3(1.4,.9,.6)*eye*uGhost;
          vec3 V=normalize(cameraPosition-vP); col+=lampReflect(vP,reflect(-V,normalize(vN)),.25)*.05; gl_FragColor=finish(col,vP); }` });
    const s = (this.screen = new THREE.Mesh(new THREE.PlaneGeometry(SCREEN.w, SCREEN.h), this.mat)); s.rotation.order = 'YXZ'; s.position.copy(R(0, SCREEN.y, SCREEN.z)); s.rotation.set(SCREEN.tilt, c.ry, 0); game.scene.add(s); s.updateMatrixWorld();
    // joystick and buttons
    const b = new Builder(); b.place(); b.tube([0, 0, 0], [0, 0.085, 0], 0.007, L.PAINT, [0.5, 0.5, 0.5], { goo: 0 }, 8); b.sphere(0, 0.1, 0, 0.021, L.RUBBER, [0.8, 0.02, 0.02], { goo: 0 }, 12); this.stick = b.mesh(game.level.material); this.stick.position.copy(R(-0.17, 0.955, 0.31)); this.stick.rotation.order = 'YXZ'; game.scene.add(this.stick); this.stickTop = this.stick.position.clone().setY(1.06);
    const d = new Builder(); d.place(); d.tube([0, 0, 0], [0, 0.018, 0], 0.026, L.LAMP, [1, 0.5, 0.2], { em: 3, goo: 0 }, 14); this.btn = d.mesh(game.level.material); this.btn.position.copy(R(0.13, 0.962, 0.31)); game.scene.add(this.btn);
    const e = new Builder(); e.place(); for (const x of [0.02, 0.24]) { e.place(...R(x, 0.958, x > 0.1 ? 0.33 : 0.29).toArray()); e.tube([0, 0, 0], [0, 0.012, 0], 0.017, L.RUBBER, [0.6, 0.02, 0.02], { goo: 0 }, 12); } game.scene.add(e.mesh(game.level.material));
    game.interact.add({ pos: this.btn.position, r: 0.08, label: () => (this.tries ? 'PLAY AGAIN' : 'START'), on: () => this.powered && !this.playing && !this.won, act: () => this.start() });
    // the core waits in the coin tray
    const k = new Builder(); k.place(); k.sphere(0, 0, 0, 0.05, L.LAMP, { arcade: [1, 0.1, 0.25], carnival: [1, 0.55, 0.1], drain: [0.2, 1, 0.35] }[key], { em: 8, goo: 0 }, 14); for (const a of [0, 1.047, 2.094]) { k.m.makeRotationY(a); k.torus(0, 0, 0, 0.062, 0.005, L.RUST, [1, 1, 1], { goo: 0 }, 16); } this.core = k.mesh(game.level.material); this.core.position.copy(R(0, 0.68, 0.46)); this.core.visible = false; game.scene.add(this.core);
    game.interact.add({ pos: this.core.position, r: 0.09, label: 'TAKE THE CORE', on: () => this.won && !this.taken && this.core.visible, act: () => { this.taken = true; this.core.visible = false; game.takeCore(this.key); } }); this.draw();
  }
  start() { this.game = new GAMES[this.key]({ beep: (f, d, o) => this.g.audio.beep(f, d, { ...o, pos: this.screen.position }) }); this.playing = true; this.tries++; this.over = 0; this.ghosted = false; this.ghost = 0; this.count = 1.2; this.g.audio.play('clunk', { pos: this.btn.position, vol: 0.7 }); this.g.onPlay(this); }
  stop() { this.playing = false; this.ghost = 0; this.g.onStop(this); }
  input(I) {
    const [Lh, Rh] = I.hands, c = this.c; let x = I.xr ? (Math.abs(Lh.x) > Math.abs(Rh.x) ? Lh.x : Rh.x) : I.moveX, y = I.xr ? (Math.abs(Lh.y) > Math.abs(Rh.y) ? Lh.y : Rh.y) : I.moveY;
    if (I.xr) for (const h of I.hands) if (h.grip > 0.5 && h.pos.distanceTo(this.stickTop) < 0.17) { v.copy(h.pos).sub(this.stickTop); const lx = v.x * Math.cos(c.ry) - v.z * Math.sin(c.ry), lz = v.x * Math.sin(c.ry) + v.z * Math.cos(c.ry); x = Math.max(-1, Math.min(1, lx / 0.05)); y = Math.max(-1, Math.min(1, lz / 0.05)); }
    this.stick.rotation.set(y * 0.4, c.ry, -x * 0.4); const btn = I.xr ? Math.max(Lh.trigger, Rh.trigger) > 0.5 || Lh.a || Rh.a : Rh.trigger > 0.5 || Lh.trigger > 0.5, btnDown = btn && !this.pb; this.pb = btn; let aim = null;
    const o = I.xr ? Rh.aimPos : this.g.player.head, d = I.xr ? Rh.aim : this.g.player.fwd; n.set(0, 0, 1).applyQuaternion(this.screen.quaternion); const dn = d.dot(n); if (dn < -0.05) { v.copy(this.screen.position).sub(o); const t = v.dot(n) / dn; v.copy(d).multiplyScalar(t).add(o); this.screen.worldToLocal(v); aim = { x: Math.max(2, Math.min(W - 2, (v.x / SCREEN.w + 0.5) * W)), y: Math.max(2, Math.min(H - 2, (0.5 - v.y / SCREEN.h) * H)) }; }
    return { x, y, btn, btnDown, aim };
  }
  update(dt, I) {
    this.t += dt; const u = this.mat.uniforms, d = Math.hypot(this.g.player.head.x - this.c.x, this.g.player.head.z - this.c.z); u.uOn.value += ((this.powered ? 1 : 0) - u.uOn.value) * Math.min(1, dt * 3); this.glitch = Math.max(0, this.glitch - dt * 1.6); u.uTear.value = this.glitch; u.uGhost.value += (this.ghost - u.uGhost.value) * Math.min(1, dt * 0.9);
    this.btn.material = this.g.level.material; this.btn.scale.y = this.playing ? 0.4 : this.powered && (this.t * 2) % 1 < 0.5 ? 1.25 : 1;
    if (this.won && !this.taken) { this.core.visible = true; this.core.rotation.y += dt * 1.5; this.core.position.y = 0.72 + Math.sin(this.t * 2) * 0.012; }
    if (d < 9 && this.powered && (this.frame = !this.frame)) { this.draw(); }
    if (!this.playing) return; if (d > 1.9 || I.back || (I.xr && (I.hands[0].bDown || I.hands[1].bDown))) return this.stop();
    const i = this.input(I); if (this.count > 0) { this.count -= dt; return; } if (this.hold) return;
    const st = this.game.state; this.game.update(dt, i); if (st === 'play' && this.game.state !== 'play') { this.over = 0; this.glitch = this.game.state === 'lose' ? 1 : 0.3; if (this.game.state === 'lose') this.g.onLose(this); }
    if (st === 'play' && !this.ghosted && this.game.progress > 0.45) { this.ghosted = true; this.g.onHalf(this); }
    if (this.game.state !== 'play') { this.over += dt; if (this.over > (this.game.state === 'win' ? 1.4 : 1.6)) { if (this.game.state === 'win') { this.won = true; this.g.audio.play('core', { pos: this.core.position }); } this.stop(); } }
  }
  draw() {
    const g = this.x, c = this.c; if (!this.powered) { g.fillStyle = '#000'; g.fillRect(0, 0, W, H); this.tex.needsUpdate = true; return; }
    if (this.playing) { const G = this.game; g.save(); if (G.shake > 0) g.translate((Math.random() - 0.5) * 14 * G.shake, (Math.random() - 0.5) * 14 * G.shake); G.draw(g); g.restore(); if (this.count > 0) this.panel(c.title, HOW[this.key]); else if (this.hold) this.panel('HOLD STILL', ['IT IS LOOKING AT YOU']); else if (G.state === 'win') this.panel('YOU LIVED', ['TAKE THE CORE']); else if (G.state === 'lose') this.panel('IT HEARD THAT', ['...']); }
    else { g.fillStyle = '#060102'; g.fillRect(0, 0, W, H); for (let k = 0; k < 26; k++) { const x = (k * 53) % W, l = 20 + ((this.t * 26 + k * 37) % 90); g.fillStyle = '#5c0a08'; g.fillRect(x, 0, 4, l); g.fillStyle = '#a5130c'; g.fillRect(x, l, 4, 5); } text(g, c.title, W / 2 + 2, 82, '#4a0a06', 38 - c.title.length); text(g, c.title, W / 2, 80, c.color, 38 - c.title.length); if (this.won) text(g, this.taken ? 'IT KNOWS YOUR NAME' : 'TAKE THE CORE', W / 2, 130, BONE, 15); else { HOW[this.key].forEach((s, k) => text(g, s, W / 2, 122 + k * 18, RED, 13)); if ((this.t * 1.6) % 1 < 0.6) text(g, 'PRESS START', W / 2, 180, BONE, 18); } }
    this.tex.needsUpdate = true;
  }
  panel(a, lines) { const g = this.x; g.fillStyle = 'rgba(8,0,1,.86)'; g.fillRect(16, 62, W - 32, 96); g.strokeStyle = RED; g.strokeRect(20, 66, W - 40, 88); text(g, a, W / 2, 90, BONE, 21); lines.forEach((s, k) => text(g, s, W / 2, 116 + k * 18, RED, 12)); }
}
export { U };
