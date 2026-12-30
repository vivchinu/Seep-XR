import * as THREE from 'three';
import { LIGHTING, WEATHER, shared } from '../core/gl.js';
import { SIZE } from '../core/textures.js';

const { PI } = Math;
// the level's walls breathe during a hunt; whatever grows out of them has to move along
const BREATH = `uniform float uBreath,uTime; vec3 breathe(vec3 w){ return w+vec3(sin(w.z*1.3+w.y*2.1+uTime*3.1),.45*sin(w.x*1.1+w.z*1.7+uTime*2.3),sin(w.x*1.7+w.y*1.9+uTime*2.7))*uBreath*.06*smoothstep(0.,.6,w.y); }`;

class Batch { // one instanced draw call, refilled every frame with whatever is awake
  constructor(scene, geo, mat, cap, attrs) {
    this.cap = cap; this.n = 0; this.a = {}; for (const [k, s] of Object.entries(attrs)) { const at = new THREE.InstancedBufferAttribute(new Float32Array(cap * s), s); at.setUsage(THREE.DynamicDrawUsage); geo.setAttribute(k, at); this.a[k] = at; }
    geo.instanceCount = 0; this.geo = geo; this.mesh = new THREE.Mesh(geo, mat); this.mesh.frustumCulled = false; scene.add(this.mesh);
  }
  begin() { this.n = 0; }
  put(v) { if (this.n >= this.cap) return; for (const k in v) this.a[k].array.set(v[k], this.n * this.a[k].itemSize); this.n++; }
  end() { this.geo.instanceCount = this.n; this.mesh.visible = this.n > 0; if (this.n) for (const k in this.a) { const at = this.a[k]; at.clearUpdateRanges(); at.addUpdateRange(0, this.n * at.itemSize); at.needsUpdate = true; } }
}

/**
 * Eyes whose lids are the wall itself. One small mesh holds every part: 0 eyeball, 1 lids, 3 the swelling around it,
 * 4 the nerve it hangs on, 5 the raw socket. Without an eyeball the same mesh is the wound an arm comes out of.
 */
