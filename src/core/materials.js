import * as THREE from 'three';
import { LIGHTING, NOISE, WEATHER, shared } from './gl.js';
import { L } from './textures.js';

/** The material for the level and every prop made with Builder. */
export function worldMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: shared(),
    vertexShader: /* glsl */ `
      attribute vec4 fx; attribute vec3 color; uniform float uTime,uBreath;
      varying vec3 vP,vN,vC; varying vec2 vUv; flat varying float vLayer; varying vec3 vFx;
      void main(){
        vec4 w=modelMatrix*vec4(position,1.); vN=normalize(mat3(modelMatrix)*normal);
        // when it hunts you, the walls breathe. Depends on position only, so corners never split open
        if(uBreath>.001 && fx.w>.5) { vec3 b=vec3(sin(w.z*1.3+w.y*2.1+uTime*3.1),.45*sin(w.x*1.1+w.z*1.7+uTime*2.3),sin(w.x*1.7+w.y*1.9+uTime*2.7)); w.xyz+=b*uBreath*.06*smoothstep(0.,.6,w.y); }
        vP=w.xyz; vUv=uv; vLayer=floor(fx.x+.5); vFx=vec3(fx.y/25.,fx.z/255.,fx.w/255.); vC=color*color*2.007;
        gl_Position=projectionMatrix*viewMatrix*w;
      }`,
    fragmentShader: /* glsl */ `
      ${LIGHTING}${WEATHER}
      uniform sampler2DArray uNrm;
      varying vec3 vP,vN,vC; varying vec2 vUv; flat varying float vLayer; varying vec3 vFx;
      void main(){
        vec3 N=normalize(vN), G=N, V=normalize(cameraPosition-vP); vec2 uv=tearUV(vUv);
        vec4 a=texture(uAlb,vec3(uv,vLayer)); vec3 alb=a.rgb*a.rgb*vC; float rough=a.a;
        vec3 T=abs(N.y)>.7?vec3(1,0,0):normalize(cross(vec3(0,1,0),N)), B=cross(N,T);
        vec4 nt=texture(uNrm,vec3(uv,vLayer)); vec2 nd=nt.xy*2.-1.;
        if(uDetail>.75 && distance(cameraPosition,vP)<3.){ vec2 m=vUv*vec2(3.7,3.3); float m0=texture(uGrime,m).a; nd+=vec2(m0-texture(uGrime,m+vec2(.003,0.)).a,m0-texture(uGrime,m+vec2(0.,.003)).a)*2.6*smoothstep(3.,1.,distance(cameraPosition,vP)); } // grain you only see up close
        float wet=vFx.y, cov=0.; vec4 oc=occAt(vP,G); float ao=occlude(vP,G,oc);
        if(vFx.z>.5) weather(vP,G,vLayer,oc,alb,rough,wet,nd);
        if(vFx.z>.5){
          float g=texture(uGoo,(vP.xz+N.xz*.35)/WORLD).r; float up=N.y<-.5?1.1:vP.y;
          if(g>.01){
            vec2 gp=abs(G.y)>.6?vP.xz:vec2(dot(vP,T),vP.y*.31-uTime*.02); float gn=texture(uGrime,gp*.19+.31).r*.62+texture(uGrime,gp*.71).r*.26; // it creeps downwards
            cov=smoothstep(0.,.07,g*1.75-up*.34-gn);
            float edge=smoothstep(.0,.5,cov)*(1.-smoothstep(.5,1.,cov));
            vec2 gnrm=texture(uNrm,vec3(gp*.55+vec2(0.,uTime*.012),${L.GOO}.)).xy*3.4-1.7;
            nd=mix(nd,gnrm-edge*.5,cov); alb=mix(alb,vec3(.016,.0008,.0012),cov); rough=mix(rough,.1,cov); wet=max(wet,cov*.9);
          }
        }
        N=normalize(N+(T*nd.x+B*nd.y));
        vec4 li=lightAt(vP,G); vec3 L=lampDir(vP,G), base=li.rgb*ao; float nl=max(dot(N,L),0.), one=1.-li.a, cav=.62+.55*nt.z;
        vec3 c=alb*base*(li.a+one*1.75*nl)*cav;
        c+=(1.-cov)*base*one*nl*min(ggx(max(dot(N,normalize(L+V)),0.),max(rough*rough,.14)),3.)*mix(.035,.09,wet)*cav; // the sheen of the nearest lamp
        if(wet>.02){ vec3 R=reflect(-V,N); float f=.05+.95*pow(1.-max(dot(N,V),0.),4.); c+=wet*f*(lampReflect(vP,R,rough)+base*.22*(1.-rough)*mix(.25,1.,smoothstep(-.4,.5,R.y))); }
        c+=flashlight(vP,N,V,alb*mix(1.,ao,.55)*cav,rough,mix(.04,.3,wet))+pointLights(vP,N,alb);
        c+=vC*a.rgb*vFx.x*(vLayer==${L.LAMP}.||vLayer==${L.SCREEN}.?gainAt(vP.xz):vec3(1.));
        gl_FragColor=finish(c,vP);
      }`,
  });
}

