import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { LIGHTING, shared } from '../core/gl.js';

const V3 = THREE.Vector3, Q4 = THREE.Quaternion, { sin, cos, min, max, PI, abs } = Math, R = PI / 180;
const a = new V3(), b = new V3(), c = new V3(), q = new Q4(), E = new THREE.Euler(), clamp = (x, l, h) => max(l, min(h, x)), mix = (x, y, k) => x + (y - x) * k;

/** Bare skin in a jacket sleeve. Every wrinkle is painted in the shader from the hand's resting shape, so it moves with the fingers. */
function skinMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: shared({ uCor: { value: 0 }, uSeed: { value: 0 }, uFlex: { value: new THREE.Vector4() } }),
    vertexShader: /* glsl */ `
      #include <common>
      #include <skinning_pars_vertex>
      attribute vec4 _paint,_along; varying vec3 vP,vN,vO,vR; varying vec4 vA,vB; uniform float uTime,uCor,uGlitch,uGlitchT;
      void main(){
        vec3 objectNormal=normal;
        #include <skinbase_vertex>
        #include <skinnormal_vertex>
        #include <begin_vertex>
        float skin=1.-step(1.5,_along.w); transformed+=normal*skin*uCor*(.0011*sin(position.z*190.+uTime*4.)*sin(position.x*230.-uTime*3.)+.0012); // it is moving underneath
        #include <skinning_vertex>
        vec4 w=modelMatrix*vec4(transformed,1.); vN=normalize(mat3(modelMatrix)*objectNormal); w.xyz+=vN*sin(floor(w.y*40.)*3.+uGlitchT*40.)*uGlitch*.006;
        vP=w.xyz; vO=position; vR=normal; vA=_paint; vB=_along; gl_Position=projectionMatrix*viewMatrix*w;
      }`,
    fragmentShader: /* glsl */ `${LIGHTING}
      uniform float uCor,uSeed; varying vec3 vP,vN,vO,vR; varying vec4 vA,vB;
      vec3 bump(vec3 N,float h){ vec3 x=dFdx(vP),y=dFdy(vP); vec3 r1=cross(y,N),r2=cross(N,x); float d=dot(x,r1); vec3 g=sign(d)*(dFdx(h)*r1+dFdy(h)*r2); return normalize(abs(d)*N-g); }
      float line(float x,float w){ return exp(-x*x/(w*w)); }
      void main(){
        vec3 G=normalize(vN),V=normalize(cameraPosition-vP),N=G,alb; float rough,spec,scat=0.,h=0.,near=smoothstep(1.1,.35,distance(cameraPosition,vP)),ao=vA.w; vec3 o=vO*1000.; // millimetres
        if(vB.w>1.5){ // canvas jacket
          float r=vB.x,u=vA.x*6.2832; vec2 t=vec2(vA.x*230.,o.z*1.05); float weave=sin(t.x*6.2832)*sin(t.y*6.2832); float n=vnoise(vP*0.+vec3(cos(u)*3.,sin(u)*3.,o.z*.05)),f=vnoise(vec3(cos(u)*14.,sin(u)*14.,o.z*.35));
          float stitch=line(o.z-22.5,.55)*step(.35,fract(vA.x*46.))+line(o.z-34.5,.55)*step(.35,fract(vA.x*46.)); float seam=line(abs(vA.x-.76)*230.,1.2)*step(40.,o.z);
          alb=vec3(.2,.115,.03)*(.5+.75*n)*(.86+.2*f); alb=mix(alb,vec3(.42,.32,.16),stitch*.55); alb*=1.-.5*seam; alb=mix(alb,vec3(.035,.02,.014),smoothstep(.55,.8,vnoise(vec3(cos(u)*2.2+7.,sin(u)*2.2,o.z*.028)))*.8); alb*=mix(1.,.72+.28*step(16.,o.z),.6);
          h=(weave*.00006+f*.00025+stitch*.0003-seam*.0006)*near; N=bump(G,h); rough=.88; spec=.035; if(r<1.5) alb*=.35;
        } else {
          float back=vA.z,s=vB.x,lat=vB.y,fin=vB.w; int k=int(vB.z+.5); float palm=smoothstep(.15,-.55,back),n1=vnoise(o*.16+uSeed),n2=vnoise(o*.55+3.),n3=uDetail>.5?vnoise(o*2.3):.5;
          // where joints fold: rings of wrinkles over the knuckles, single deep creases on the palm side
          float j1=s-1.,j2=s-2.,near1=line(j1,.17),near2=line(j2,.13),f1=smoothstep(.45,.85,fin)*step(-.2,s); float wr=(near1*(.5+.5*sin(j1*82.+sin(lat*2.)*1.1+n2*2.))+near2*(.5+.5*sin(j2*70.+sin(lat*2.3)*.8+n2*2.)))*smoothstep(.1,.75,back);
          float cr=(line(j1+.03+n2*.02,.034)*.8+line(j1-.05+n2*.02,.026)*.45+line(j2+.02+n2*.02,.04)*.8+line(s-.12+n2*.03,.045)*.7)*palm;
          // three creases of the palm
          vec2 p=o.xz; float life=line(length((p-vec2(-34.,-30.))*vec2(1.,.82))-27.5+n1*3.,1.15)*step(p.y,-12.)*step(-24.,p.x),head=line(p.y+61.+p.x*.42+.006*p.x*p.x+n1*3.,1.05)*.85*step(-25.,p.x)*smoothstep(27.,14.,p.x),heart=line(p.y+76.-.0105*(p.x+16.)*(p.x+16.)*step(-16.,p.x)*.9+n1*3.,1.1)*step(-13.,p.x)*step(p.x,38.);
          cr=max(cr*f1,(1.-fin)*palm*max(max(life,head),heart)); cr=max(cr,palm*(1.-fin)*(line(o.z-1.5+sin(o.x*.12)*1.5,.7)+line(o.z-6.+sin(o.x*.1)*1.2,.6)*.7)*step(abs(o.x),24.));
          float vq=vnoise(vec3(o.x*.085+n1*.5,o.y*.04,o.z*.028)+uSeed)-.5,vein=(uDetail>.5?exp(-vq*vq*520.):0.)*smoothstep(.35,.8,back)*(1.-fin*.7)*smoothstep(-96.,-70.,o.z);
          float tone=.75+.5*n1; alb=mix(vec3(.385,.235,.155),vec3(.47,.3,.215),palm)*tone; float red=max(max(near1,near2)*smoothstep(0.,.6,back)*f1*.8,smoothstep(2.35,3.,s)*.75*f1)+palm*.35*n1; red=max(red,(1.-fin)*smoothstep(.4,.9,back)*line(o.z+92.,9.)*.8); alb=mix(alb,vec3(.42,.165,.115),clamp(red,0.,1.)*.4);
          alb=mix(alb,vec3(.2,.17,.17)*tone,vein*.42); alb*=.88+.24*n3; alb*=mix(vec3(1.),vec3(.62,.46,.42),min(cr,1.))*(1.-.2*wr*f1); float dirt=smoothstep(.5,.8,vnoise(o*.07+11.))*.55+cr*.18; alb=mix(alb,vec3(.055,.035,.024),dirt*.6);
          rough=.5+.14*n3; spec=.045; scat=1.; float cells=uDetail>.5?abs(n3-.5)+abs(vnoise(o*3.7+9.)-.5):0.; h=(-cr*.0005-wr*f1*.0004+vein*.00028+cells*.00016*near+n2*.0001);
          // nails
          float nx=vA.x,ny=vA.y; if(back>.12&&fin>.5&&s>1.9){ float wd=.80+.05*sin(ny*3.); float e=max(abs(nx)/wd,ny<.16?length(vec2(nx/wd*.75,(.16-ny)/.17)):(ny>.9?length(vec2(nx/wd*.55,(ny-.9)/.13+.35)):0.)); float m=smoothstep(1.03,.93,e)*smoothstep(-.03,.03,ny); float rim=smoothstep(1.28,1.03,e)*(1.-m)*smoothstep(-.12,0.,ny);
            float lun=smoothstep(.3,.17,length(vec2(nx*.42,ny-.02))),tipw=smoothstep(.84,.9,ny+.03*nx*nx); vec3 nail=mix(vec3(.5,.255,.2),vec3(.56,.4,.33),lun*.6); nail=mix(nail,vec3(.33,.27,.19),tipw); nail*=.85+.2*vnoise(vec3(nx*9.,ny*1.5,uSeed+float(k))); nail=mix(nail,vec3(.03,.018,.012),smoothstep(.9,1.,ny)*.75);
            alb=mix(alb*(1.-rim*.5),nail,m); rough=mix(rough,.27,m); spec=mix(spec,.055,m); h=mix(h-rim*.0005,.0004+.00003*sin(nx*60.),m); }
          N=bump(G,h);
          // corruption: veins blacken first, then the liquid comes through
          if(uCor>.02){ float gn=vnoise(o*.075+vec3(0.,uTime*.12,uSeed))*.68+vnoise(o*.24+vec3(uTime*.1,0.,0.))*.32; float reach=uCor*1.25+smoothstep(1.4,3.,s)*f1*.3*uCor; float bv=smoothstep(.78,.97,1.-abs(vnoise(o*.055+uSeed*2.)*2.-1.))*smoothstep(0.,.35,uCor); alb=mix(alb,vec3(.03,.006,.012),bv*.85); float g=smoothstep(.52,.6,reach*.62+gn*.5); float edge=g*(1.-g)*4.; alb=mix(alb,vec3(.016,.001,.0015),g); rough=mix(rough,.09,g); spec=mix(spec,.32,g); scat*=1.-g; N=normalize(mix(N,G,g*.85)+G*edge*.2); }
        }
        ao*=ao; vec3 base=bakedLight(vP,G)*mix(.25,1.,ao)*.82; float ndv=max(dot(N,V),0.),rim=pow(1.-ndv,3.);
        // what the torch throws forward comes back off the walls and picks the hand out of the dark
        vec3 bounce=uFlCol*.0105*(.45+.55*max(dot(N,normalize(uFlDir*.8+vec3(0.,-.25,0.))),-.6)+.25*rim)*ao;
        vec3 fill=base+bounce+vec3(.0035,.0011,.0009); vec3 c=alb*fill*(.5+.38*N.y+.3*ndv); c+=scat*vec3(.45,.09,.04)*fill*(1.-ndv)*.11; // light bleeding through the edges
        c+=(fill*rim*.7+lampReflect(vP,reflect(-V,N),rough)*(1.-rough))*spec*2.2*ao+flashlight(vP,N,V,alb,rough,spec)+pointLights(vP,N,alb);
        gl_FragColor=finish(c,vP);
      }`,
  });
}