export class EyeSkin extends Batch {
  constructor(scene, cap = 130) {
    const P = [], T = [], I = [], grid = (part, nu, nv, f) => { const b = P.length / 3; for (let v = 0; v <= nv; v++) for (let u = 0; u <= nu; u++) { P.push(...f(u / nu, v / nv)); T.push(part); } for (let v = 0; v < nv; v++) for (let u = 0; u < nu; u++) { const a = b + v * (nu + 1) + u, c = a + nu + 1; I.push(a, a + 1, c + 1, a, c + 1, c); } };
    grid(5, 12, 1, (u, v) => [u * 2 * PI, v, 0]); grid(4, 7, 6, (u, v) => [u * 2 * PI, v, 0]); grid(0, 16, 9, (u, v) => { const a = u * 2 * PI, b = v * PI; return [Math.sin(b) * Math.cos(a), Math.sin(b) * Math.sin(a), Math.cos(b)]; });
    for (const s of [1, -1]) grid(1, 12, 5, (u, v) => [(u - 0.5) * PI, v, s]); grid(3, 22, 3, (u, v) => [u * 2 * PI, v, 0]);
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('part', new THREE.Float32BufferAttribute(T, 1)); g.setIndex(I);
    const m = new THREE.ShaderMaterial({
      uniforms: shared(), side: THREE.DoubleSide, transparent: true,
      vertexShader: /* glsl */ `
        attribute float part; attribute vec4 iPos,iNrm,iGaze,iLid,iOut; attribute vec3 iTint; ${BREATH}
        varying vec3 vP,vN,vD; varying vec3 vK; flat varying vec4 vG,vS; flat varying vec3 vT,vW,vGw;
        void main(){
          float R=iPos.w,e=iLid.x,o=iLid.y,seed=iLid.w; vec3 nW=vec3(iNrm.x,0.,iNrm.y),xW=vec3(iNrm.y,0.,-iNrm.x); float cr=cos(iNrm.z),sr=sin(iNrm.z); vec3 ax=xW*cr+vec3(0,sr,0),ay=vec3(0,cr,0)-xW*sr;
          float zc=mix(-1.35,.24,e)*R, hole=iOut.w, far=length(iOut.xyz); vec3 c0=vec3(0,0,zc),c=c0+iOut.xyz,q=c0,n=vec3(0,0,1),g=iGaze.xyz; vD=vec3(0,0,1); vK=vec3(0.,part,0.);
          if(part<.5){ vec3 d=position; q=hole>.5?vec3(0,0,-R):c+d*R*(1.+.075*smoothstep(.84,.97,dot(d,g))); n=d; vD=d; }
          else if(part<1.5){ // orange-peel lids that meet at both corners
            float th=position.x,k=position.y,s=position.z,rag=sin(th*7.+seed)*.03+sin(th*17.+seed*3.)*.018;
            float edge=s>0.?-.12+o*.88+g.y*.3*min(o,1.)*(1.-hole)+rag:-.12-o*.56+g.y*.24*min(o,1.)*(1.-hole)+rag; float ph=mix(1.5708*s,edge,k); float Rl=R*(1.13+.07*smoothstep(.7,1.,k));
            n=vec3(sin(th),cos(th)*sin(ph),cos(th)*cos(ph)); float fl=pow(1.-clamp(n.z,0.,1.),2.6); q=c0+n*Rl*vec3(1.+.42*fl,1.+.42*fl,1.); n=normalize(mix(n,vec3(n.xy*.45,1.),fl*.85)); vK=vec3(k,1.,s); } // the rim runs out into the wall
          else if(part<3.5){ float a=position.x,k=position.y; float w=1.+.12*sin(a*3.+seed)+.07*sin(a*7.+seed*2.); float r=R*mix(1.58,2.9*w,k); float up=1.-smoothstep(0.,1.,k); float wr=sin(a*11.+seed)*.05*R*k*(1.-k)*4.*e;
            q=vec3(cos(a)*r,sin(a)*r,max(zc,0.)*up+wr*up-.004*k); n=normalize(vec3(cos(a),sin(a),0.)*(1.-k)*k*2.+vec3(0,0,1)); vK=vec3(k,3.,a); }
          else if(part<4.5){ float a=position.x,k=position.y; vec3 A=c0-vec3(0,0,R*.6),B=c0+vec3(0,0,far*.75),C=c-normalize(iOut.xyz+vec3(0,0,1e-4))*R*.75; vec3 m=mix(mix(A,B,k),mix(B,C,k),k); float r=R*(.3+.09*sin(k*23.-uTime*5.+seed))*step(.02,far)*(1.-hole); n=vec3(cos(a),sin(a),.0); q=m+n*r; vK=vec3(k,4.,a); }
          else { q=c0*step(0.,zc)+vec3(cos(position.x),sin(position.x),0.)*R*1.56*position.y+vec3(0,0,mix(-R,.012,e)-max(zc,0.)); vK=vec3(position.y,5.,position.x); }
          vec3 w=breathe(iPos.xyz)+ax*q.x+ay*q.y+nW*q.z; vN=ax*n.x+ay*n.y+nW*n.z; vP=w; vG=iGaze; vS=vec4(iLid.yzw,iNrm.w); vT=iTint; vW=nW; vGw=ax*g.x+ay*g.y+nW*g.z; gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);
        }`,
      fragmentShader: /* glsl */ `${LIGHTING}${WEATHER}
        varying vec3 vP,vN,vD; varying vec3 vK; flat varying vec4 vG,vS; flat varying vec3 vT,vW,vGw;
        const float SZ[${SIZE.length}]=float[${SIZE.length}](${SIZE.map((s) => s.toFixed(2)).join(',')});
        float ridge(vec3 p){ return 1.-abs(vnoise(p)*2.-1.); }
        void main(){
          vec3 V=normalize(cameraPosition-vP),N=normalize(vN); float seed=vS.z; int L=int(vS.w+.5); vec3 alb; float rough,spec,a=1.,live=1.; vec3 glow=vec3(0.);
          if(vK.y<.5){
            vec3 d=normalize(vD),g=vG.xyz; float ca=clamp(dot(d,g),-1.,1.),an=acos(ca); vec3 T=normalize(cross(vec3(0.,1.,.01),g)),B=cross(g,T); float pa=atan(dot(d,B),dot(d,T));
            float iris=.56,pup=mix(.09,.4,vG.w)*(1.+.05*sin(uTime*7.+seed)); float fib=vnoise(vec3(cos(pa)*8.,sin(pa)*8.,an*5.+seed))*.6+vnoise(vec3(cos(pa)*23.,sin(pa)*23.,an*3.))*.5;
            float k=fract(seed*.731); vec3 ic=k<.4?vec3(.62,.42,.05):k<.7?vec3(.42,.55,.58):vec3(.6,.05,.02);
            vec3 w=mix(vec3(.6,.5,.38),vec3(.5,.11,.07),clamp(vS.y*.7+smoothstep(.75,1.7,an)*.8+(vnoise(d*3.+seed)-.45)*.5,0.,1.));
            float v1=ridge(d*4.5+seed),v2=ridge(d*11.+seed*2.); float vein=smoothstep(.93-.05*vS.y,1.,v1)*smoothstep(.6,1.2,an)+smoothstep(.9-.06*vS.y,1.,v2)*smoothstep(.75,1.7,an)*.7; w=mix(w,vec3(.42,.012,.012),clamp(vein,0.,1.));
            vec3 ir=ic*(.22+1.05*fib)*smoothstep(iris+.01,iris-.16,an); float ii=smoothstep(iris+.03,iris-.03,an),pp=smoothstep(pup+.035,pup-.02,an); alb=mix(w,ir,ii)*(1.-pp*.985);
            float lid=smoothstep(-.25,.6,d.z)*(.45+.55*smoothstep(.95,.25,abs(d.y+.1))); alb*=lid; rough=.09; spec=.42;
            // the camera's own trick: a pupil that looks straight back at the light shines red
            vec3 f=flashlight(vP,normalize(uFlPos-vP),V,vec3(1.),1.,0.); glow=vec3(1.,.2,.05)*min(f.r,3.)*smoothstep(.8,.99,dot(normalize(vGw),V))*(pp*1.5+ii*.12)*smoothstep(1.2,3.6,distance(cameraPosition,vP))+alb*.075*vG.w;
          } else {
            if(dot(N,V)<0.) N=-N; vec2 uv=(abs(vW.z)>.5?vP.xy:vP.zy)/SZ[L]; vec4 t=texture(uAlb,vec3(uv,float(L))); vec3 wall=t.rgb*t.rgb*vT; float wr=t.a,ww=0.; vec2 wn=vec2(0.); weather(vP,vW,float(L),occAt(vP,vW),wall,wr,ww,wn);
            float n1=vnoise(vP*46.+seed),n2=vnoise(vP*17.+seed*2.); vec3 meat=mix(vec3(.21,.018,.016),vec3(.46,.1,.075),n1)*(.55+.7*n2); float m;
            if(vK.y<1.5){ m=smoothstep(.42,.9,vK.x+(n2-.5)*.3); wall*=mix(vec3(1.),vec3(.55,.3,.28),smoothstep(0.,.7,vK.x)); N=normalize(N+vec3(n1-.5,n2-.5,n1-.5)*.5*m); }
            else if(vK.y<3.5){ float vv=smoothstep(.8,1.,ridge(vec3(cos(vK.z)*3.2,sin(vK.z)*3.2,vK.x*1.3+seed)))*(1.-vK.x); m=.12*(1.-vK.x); wall*=mix(vec3(.55,.3,.28),vec3(1.),smoothstep(0.,.75,vK.x)); wall=mix(wall,vec3(.1,.008,.012),vv*.75); a=1.-smoothstep(.5,1.,vK.x); if(a<.02) discard; }
            else if(vK.y<4.5){ m=1.; meat*=1.2; N=normalize(N+vec3(0.,sin(vK.x*60.+seed)*.3,0.)); }
            else { m=1.; meat*=.1*vK.x; }
            alb=mix(wall,meat,m); live=smoothstep(.1,.5,m); rough=mix(max(t.a,.4),.16,m); spec=mix(.04,.3,m); if(vK.y>4.5){ rough=.9; spec=0.; live=0.; }
          }
          vec3 base=bakedLight(vP,vW); float rim=pow(1.-max(dot(N,V),0.),3.);
          vec3 c=alb*base*(.62+.38*max(dot(N,vW),N.y))+(base*rim*.5+lampReflect(vP,reflect(-V,N),rough)*.55)*spec*live+flashlight(vP,N,V,alb,rough,spec)+pointLights(vP,N,alb)+glow;
          vec4 q=finish(c,vP); gl_FragColor=vec4(q.rgb,a);
        }`,
    });
    super(scene, g, m, cap, { iPos: 4, iNrm: 4, iGaze: 4, iLid: 4, iOut: 4, iTint: 3 }); this.mesh.renderOrder = 1;
  }
}