const DUMMY = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); DUMMY.needsUpdate = true;
const FLAT = new THREE.DataTexture(new Uint8Array([128, 128, 255, 255]), 1, 1); FLAT.needsUpdate = true;
const BLACK = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); BLACK.needsUpdate = true;

/** Converts a loaded glTF material into one lit by the game's light volume. Works with skinning. */
export function creatureMaterial(src, o = {}) {
  const m = new THREE.ShaderMaterial({
    uniforms: shared({
      map: { value: src.map || DUMMY }, nmap: { value: src.normalMap || FLAT }, emap: { value: src.emissiveMap || (src.emissive && src.emissive.getHex() ? DUMMY : BLACK) },
      uTint: { value: new THREE.Color(...(o.tint || [1, 1, 1])).multiply(src.color || new THREE.Color(1, 1, 1)) },
      uEm: { value: new THREE.Color(...(o.emissive || [1, 1, 1])).multiply(src.emissive || new THREE.Color(0, 0, 0)).multiplyScalar(o.em ?? 1) },
      uRough: { value: o.rough ?? 0.55 }, uSpec: { value: o.spec ?? 0.12 }, uGooed: { value: o.goo ?? 0 }, uCut: { value: src.alphaTest || (src.transparent ? 0.4 : 0) }, uAmb: { value: o.amb ?? 0 }, uFront: { value: 0 },
    }),
    vertexShader: /* glsl */ `
      #include <common>
      #include <skinning_pars_vertex>
      varying vec3 vP,vN; varying vec2 vUv; uniform float uGlitch,uGlitchT,uFront;
      void main(){
        vec3 objectNormal=normal;
        #include <skinbase_vertex>
        #include <skinnormal_vertex>
        #include <begin_vertex>
        #include <skinning_vertex>
        vec4 w=modelMatrix*vec4(transformed,1.); vN=normalize(mat3(modelMatrix)*objectNormal);
        w.xyz+=vN*sin(floor(w.y*14.)*3.+uGlitchT*40.)*uGlitch*.05;
        vP=w.xyz; vUv=uv; gl_Position=projectionMatrix*viewMatrix*w; if(uFront>.5) gl_Position.z=gl_Position.z*.01-gl_Position.w*.99; // the thing that kills you is never hidden by a wall
      }`,
    fragmentShader: /* glsl */ `
      ${LIGHTING}
      uniform sampler2D map,nmap,emap; uniform vec3 uTint,uEm; uniform float uRough,uSpec,uGooed,uCut,uAmb;
      varying vec3 vP,vN; varying vec2 vUv;
      void main(){
        vec4 a=texture(map,vUv); if(a.a<uCut) discard; vec3 alb=pow(a.rgb,vec3(2.2))*uTint;
        vec3 G=normalize(vN)*(gl_FrontFacing?1.:-1.), V=normalize(cameraPosition-vP);
        vec3 q0=dFdx(vP),q1=dFdy(vP); vec2 s0=dFdx(vUv),s1=dFdy(vUv); vec3 T=normalize(q0*s1.y-q1*s0.y+1e-6),B=normalize(cross(G,T));
        vec3 nt=texture(nmap,vUv).xyz*2.-1.; vec3 N=normalize(T*nt.x+B*nt.y*sign(dot(cross(q0,q1),G))+G*max(nt.z,.3)); float rough=uRough;
        if(uGooed>.01){ float g=smoothstep(.62-uGooed*.5,.7-uGooed*.5,vnoise(vP*vec3(5.,2.,5.)+vec3(0,uTime*.12,0))); alb=mix(alb,vec3(.014,.001,.0015),g); rough=mix(rough,.1,g); }
        vec3 base=roomLight(vP,G,N)+uAmb;
        float rim=pow(1.-max(dot(N,V),0.),3.);
        vec3 c=alb*base+base*rim*uSpec*1.6+lampReflect(vP,reflect(-V,N),rough)*uSpec*(1.-rough);
        c+=flashlight(vP,N,V,alb,rough,uSpec)+pointLights(vP,N,alb)+pow(texture(emap,vUv).rgb,vec3(2.2))*uEm;
        gl_FragColor=finish(c,vP);
      }`,
    side: src.side ?? THREE.FrontSide,
  });
  return m;
}