// ---- poses, in degrees. Fingers: knuckle, middle joint, end joint, spread. Thumb: base flex, knuckle, end joint, swing, roll ----
const POSE = {
  relax: [[8, 14, 16, 4, 6], [17, 26, 13, 2], [25, 34, 17, 0], [31, 39, 19, -1], [36, 41, 20, -4]],
  fist: [[18, 38, 71, 6, -20], [78, 98, 58, 0], [82, 102, 60, 0], [84, 102, 60, 0], [84, 98, 58, 0]],
  point: [[13, 33, 73, 2, -19], [8.5, 9, 5, -4.4], [72, 96, 52, 0], [78, 98, 54, 0], [80, 94, 52, 0]],
  strain: [[-14, 4, 26, 16, -6], [-14, 40, 34, 9], [-12, 44, 36, 2], [-12, 44, 36, -6], [-14, 40, 34, -15]], // clawing at something
  press: [[14, 10, 8, 2, 8], [3, 8, 4, 1], [16, 20, 10, 0], [27, 34, 16, -1], [36, 40, 20, -4]],
};
const FREE = { q: new Q4().setFromAxisAngle(new V3(0, 0, 1), -PI / 2), p: new V3(0.018, 0, 0.066) }; // model (palm down) to grip space (thumb up)
const TORCH = 0.0182, ROD = { ang: 50 * R, at: new V3(0.001, -0.0345, -0.062), slide: 0.006 }; // how the torch lies across the palm
const ROLL = { vr: 14 * R, screen: -118 * R }; // palm inwards like the real hand on a controller, or underhand so the arm stays out of the picture