// for every pose, the others sorted by how little the hand has to travel to reach them
function near(D, V, K) {
  const gap = (a, b) => { let s = 0, n = 0; for (let v = 0; v < V; v += 3) { const i = (a * 3 * V + v) * 4, j = (b * 3 * V + v) * 4; if (D[i + 1] < 0.55) continue; s += (D[i] - D[j]) ** 2 + (D[i + 1] - D[j + 1]) ** 2 + (D[i + 2] - D[j + 2]) ** 2; n++; } return s / (n || 1); };
  return Array.from({ length: K }, (_, a) => Array.from({ length: K }, (_, b) => b).filter((b) => b !== a).sort((x, y) => gap(a, x) - gap(a, y)));
}

/** Arms that blend between the poses of the "Hand monster" model, bend, claw and slide out of the wall. */
export class ArmSkin extends Batch {
  constructor(scene, asset, cap = 44) {
    const nodes = []; asset.scene.traverse((o) => { if (o.isMesh) nodes.push(o); }); nodes.sort((a, b) => +a.name.slice(4) - +b.name.slice(4)); const first = nodes[0].geometry, V = first.attributes.position.count, K = nodes.length, D = new Float32Array(V * K * 3 * 4);
    nodes.forEach((o, k) => { const { position: p, normal: n, uv } = o.geometry.attributes; for (let v = 0; v < V; v++) { D.set([p.getX(v), p.getY(v), p.getZ(v), 0], (k * 3 * V + v) * 4); D.set([n.getX(v), n.getY(v), n.getZ(v), 0], ((k * 3 + 1) * V + v) * 4); D.set([uv.getX(v), uv.getY(v), 0, 0], ((k * 3 + 2) * V + v) * 4); } });
    const tex = new THREE.DataTexture(D, V, K * 3, THREE.RGBAFormat, THREE.FloatType); tex.needsUpdate = true; const src = nodes[0].material.uniforms;
    const g = new THREE.InstancedBufferGeometry(); g.setIndex(first.index.clone()); g.setAttribute('position', first.attributes.position.clone());
    const m = new THREE.ShaderMaterial({
      uniforms: shared({ uPose: { value: tex }, skinMap: { value: src.map.value }, nmap: { value: src.nmap.value } }), side: THREE.DoubleSide,
      vertexShader: /* glsl */ `
        uniform highp sampler2D uPose; attribute vec4 iPos,iQuat,iPose,iLook,iBend; ${BREATH} uniform float uGlitch,uGlitchT;
        varying vec3 vP,vN; varying vec2 vUv; varying float vY,vD; flat varying float vSeed,vHurt;
        vec4 at(float k,int r){ return texelFetch(uPose,ivec2(gl_VertexID,int(k+.5)*3+r),0); } vec3 turn(vec4 q,vec3 v){ return v+2.*cross(q.xyz,cross(q.xyz,v)+q.w*v); }
        void main(){
          float seed=iLook.z,y0=clamp(at(iPose.x,0).y,0.,1.),t=clamp(iPose.z*1.5-y0*.5,0.,1.); t=t*t*(3.-2.*t); vec3 p=mix(at(iPose.x,0).xyz,at(iPose.y,0).xyz,t),n=normalize(mix(at(iPose.x,1).xyz,at(iPose.y,1).xyz,t)); vUv=at(iPose.w,2).xy; float y=clamp(p.y,0.,1.1); vY=y;
          p.xz+=iBend.xy*y*y+vec2(sin(uTime*2.3+seed+y*4.),cos(uTime*1.9+seed*2.+y*5.))*.022*y; float tipk=smoothstep(.72,1.,y); p.xz+=tipk*.014*vec2(sin(uTime*11.+p.x*34.+seed),cos(uTime*9.+p.z*31.+seed)); p.y-=(1.-iLook.x)*1.1; p+=n*.004*sin(y*40.-uTime*6.+seed); // something moves under the skin
          vec3 nW=vec3(iBend.z,0.,iBend.w),b=iLook.w>.5?iPos.xyz:breathe(iPos.xyz),w=turn(iQuat,p*iPos.w); vD=iLook.w>.5?1.:dot(w,nW); vec3 N=turn(iQuat,n); w+=b; w+=N*sin(floor(w.y*14.)*3.+uGlitchT*40.)*uGlitch*.035;
          vP=w; vN=N; vSeed=seed; vHurt=iLook.y; gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); if(iLook.w>.5) gl_Position.z=gl_Position.z*.01-gl_Position.w*.99;
        }`,
      fragmentShader: /* glsl */ `${LIGHTING}
        uniform sampler2D skinMap,nmap; varying vec3 vP,vN; varying vec2 vUv; varying float vY,vD; flat varying float vSeed,vHurt;
        void main(){
          if(vD<-.03) discard; vec3 V=normalize(cameraPosition-vP),G=normalize(vN); if(dot(G,V)<0.) G=-G;
          float lum=smoothstep(.015,.42,dot(texture(skinMap,vUv).rgb,vec3(.34))); vec3 q0=dFdx(vP),q1=dFdy(vP); vec2 s0=dFdx(vUv),s1=dFdy(vUv); vec3 T=normalize(q0*s1.y-q1*s0.y+1e-6),B=normalize(cross(G,T)); vec3 nt=texture(nmap,vUv).xyz*2.-1.; vec3 N=normalize(T*nt.x*1.5+B*nt.y*1.5*sign(dot(cross(q0,q1),G))+G*max(nt.z,.3));
          float bl=vnoise(vP*9.+vSeed),k=fract(vSeed*.37); vec3 skin=mix(vec3(.62,.45,.37),vec3(.52,.5,.43),k)*(.16+1.15*lum); skin=mix(skin,skin*vec3(.55,.32,.42),smoothstep(.45,.75,bl)*.7); skin=mix(skin,vec3(.03,.006,.008),smoothstep(.93,1.05,vY)*.75); // black fingertips
          float gn=vnoise(vP*vec3(11.,4.,11.)+vec3(vSeed,uTime*.1,0.))*.65+vnoise(vP*31.)*.35,goo=smoothstep(.02,.12,.5-vY*.85-gn*.5+smoothstep(.66,.84,gn)*.34); float rough=mix(.5,.1,goo),spec=mix(.07,.3,goo); skin=mix(skin,vec3(.016,.001,.0015),goo); N=normalize(mix(N,G,goo*.6));
          skin=mix(skin,vec3(.5,.05,.03),vHurt*.45*(1.-goo)); vec3 base=bakedLight(vP,G); float rim=pow(1.-max(dot(N,V),0.),3.);
          vec3 c=skin*(base*1.55+.004)*(.6+.4*max(N.y,0.))+base*rim*spec*1.4+lampReflect(vP,reflect(-V,N),rough)*spec*(1.-rough)+flashlight(vP,N,V,skin,rough,spec)+pointLights(vP,N,skin); gl_FragColor=finish(c,vP);
        }`,
    });
    super(scene, g, m, cap, { iPos: 4, iQuat: 4, iPose: 4, iLook: 4, iBend: 4 }); this.tex = tex; this.next = near(D, V, K); this.palms = nodes.map((o) => new THREE.Vector3(...(o.userData.palm || o.parent.userData.palm)));
  }
}
