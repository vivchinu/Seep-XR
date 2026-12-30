import * as THREE from 'three';

/** On a monitor the picture really goes to tape: smeared colour, soft lines, a noisy bottom edge. A headset skips this (it costs a full pass per eye). */
export class Tape {
  constructor(renderer, U) {
    this.r = renderer; this.size = new THREE.Vector2(); this.rt = new THREE.WebGLRenderTarget(4, 4, { samples: 4 }); this.scene = new THREE.Scene(); this.cam = new THREE.Camera();
    this.u = { src: { value: this.rt.texture }, px: { value: new THREE.Vector2() }, uTime: U.uTime, uG: U.uGlitch, uGT: U.uGlitchT, uBad: { value: 0 }, uCalm: { value: 0 } };
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: this.u, depthTest: false, depthWrite: false, vertexShader: 'varying vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }',
      fragmentShader: /* glsl */ `precision highp float; varying vec2 v; uniform sampler2D src; uniform vec2 px; uniform float uTime,uG,uGT,uBad,uCalm;
        float h(vec2 p){ vec3 q=fract(p.xyx*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
        const mat3 YIQ=mat3(.299,.596,.211,.587,-.274,-.523,.114,-.322,.312), RGB=mat3(1.,1.,1.,.956,-.272,-1.106,.621,-.647,1.703);
        void main(){
          float t=floor(uTime*30.), on=1.-uCalm*.75; vec2 c=v-.5; vec2 uv=.5+c*(1.+.05*dot(c,c)); float ln=floor(uv.y*480.);
          float jit=(h(vec2(ln,t))-.5)*.0009; float bp=fract(uTime*.043)*1.5-.25, band=smoothstep(.06,0.,abs(uv.y-bp))*(.12+.88*max(uBad,uG))*on; // the tracking band drifts up the picture
          jit+=band*(h(vec2(ln*.31,t))-.5)*.05+(uG>.02?step(1.-uG*.35,h(vec2(floor(uv.y*26.),floor(uGT*91.))))*(h(vec2(floor(uv.y*26.),uGT))-.5)*.16*on:0.);
          float hs=smoothstep(.02,.004,uv.y); jit+=hs*(.03+.03*h(vec2(ln,t+3.)))*on; uv.x+=jit; // heads switching along the bottom edge
          vec2 e=smoothstep(vec2(0.),vec2(.004),uv)*smoothstep(vec2(0.),vec2(.004),1.-uv);
          vec3 a=texture(src,uv).rgb; float Y=dot(a,vec3(.299,.587,.114)); float Yl=dot(texture(src,uv-vec2(px.x*2.2,0.)).rgb,vec3(.299,.587,.114)); Y+=(Y-Yl)*.32;
          vec2 ch=vec2(0.); float w=0.; for(int i=-2;i<=5;i++){ float k=1.-abs(float(i)-1.2)/5.5; vec3 s=texture(src,uv-vec2(float(i)*(.0016+.003*uG),0.)).rgb; ch+=(YIQ*s).yz*k; w+=k; } ch/=w; // colour lags behind and smears to the right
          vec3 o=RGB*vec3(Y,ch*1.08); float n=h(vec2(floor(v.x/px.x*.5)+t*7.,ln+t*3.)); o+=(n-.5)*(.05+.1*band)*(1.-.5*uCalm);
          float snow=step(1.-(band*.5+hs*.5)*on,h(vec2(floor(uv.x*150.+h(vec2(ln,t))*60.),ln+t*13.))); o=mix(o,vec3(.78,.76,.74),snow*.55); float dl=h(vec2(ln*.5,t*1.7)),dx=h(vec2(ln,t*2.3)); o+=step(.9985-.004*uG*on,dl)*smoothstep(.0,.004,uv.x-dx)*smoothstep(.12,.0,uv.x-dx)*.55*on;
          o*=.955+.045*sin(gl_FragCoord.y*2.0944); o=o*.985+vec3(.012,.008,.012); o*=1.-dot(c,c)*.36; gl_FragColor=vec4(o*e.x*e.y,1.);
        }` })); m.frustumCulled = false; this.scene.add(m);
  }
  render(scene, camera, bad, calm) {
    const { r, rt, size } = this; r.getDrawingBufferSize(size); if (rt.width !== size.x || rt.height !== size.y) { rt.setSize(size.x, size.y); this.u.px.value.set(1 / size.x, 1 / size.y); } this.u.uBad.value = bad; this.u.uCalm.value = calm ? 1 : 0;
    r.setRenderTarget(rt); r.clear(); r.render(scene, camera); r.setRenderTarget(null); r.render(this.scene, this.cam);
  }
}
