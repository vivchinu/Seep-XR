import * as THREE from 'three';
import { U, NOISE } from '../core/gl.js';
import { Recorder } from './recorder.js';

/** Full-view overlay, sparks and floating text. The overlay works in view angles so both eyes agree. */
export class Fx {
  constructor(g) {
    this.g = g; const u = (this.u = { uTime: U.uTime, uNoise: U.uNoise, uGlitchT: U.uGlitchT, uG: { value: 0 }, uVig: { value: 0 }, uHurt: { value: 0 }, uBlack: { value: 1 }, uWhite: { value: 0 }, uStat: { value: 0 } }); this.rec = new Recorder(g, g.osd); this.black = 1; this.wantBlack = 1; this.blackRate = 2; this.hurt = 0; this.white = 0; this.vig = 0;
    const q = (this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: 'varying vec2 vR; void main(){ gl_Position=vec4(position.xy,0.,1.); vR=vec2((position.x+projectionMatrix[2][0])/projectionMatrix[0][0],(position.y+projectionMatrix[2][1])/projectionMatrix[1][1]); }',
      fragmentShader: /* glsl */ `precision highp float; varying vec2 vR; uniform float uTime,uGlitchT,uG,uVig,uHurt,uBlack,uWhite,uStat; ${NOISE}
        void main(){ float r=length(vR); vec3 c=vec3(0.); float a=0.;
          float v=smoothstep(1.05-uVig*.62,1.25-uVig*.55,r)*step(.01,uVig); a=v;
          if(uHurt>.01){ float n=vnoise(vec3(vR*5.,uTime*.5))*.6+vnoise(vec3(vR*13.,uTime*.3))*.3; float h=smoothstep(1.15-uHurt*.75,1.45-uHurt*.6,r+n*.45); float d=smoothstep(.5,.85,vnoise(vec3(vR.x*9.,vR.y*1.3+uTime*.25,2.))); h=max(h,h*d); c=mix(c,vec3(.055,.0,.003)*(1.-n),h); a=max(a,h*.96); }
          if(uG>.02){ // damaged tape: a band of snow, a red smear under it, and torn dashes
            float t=floor(uGlitchT*997.),by=(h11(t*.37)-.5)*1.7,bw=.04+.2*uG,band=smoothstep(bw,0.,abs(vR.y-by)); float ln=floor(vR.y*210.),n=h13(vec3(floor(vR.x*24.+h11(ln+t)*40.),ln,t)); float snow=step(1.-band*uG*.7,n); c=mix(c,vec3(.42,.015,.01),band*uG*.8); a=max(a,band*uG*.55);
            float l2=floor(vR.y*130.),on=step(1.-uG*.09,h11(l2+t*3.1)),sx=(h11(l2*1.7+t)-.5)*2.6; float dash=on*step(sx,vR.x)*step(vR.x,sx+.1+.7*h11(l2+t*7.)); snow=max(snow,dash*.85); c=mix(c,vec3(.84,.8,.78),snow); a=max(a,snow*.85); }
          c=mix(c,vec3(1.,.93,.86),uWhite); a=max(a,uWhite); c=mix(c,vec3(0.),uBlack); a=max(a,uBlack); if(uStat>.01){ float t=floor(uTime*24.),ln=floor(vR.y*170.); float n=h13(vec3(floor(vR.x*46.+h11(ln+t)*30.),ln,t)); c=mix(c,vec3(.75,.72,.74)*n*n*(.12+.5*smoothstep(.07,0.,abs(fract(vR.y*.42+uTime*.31)-.5))),uStat); a=max(a,uStat); } gl_FragColor=vec4(c*a,a); }` })));
    q.frustumCulled = false; q.renderOrder = 100; g.scene.add(q);
    // sparks and spatter
    const N = (this.n = 220); this.pp = new Float32Array(N * 3).fill(-9); this.pc = new Float32Array(N * 4); this.pv = Array.from({ length: N }, () => [0, 0, 0, 0]); this.pi = 0; const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(this.pp, 3)); geo.setAttribute('col', new THREE.BufferAttribute(this.pc, 4));
    this.pts = new THREE.Points(geo, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, vertexShader: 'attribute vec4 col; varying vec4 vC; void main(){ vC=col; vec4 m=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*m; gl_PointSize=clamp((col.a>.5?26.:12.)/-m.z,1.5,26.); }', fragmentShader: 'precision highp float; varying vec4 vC; void main(){ if(length(gl_PointCoord-.5)>.5) discard; gl_FragColor=vec4(pow(vC.rgb,vec3(1./2.2)),1.); }' })); this.pts.frustumCulled = false; g.scene.add(this.pts);
  }
  spray(x, y, z, n, col = [0.05, 0.002, 0.003]) { const hot = col[0] > 1; for (let k = 0; k < n; k++) { const i = (this.pi = (this.pi + 1) % this.n); this.pp.set([x, y, z], i * 3); this.pc.set([Math.min(1, col[0]), Math.min(1, col[1]), Math.min(1, col[2] * 0.4), hot ? 0 : 1], i * 4); const a = Math.random() * 6.28, s = 0.6 + Math.random() * 2.6; this.pv[i] = [Math.cos(a) * s, Math.random() * 3.4, Math.sin(a) * s, 0.5 + Math.random() * 0.8]; } }
  text(s, secs = 3, o = {}) { this.rec.caption(s, secs, o); } get txtT() { return this.rec.capT; } set txtT(v) { this.rec.capT = v; } get busy() { return this.rec.capT > 0; }
  fade(to, rate = 2) { this.wantBlack = to; this.blackRate = rate; }
  update(dt) {
    const g = this.g, u = this.u, O = g.options, k = (a, b, r) => a + Math.sign(b - a) * Math.min(Math.abs(b - a), r * dt); this.black = k(this.black, this.wantBlack, this.blackRate); this.white = k(this.white, 0, 1.4); this.hurt = Math.max(1 - g.player.health, this.hurt - dt * 0.7);
    g.gl = Math.max(0, g.gl - dt * 1.25); const G = Math.min(O.calm ? 0.45 : 1, g.gl); U.uGlitch.value = G; u.uG.value = G; this.gt = (this.gt || 0) + dt; if (this.gt > (O.calm ? 0.34 : 0.11)) { this.gt = 0; U.uGlitchT.value = Math.random(); }
    const mv = O.vignette && g.input.xr ? Math.min(1, g.player.speed / 4.3) : 0; this.vig += (mv - this.vig) * Math.min(1, dt * 7); u.uVig.value = this.vig; u.uHurt.value = Math.min(1, this.hurt); u.uBlack.value = this.black; u.uWhite.value = this.white; u.uStat.value = O.calm || g.phase !== 'dead' ? 0 : Math.max(0, Math.min(1, (g.deadT - 1.2) * 8)) * (g.deadT > 3.1 ? 0.8 : 0.45); this.quad.visible = this.vig > 0.02 || this.hurt > 0.02 || G > 0.02 || this.black > 0.001 || this.white > 0.001;
    let live = false; for (let i = 0; i < this.n; i++) { const v = this.pv[i]; if (v[3] <= 0) continue; live = true; v[3] -= dt; v[1] -= 9 * dt; for (let q = 0; q < 3; q++) this.pp[i * 3 + q] += v[q] * dt; if (this.pp[i * 3 + 1] < 0.01) { this.pp[i * 3 + 1] = 0.01; v[0] = v[1] = v[2] = 0; } if (v[3] <= 0) this.pp[i * 3 + 1] = -9; } if (live || this.was) { this.pts.geometry.attributes.position.needsUpdate = this.pts.geometry.attributes.col.needsUpdate = true; } this.was = live;
    this.rec.update(dt);
  }
}