export class Hand {
  constructor(i, scene, asset) {
    this.i = i; this.s = i ? 1 : -1; this.root = new THREE.Group(); const flip = new THREE.Group(); flip.scale.x = this.s; this.off = new THREE.Group(); this.root.add(flip); flip.add(this.off); const body = cloneSkinned(asset.scene); this.off.add(body); scene.add(this.root);
    this.bones = []; body.traverse((o) => { if (o.isBone) this.bones[o.userData.bone] = o; if (o.isSkinnedMesh) { this.mesh = o; o.frustumCulled = false; o.renderOrder = -1; } }); this.mesh.material = skinMaterial(); this.mat = this.mesh.material.uniforms; this.mat.uSeed.value = i * 7.3; this.skin = { mesh: this.root, uniforms: this.mat };
    this.rest = this.bones.map((o) => o.quaternion.clone()); this.len = this.bones.map((o) => o.userData.len); this.rad = this.mesh.userData.radius || this.mesh.parent.userData.radius;
    this.pose = POSE.relax.map((f) => [...f]); this.vel = POSE.relax.map((f) => f.map(() => 0)); this.want = POSE.relax.map((f) => [...f]); this.t = i * 9; this.w = { fist: 0, point: 0, strain: 0, press: 0, hold: 0 }; this.pos = new V3(0, -9, 0); this.quat = new Q4(); this.lastP = new V3(); this.v = new V3(); this.lag = new V3(); this.lagV = new V3(); this.kick = 0; this.kickV = 0; this.bend = [0, 0]; this.reachK = 0; this.reachAt = new V3();
    if (i) this.hold = this.wrap(ROD.at, a.set(-sin(ROD.ang), 0, -cos(ROD.ang)).clone(), TORCH);
    const A = new V3(-sin(ROD.ang), 0, -cos(ROD.ang)), base = (x, y) => new THREE.Matrix4().makeBasis(x, y, new V3().crossVectors(x, y)), from = base(A, new V3(0, 1, 0)).transpose(); this.held = {};
    for (const k in ROLL) { const Q = new Q4().setFromRotationMatrix(base(new V3(0, 0, -1), new V3(cos(ROLL[k]), sin(ROLL[k]), 0)).multiply(from)), P = ROD.at.clone().applyQuaternion(Q).negate(); P.z += ROD.slide; this.held[k] = { q: Q, p: P }; } this.grasp = this.held.vr;
    this.apply();
  }
  /** Closes the fingers round a rod until each bone touches it. Runs once; the result is an ordinary pose. */
  wrap(at, dir, r) {
    const out = POSE.fist.map((f) => [...f]), B = this.bones, gap = (o, len, rad) => { o.updateWorldMatrix(true, false); let d = 9; for (let k = 2; k <= 6; k++) { c.set(0, 0, (-len * k) / 6).applyMatrix4(o.matrixWorld); this.off.worldToLocal(c).sub(at); d = min(d, c.addScaledVector(dir, -c.dot(dir)).length() - rad); } return d; };
    this.off.updateWorldMatrix(true, true); for (let f = 1; f < 5; f++) { const lim = [92, 108, 72], p = [0, 0, 0, POSE.fist[f][3]]; for (let k = 0; k < 3; k++) { const o = B[1 + f * 3 + k]; for (p[k] = k ? 6 : -6; p[k] < lim[k]; p[k] += 1.5) { this.finger(f, p); if (gap(o, this.len[1 + f * 3 + k], (this.rad[f][k] + this.rad[f][k + 1]) * 0.47) < r) break; } } out[f] = p; }
    out[0] = [-12, 7, -4, -18, 1]; return out; // the thumb lies along the switch
  }
  finger(f, p) { const B = this.bones, n = 1 + f * 3; if (!f) { E.set(-p[0] * R, p[3] * R, -p[4] * R, 'YZX'); B[n].quaternion.copy(this.rest[n]).multiply(q.setFromEuler(E)); } else { E.set(-p[0] * R, p[3] * R * (1 - clamp(p[0] / 90, 0, 1) * 0.8), 0, 'YXZ'); B[n].quaternion.copy(this.rest[n]).multiply(q.setFromEuler(E)); } for (const k of [1, 2]) { E.set(-p[k] * R, 0, 0); B[n + k].quaternion.copy(this.rest[n + k]).multiply(q.setFromEuler(E)); } }
  apply() { for (let f = 0; f < 5; f++) this.finger(f, this.pose[f]); const w = this.w.hold; this.off.quaternion.copy(FREE.q).slerp(this.grasp.q, w); this.off.position.copy(FREE.p).lerp(this.grasp.p, w); const F = this.bones[16]; E.set(mix(this.bend[0], -0.1, w), mix(this.bend[1], 0.62, w), 0); F.quaternion.copy(this.rest[16]).multiply(q.setFromEuler(E)); }