/** Canvas-textured quads (signs, scribbles, wrist screen): emissive plus world light. */
export function signMaterial(texture, o = {}) {
  return new THREE.ShaderMaterial({
    uniforms: shared({ map: { value: texture }, uEmit: { value: o.emit ?? 0 } }),
    vertexShader: `attribute float glow; varying vec3 vP,vN; varying vec2 vUv; varying float vG; void main(){ vec4 w=modelMatrix*vec4(position,1.); vP=w.xyz; vN=normalize(mat3(modelMatrix)*normal); vUv=uv; vG=glow; gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: /* glsl */ `${LIGHTING}
      uniform sampler2D map; uniform float uEmit; varying vec3 vP,vN; varying vec2 vUv; varying float vG;
      void main(){ vec4 a=texture(map,tearUV(vUv)); if(a.a<.02) discard; vec3 alb=pow(a.rgb,vec3(2.2)); vec3 N=normalize(vN),V=normalize(cameraPosition-vP);
        // vG<0: ghost paint, visible only inside the flashlight beam
        vec3 fl=flashlight(vP,N,V,alb,.8,.02); if(vG<-.5){ float k=clamp(dot(fl,vec3(3.)),0.,1.); vec4 q=finish(alb*2.2*k,vP); gl_FragColor=vec4(q.rgb,a.a*k); return; }
        vec3 c=alb*bakedLight(vP,N)+fl+pointLights(vP,N,alb)+alb*(uEmit+vG)*(uEmit>0.?vec3(1.):gainAt(vP.xz)); gl_FragColor=vec4(finish(c,vP).rgb,a.a); }`,
    transparent: !o.opaque, depthWrite: !!o.opaque, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });
}

/** Black water for the drain: ripples, lamp reflections, something moving underneath. */
export function waterMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: shared({ uWake: { value: new THREE.Vector4(0, 0, 0, 0) } }),
    vertexShader: `varying vec3 vP; void main(){ vec4 w=modelMatrix*vec4(position,1.); vP=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: /* glsl */ `${LIGHTING}
      varying vec3 vP; uniform vec4 uWake;
      float ht(vec2 p){ float d=length(p-uWake.xy); return vnoise(vec3(p*1.7,uTime*.35))*.7+vnoise(vec3(p*5.+uTime*.2,uTime*.6))*.22+sin(d*16.-uTime*9.)*.12*uWake.z*exp(-d*1.1); }
      void main(){ vec2 p=vP.xz; float h=ht(p); vec3 N=normalize(vec3((h-ht(p+vec2(.05,0)))*1.6,1.,(h-ht(p+vec2(0,.05)))*1.6)); vec3 V=normalize(cameraPosition-vP);
        vec3 base=bakedLight(vP,vec3(0,1,0)); float f=.04+.96*pow(1.-max(dot(N,V),0.),4.); vec3 alb=mix(vec3(.012,.004,.004),vec3(.05,.012,.006),h);
        vec3 c=alb*base+f*(lampReflect(vP,reflect(-V,N),.12)*1.4+base*.25)+flashlight(vP,N,V,alb,.12,.12)+pointLights(vP,N,alb); gl_FragColor=finish(c,vP); }`,
  });
}
export { NOISE };