  /** m: { xr, cam, sway, bob, fear, strain, reach } describes what the rest of the body is doing. */
  update(h, dt, holding, point, m = {}) {
    this.root.visible = h.on; if (!h.on) return; this.t += dt; const T = this.t, W = this.w, fear = m.fear || 0, k = 1 - Math.exp(-dt * 13), go = (n, v, r = k) => { W[n] += (v - W[n]) * r; };
    this.grasp = m.xr ? this.held.vr : this.held.screen; go('hold', holding ? 1 : 0, 1); go('strain', m.strain ? 1 : 0); go('point', !holding && point && h.grip < 0.4 ? 1 : 0); go('fist', holding ? 0 : m.carry || max(h.grip, m.reach?.grip ? 1 : 0)); go('press', !holding && m.reach && !m.reach.grip ? 1 : 0);
    // ---- where the hand is: exactly on the controller in VR, on a loose arm on a screen ----
    this.kickV += (-this.kick * 260 - this.kickV * 19) * dt; this.kick += this.kickV * dt; this.pos.copy(h.pos); this.quat.copy(h.quat);
    if (!m.xr && m.cam) {
      a.copy(m.sway).multiplyScalar(-1); this.lagV.addScaledVector(b.copy(a).sub(this.lag), dt * 90).multiplyScalar(Math.exp(-dt * 11)); this.lag.addScaledVector(this.lagV, dt); const L = this.lag, B = m.bob, up = m.up ? 0.15 : 1, step = sin(B.d * 4.2 + (this.i ? 0 : PI)), run = clamp((B.v - 2.3) / 2, 0, 1);
      a.set(clamp(L.y * 0.032, -0.07, 0.07) + step * 0.006 * B.k * up, clamp(-L.x * 0.03, -0.06, 0.06) + (abs(step) * -0.014 + run * step * 0.026) * B.k * up + sin(T * 1.25 + this.i) * 0.0032 * (1 + fear), run * step * 0.035 * up + (this.i ? 0 : 0)); a.y -= run * 0.025 * up; this.pos.add(a.applyQuaternion(m.cam));
      E.set(clamp(-L.x * 0.16, -0.3, 0.3) + run * step * 0.16 * up, clamp(L.y * 0.2, -0.35, 0.35), clamp(L.y * 0.12, -0.2, 0.2) + step * 0.02 * B.k, 'YXZ'); this.quat.multiply(q.setFromEuler(E));
      // the free hand goes out to whatever you use
      const want = m.reach ? 1 : 0; this.reachK += (want - this.reachK) * (1 - Math.exp(-dt * (want ? 15 : 8))); if (m.reach) this.reachAt.copy(m.reach.at); if (this.reachK > 0.004) { const e = this.reachK * this.reachK * (3 - 2 * this.reachK); c.set(-this.s * 0.006, 0.031, m.reach?.grip ? -0.03 : -0.116).applyQuaternion(this.quat); b.copy(this.reachAt).sub(c).sub(this.pos); const d = b.length(), far = min(d, 0.62); this.pos.addScaledVector(b, (far / (d || 1)) * e); }
    }
    const tr = (0.0004 + fear * 0.0011 + W.strain * 0.004) * (m.xr ? 0.4 : 1); a.set(sin(T * 31 + this.i) + sin(T * 47.3), sin(T * 37.7 + 2) + sin(T * 23.1), sin(T * 41.9)).multiplyScalar(tr * 0.5); this.pos.add(a); if (this.kick) { a.set(0, this.kick * 0.012, this.kick * 0.034).applyQuaternion(this.quat); this.pos.add(a); this.quat.multiply(q.setFromAxisAngle(a.set(1, 0, 0), this.kick * 0.2)); }
    this.root.position.copy(this.pos); this.root.quaternion.copy(this.quat);
    // ---- fingers: each joint is a small spring, slower towards the little finger, dragged along by the hand's own movement ----
    a.copy(this.pos).sub(this.lastP); this.lastP.copy(this.pos); const jump = a.length() > 0.4; a.multiplyScalar(dt > 0 && !jump ? 1 / dt : 0); b.copy(a).sub(this.v).multiplyScalar(dt > 0 ? 0.02 / max(dt, 0.004) : 0); this.v.lerp(a, min(1, dt * 22)); b.applyQuaternion(q.copy(this.quat).invert()); const drag = clamp(-b.x * this.s * 26 + b.z * 9, -16, 16), breath = sin(T * 1.25 + this.i) * 1.6;
    for (let f = 0; f < 5; f++) {
      const P = this.pose[f], S = this.vel[f], n = this.want[f], loose = 1 - max(W.hold, W.fist, W.strain * 0.6);
      for (let j = 0; j < P.length; j++) { let v = POSE.relax[f][j]; v = mix(v, POSE.fist[f][j], W.fist); v = mix(v, POSE.press[f][j], W.press); v = mix(v, POSE.point[f][j], W.point); if (this.hold) v = mix(v, this.hold[f][j], W.hold); v = mix(v, POSE.strain[f][j], holding ? 0 : W.strain); n[j] = v; }
      if (f === 1 && !holding) { const g = h.trigger * (1 - W.point); n[0] = mix(n[0], 46, g); n[1] = mix(n[1], 74, g); n[2] = mix(n[2], 40, g); }
      if (!f && holding) { n[0] += h.trigger * 9; n[1] += h.trigger * 12; n[2] += h.trigger * 26; } if (holding && f) { const sq = max(h.trigger, W.strain, fear * 0.5) * 3; n[0] += sq; n[1] += sq; }
      if (f) { const id = sin(T * (0.7 + f * 0.13) + f * 1.9 + this.i * 2) * 2.4 + breath; n[0] += (id + drag) * loose; n[1] += (id * 1.3 + drag * 0.7) * loose; n[2] += drag * 0.4 * loose; if (W.strain > 0.02) { const z = sin(T * 23 + f * 2.1) * 7 * W.strain; n[0] += z; n[1] += z; } }
      const K = 330 - f * 28, C = 2 * Math.sqrt(K) * 0.74, sub = max(1, Math.ceil(dt / 0.012)), ds = dt / sub; for (let j = 0; j < P.length; j++) { const kk = K * (1 - (j > 2 ? 0 : j) * 0.13); for (let s = 0; s < sub; s++) { S[j] += ((n[j] - P[j]) * kk - S[j] * C) * ds; P[j] += S[j] * ds; } if (j < 3 && f) P[j] = clamp(P[j], j ? 0 : -25, 112); }
    }
    this.bend[0] = sin(T * 0.9) * 0.02 - W.point * 0.06; this.bend[1] = -W.point * 0.05; this.apply();
  }
  recoil(v = 1) { this.kickV += 17 * v; }
  /** Where the end of the index finger really is; used by the tests. */
  fingertip(out = new V3()) { const o = this.bones[6]; o.updateWorldMatrix(true, false); return out.set(0, 0, -this.len[6]).applyMatrix4(o.matrixWorld); }
  set corruption(v) { this.mat.uCor.value = clamp(v, 0, 1); }
  dispose() { this.root.removeFromParent(); this.mesh.material.dispose(); }
}

