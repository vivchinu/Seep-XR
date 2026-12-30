import * as THREE from 'three';
import { LIGHTING, NOISE, shared, U } from '../core/gl.js';

// The monster is not a mesh with bones. It is a list of capsules melted together by a smooth
// union, and the GPU wraps a skin around whatever shape they currently make. Moving the capsules
// is all it takes to pour a person into a puddle, or pull three people out of one.
export const PRIMS = 44;
export const ID = {
  PELVIS: 0, BELLY: 1, CHEST: 2, SHOULDERS: 3, NECK: 4, SKULL: 5, JAW: 6, NOSE: 7,
  UARM: 8, FARM: 10, PALM: 12, FINGER: 14, THIGH: 22, SHIN: 24, FOOT: 26, EXTRA: 28, TIP: 32, THUMB: 40, // finger ends, then two pieces of thumb per hand
};
// rings around, rings along, cap rings, clothing region (0 skin, 1 shirt, 2 trousers, 3 shoes, 4 goo)
const DETAIL = [];
const set = (i, seg, len, cap, reg) => { DETAIL[i] = [seg, len, cap, reg]; };
set(0, 18, 4, 5, 2); set(1, 18, 6, 4, 1); set(2, 20, 7, 5, 1); set(3, 16, 10, 4, 1); set(4, 12, 4, 3, 0); set(5, 40, 3, 15, 0); set(6, 18, 3, 6, 0); set(7, 10, 2, 4, 0);
for (let s = 0; s < 2; s++) {
  set(8 + s, 12, 8, 4, 1); set(10 + s, 12, 8, 4, 1); set(12 + s, 10, 3, 3, 0); for (let f = 0; f < 4; f++) { set(14 + s * 4 + f, 7, 2, 2, 0); set(32 + s * 4 + f, 7, 3, 2, 0); } set(40 + s * 2, 7, 2, 2, 0); set(41 + s * 2, 7, 3, 2, 0);
  set(22 + s, 14, 8, 4, 2); set(24 + s, 12, 8, 4, 2); set(26 + s, 10, 3, 3, 3);
}
for (let k = 28; k < 32; k++) set(k, 9, 9, 3, 4);
// the first body can also wear a veil: ten more strips that hang from the head
export const VEIL = PRIMS, STRIPS = 10, VEILED = [...DETAIL, ...Array.from({ length: STRIPS }, () => [9, 9, 3, 5])];

const geoCache = new Map();
function skinGeometry(DETAIL) {
  if (geoCache.has(DETAIL)) return geoCache.get(DETAIL);
  let sharedGeo;
  const dir = [], par = [], ix = [];
  DETAIL.forEach(([seg, len, cap, reg], prim) => {
    const rows = []; // [t along the capsule, latitude]
    for (let k = 0; k <= cap; k++) rows.push([0, -Math.PI / 2 + (k / cap) * (Math.PI / 2)]);
    for (let k = 1; k <= len; k++) rows.push([k / len, 0]);
    for (let k = 1; k <= cap; k++) rows.push([1, (k / cap) * (Math.PI / 2)]);
    const base = par.length / 3;
    rows.forEach(([t, lat]) => { for (let q = 0; q <= seg; q++) { const a = (q / seg) * Math.PI * 2; dir.push(Math.cos(a) * Math.cos(lat), Math.sin(lat), Math.sin(a) * Math.cos(lat)); par.push(prim, t, reg); } });
    for (let r = 0; r < rows.length - 1; r++) for (let q = 0; q < seg; q++) { const a = base + r * (seg + 1) + q, b = a + seg + 1; ix.push(a, b, a + 1, a + 1, b, b + 1); }
  });
  sharedGeo = new THREE.BufferGeometry();
  sharedGeo.setAttribute('position', new THREE.Float32BufferAttribute(dir, 3)); sharedGeo.setAttribute('par', new THREE.Float32BufferAttribute(par, 3)); sharedGeo.setIndex(ix);
  geoCache.set(DETAIL, sharedGeo); return sharedGeo;
}

export class GooSkin {
  constructor(o = {}) {
    const detail = o.detail || DETAIL, count = detail.length;
    this.a = Array.from({ length: count }, () => new THREE.Vector4(0, -20, 0, 0.01));
    this.b = Array.from({ length: count }, () => new THREE.Vector4(0, -20, 0, 0.01));
    this.uniforms = shared({
      uA: { value: this.a }, uB: { value: this.b }, uK: { value: 0.03 }, uRipple: { value: 0.02 }, uDrip: { value: 0.5 },
      uHead: { value: new THREE.Vector4(0, -20, 0, 0.1) }, uHeadF: { value: new THREE.Vector3(0, 0, 1) }, uHeadU: { value: new THREE.Vector3(0, 1, 0) },
      uMouth: { value: 0 }, uEyes: { value: 1 }, uDisguise: { value: 0 }, uSeed: { value: o.seed ?? 0 }, uHit: { value: 0 }, uGown: { value: 0 }, uVeil: { value: 0 }, uIce: { value: 0 }, uCrack: { value: 0 }, uBurn: { value: 0 }, uHeart: { value: new THREE.Vector4(0, -20, 0, 0) }, uAxis: { value: new THREE.Vector3() }, uFloor: { value: 1 }, uFront: { value: 0 },
      uShirt: { value: new THREE.Color(...(o.shirt || [0.5, 0.36, 0.05])) }, uPants: { value: new THREE.Color(...(o.pants || [0.42, 0.3, 0.05])) }, uSkin: { value: new THREE.Color(...(o.skin || [0.42, 0.26, 0.19])) },
    });
    const mat = new THREE.ShaderMaterial({ defines: { NP: count }, uniforms: this.uniforms, vertexShader: VERT, fragmentShader: FRAG });
    this.mesh = new THREE.Mesh(skinGeometry(detail), mat); this.mesh.frustumCulled = false; this.mesh.visible = false;
  }
  set(i, ax, ay, az, ar, bx, by, bz, br) { this.a[i].set(ax, ay, az, ar); this.b[i].set(bx, by, bz, br); }
}

const VERT = /* glsl */ `
precision highp float;
attribute vec3 par;
uniform vec4 uA[NP],uB[NP]; uniform vec4 uHead; uniform vec3 uHeadF,uHeadU; uniform vec4 uHeart; uniform float uK,uRipple,uDrip,uMouth,uTime,uSeed,uGlitch,uGlitchT,uDisguise,uHit,uFloor,uFront,uVeil;
varying vec3 vP,vN; varying vec4 vH; varying float vReg;
${NOISE}
// distance and gradient of the melted-together capsules, in one pass
#define DIGIT(i) ((i>13&&i<22)||(i>31&&i<44))
bool digit; int side; // fingers only melt into their own hand, and the body ignores them: otherwise ten small capsules swell the whole forearm
vec4 field(vec3 p,float K){
  float sw=1e-9; vec3 g=vec3(0.); float k=1./K;
  for(int i=0;i<NP;i++){
    if(digit?!(DIGIT(i)||i==12+side):DIGIT(i)) continue;
    vec3 pa=p-uA[i].xyz, ba=uB[i].xyz-uA[i].xyz; float h=clamp(dot(pa,ba)/max(dot(ba,ba),1e-6),0.,1.);
    vec3 q=pa-ba*h; float l=max(length(q),1e-5); float w=exp(-clamp((l-mix(uA[i].w,uB[i].w,h))*k,-30.,40.)); sw+=w; g+=q*(w/l);
  }
  return vec4(g/sw,-log(sw)*K);
}
void main(){
  int i=int(par.x+.5); vec4 A=uA[i],B=uB[i]; vec3 ax=B.xyz-A.xyz; float L=length(ax); ax=L>1e-4?ax/L:vec3(0,1,0);
  vec3 ref=abs(dot(ax,uHeadF))>.92?uHeadU:uHeadF; vec3 s=normalize(cross(ref,ax)), t=cross(s,ax);
  vec3 d=s*position.x+ax*position.y+t*position.z;
  vec3 p=mix(A.xyz,B.xyz,par.y)+d*mix(A.w,B.w,par.y)*1.02;
  digit=DIGIT(i); side=i>43?0:i>39?(i-40)/2:i>31?(i-32)/4:i>13?(i-14)/4:0; float K=uK*(digit?.24:i==12||i==13?.6:1.); // fingers stay fingers, everything else runs together
  vec4 f;
  for(int k=0;k<3;k++){ f=field(p,K); p-=normalize(f.xyz+d*.02)*f.w*.92; }
  f=field(p,K); vec3 n=normalize(f.xyz+d*.02);
  // face: sockets and a mouth that opens far too wide, pressed into the skull
  vec3 hr=normalize(cross(uHeadU,uHeadF)), hp=(p-uHead.xyz)/uHead.w; vec3 h=vec3(dot(hp,hr),dot(hp,uHeadU),dot(hp,uHeadF));
  if(i>4&&i<8){
    float e=smoothstep(.36,.08,length((h.xy-vec2(h.x>0.?.37:-.37,.12))*vec2(1.,1.15)))*smoothstep(.2,.6,h.z);
    float m=smoothstep(1.,.55,length((h.xy-vec2(0.,-.62-.28*uMouth))/vec2(.24+.16*uMouth,.05+.62*uMouth)))*smoothstep(.1,.5,h.z);
    float dig=max(e*(.2+.16*(1.-uDisguise)),m*(.05+.5*uMouth))*(1.-uVeil); p-=uHeadF*dig*uHead.w; n=normalize(n+uHeadF*0.-(uHeadU*(h.y-.12)+hr*(h.x-(h.x>0.?.37:-.37)))*e*1.4);
  }
  vH=vec4(h,(i>4&&i<8)?1.:0.);
  // a flash makes the chest gape: the heart sits in the hole
  float gape=smoothstep(.13,.03,distance(p,uHeart.xyz))*uHeart.w; p-=n*gape*.045;
  // liquid: slow swells, running ripples and strings dripping from every underside
  float live=(1.-uDisguise*.92)*(digit?.12:1.); float T=uTime+uSeed*13.;
  float w0=vnoise(vec3(p.x*7.,p.y*5.+T*.9,p.z*7.)+uSeed), w1=vnoise(vec3(p.x*19.,p.y*9.+T*1.7,p.z*19.));
  p+=n*((w0-.5)*1.6+(w1-.5)*.7)*uRipple*live*(1.+uHit*4.);
  float str=smoothstep(.62,.95,vnoise(vec3(p.x*17.,floor(T*.35+vnoise(p*3.)),p.z*17.)))*smoothstep(.1,-.6,n.y);
  p.y-=str*uDrip*live*.11*(.4+.6*fract(T*.35+w0)); p.y=max(p.y,.006*uFloor);
  p.xz+=(h13(vec3(floor(p.y*22.),uGlitchT*50.,uSeed))-.5)*uGlitch*((i>3&&i<8)?.012:.13);
  vP=p; vN=n; vReg=par.z; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); if(uFront>.5) gl_Position.z=gl_Position.z*.01-gl_Position.w*.99; // the thing that kills you is never hidden by a wall
}`;

const FRAG = /* glsl */ `
${LIGHTING}
uniform vec4 uHeart,uHead; uniform vec3 uHeadF,uHeadU; uniform vec3 uAxis; uniform float uMouth,uEyes,uDisguise,uSeed,uHit,uGown,uVeil,uIce,uCrack,uBurn; uniform vec3 uShirt,uPants,uSkin;
varying vec3 vP,vN; varying vec4 vH; varying float vReg;
void main(){
  vec3 V=normalize(cameraPosition-vP); vec3 N=normalize(vN); float T=uTime+uSeed*13.;
  vec3 q=vec3(vP.x*13.,vP.y*7.+T*.8,vP.z*13.); float n0=vnoise(q); vec3 dn=vec3(vnoise(q+vec3(.6,0,0)),vnoise(q+vec3(0,.6,0)),vnoise(q+vec3(0,0,.6)))-n0; vec3 q2=q*vec3(3.1,2.2,3.1); float n1=vnoise(q2); vec3 d2=vec3(vnoise(q2+vec3(.6,0,0)),vnoise(q2+vec3(0,.6,0)),vnoise(q2+vec3(0,0,.6)))-n1; N=normalize(N-(dn*1.25+d2*.5)*mix(1.,.12,uDisguise));
  // cloth hangs in folds: gathered at the waist, wider and deeper towards the hem; the veil has finer ones that fall from the crown
  float edge=vP.y-uHead.y+.37+.022*abs(sin((atan(vP.z-uHead.z,vP.x-uHead.x)+uAxis.z)*18.)), isVeil=max(step(4.5,vReg),max(vH.w,smoothstep(-.005,.005,edge)*step(.5,vReg))*uVeil), lace=uGown*uVeil*step(.5,vReg)*step(vReg,4.5)*smoothstep(.011,.002,abs(edge)); vec2 rad=vP.xz-mix(uAxis.xy,uHead.xz,max(isVeil,smoothstep(.95,1.6,vP.y))); float an0=atan(rad.y,rad.x), warp=(vnoise(vec3((vP.x-uAxis.x)*3.,vP.y*1.3,(vP.z-uAxis.y)*3.))-.5)*3.2;
  float fa=(an0+uAxis.z)*(isVeil>.5?21.:16.)+warp, deep=isVeil>.5?.5:mix(.95,.34,smoothstep(.75,1.15,vP.y)); deep*=uGown*(vReg<.5&&isVeil<.5?0.:1.)*uDisguise; float fold=.5+.5*sin(fa); fold*=fold; vec3 tang=vec3(-sin(an0),0.,cos(an0)); N=normalize(N-tang*cos(fa)*deep*.75);
  vec3 goo=mix(vec3(.006,.0005,.0007),vec3(.07,.0012,.0018),smoothstep(.6,.95,n0)*.5);
  vec3 cloth=vReg<.5?uSkin:vReg<1.5?uShirt:vReg<2.5?uPants:vReg<3.5?vec3(.03):uShirt; cloth*=.75+.4*vnoise(vP*30.);
  // the bride: old ivory cloth, a thinner veil, and a hem that has soaked up what she walks through
  vec3 silk=(isVeil>.5?vec3(.35,.34,.32):vReg<.5?vec3(.34,.28,.25):vec3(.33,.3,.255))*(.7+.5*vnoise(vP*vec3(5.,2.,5.)))*(.94+.12*vnoise(vP*90.))*mix(1.,.3+.7*fold,min(deep*1.1,.85));
  vec3 hq=(vP-uHead.xyz)/max(uHead.w,.01); vec3 hc=vec3(dot(hq,normalize(cross(uHeadU,uHeadF))),dot(hq,uHeadU),dot(hq,uHeadF)); float under=uVeil*uGown*smoothstep(.25,.75,hc.z)*(isVeil>.5||vH.w>.5?1.:0.);
  silk*=1.-under*(.72*smoothstep(.36,.1,length((hc.xy-vec2(.37*sign(hc.x),.1))*vec2(1.,1.2)))+.5*smoothstep(.3,.06,length((hc.xy-vec2(0.,-.62))*vec2(.8,1.9)))+.22*smoothstep(.16,.02,abs(hc.x))*step(abs(hc.y+.12),.22)); // the face behind the veil, only a shadow
  float ha=atan(hc.x,hc.z)*2.2282, id=floor(ha), ragged=vnoise(vP*46.); vec2 rl=vec2(fract(ha)-.5,(hc.y-.82-.07*sin(id*2.4))*1.25); float ra=atan(rl.y,rl.x), rr=length(rl)*(1.+.1*sin(ra*5.+id))+(ragged-.5)*.16, petal=smoothstep(.2,.9,.5+.5*sin(rr*30.+sin(ra*3.+id*1.7)*1.5))*(.4+ragged*.8), crown=uGown*isVeil*step(.0,hc.y); silk*=1.-lace*.45;
  silk=mix(silk,vec3(.03,.034,.016),crown*smoothstep(.16,.08,abs(rl.y+.05*sin(ha*19.)))*.85); silk=mix(silk,mix(vec3(.012,.002,.003),vec3(.105,.009,.012),petal*(.35+.65*fract(id*.37))),crown*smoothstep(.47,.4,rr)); // a crown of wilted roses
  cloth=mix(cloth,silk,uGown);
  float soak=uGown*smoothstep(.85,.02,vP.y)*(.5+1.15*vnoise(vec3(vP.x*9.,vP.y*1.6-T*.05,vP.z*9.)));
  // the disguise breaks up in blotches, from the feet upwards
  float dis=smoothstep(.0,.14,uDisguise*1.5-vnoise(vP*6.+uSeed)*.7-smoothstep(.5,0.,vP.y)*.5*(1.-uDisguise)-soak); vec3 alb=mix(goo,cloth,dis); float rough=mix(.12,.82,dis), sp=mix(.26,.04,dis);
  // frost creeps over it in patches; when it is about to thaw, cracks run through the ice
  float ice=smoothstep(.0,.3,uIce*1.35-vnoise(vP*8.)*.55-vnoise(vP*27.)*.2); float vein=smoothstep(.035,.0,abs(vnoise(vP*9.+3.)-.5))*uCrack*ice;
  vec3 cell=floor(vP*19.+vnoise(vP*7.)*2.); vec3 facet=vec3(h13(cell),h13(cell+7.),h13(cell+13.))-.5; N=normalize(N+facet*ice*.75); alb=mix(alb,vec3(.1,.21,.3)*(.45+1.1*vnoise(vP*23.)+.5*facet.x),ice*.94); rough=mix(rough,.3,ice); sp=mix(sp,.3,ice); dis=mix(dis,.75,ice);
  vec3 base=bakedLight(vP,normalize(vN)); vec3 mid=bakedLight(vP,vec3(0,1.5,0));
  float nv=max(dot(N,V),0.), fr=pow(1.-nv,3.);
  vec3 R=reflect(-V,N); vec3 c=alb*base*(.55+.45*N.y*.5+.25);
  // wet highlights: lamps in the reflection, plus a rim that catches the red light behind it
  c+=(1.-dis*.94)*((.05+.95*fr)*(lampReflect(vP,R,.18)*1.3+mid*.4*smoothstep(-.3,.8,R.y))+mid*pow(max(R.y,0.),14.)*1.1);
  c+=flashlight(vP,N,V,alb+vec3(.012,.0,.0)*(1.-dis),rough,sp)+pointLights(vP,N,alb+.03);
  c+=vec3(.6,.8,1.)*ice*step(.988,h13(floor(vP*210.)))*(mid*1.2+flashlight(vP,N,V,vec3(.3),.4,.1)); c=mix(c,vec3(.012,.0,.001),vein*.9);
  if(vH.w>.5){
    vec2 h=vH.xy; float front=smoothstep(.15,.5,vH.z)*(1.-uVeil)*(1.-ice*.8); float sx=h.x>0.?1.:-1.;
    float sock=smoothstep(.27,.13,length((h-vec2(.37*sx,.12))*vec2(1.,1.15)))*front; c*=1.-sock*mix(.96,.8,uDisguise);
    vec2 jit=vec2(sin(T*31.),cos(T*27.))*.012; float pin=smoothstep(.055,.02,length(h-vec2(.36*sx,.11)-jit)); c+=vec3(1.,.82,.66)*pin*uEyes*front*2.6; c+=vec3(1.,.05,.02)*smoothstep(.2,.0,length(h-vec2(.36*sx,.11)))*uEyes*front*.5;
    vec2 mr=vec2(.23+.15*uMouth,.05+.6*uMouth); float m=length((h-vec2(0.,-.62-.28*uMouth))/mr); float mo=smoothstep(1.,.8,m)*front; vec3 mc=vec3(.05,.0,.0)*base; 
    float str=smoothstep(.75,.9,vnoise(vec3(h.x*24.,h.y*1.2-T*.5,uSeed)))*uMouth; mc+=str*(mid*.5+.01); float an=atan(h.y+.62+.28*uMouth,h.x*1.6); float tt=abs(fract(an*3.4)-.5)*2.; float teeth=smoothstep(0.,.1,m-(.56+.36*tt))*smoothstep(1.,.95,m)*smoothstep(.15,.5,uMouth);
    mc=mix(mc,vec3(.42,.33,.2)*(base*.9+mid*.4+.02)+flashlight(vP,N,V,vec3(.4,.32,.2),.3,.1),teeth); c=mix(c,mc,mo*mix(1.,.55,uDisguise));
  }
  if(uHeart.w>.01){ // the only warm thing in it
    float hd=length(vP-uHeart.xyz), pulse=.62+.38*pow(.5+.5*sin(T*11.),3.); float ring=smoothstep(.15,.1,hd)*smoothstep(.055,.1,hd); c*=1.-ring*uHeart.w*.9;
    float core=smoothstep(.095,.02,hd), web=smoothstep(.07,.0,abs(vnoise(vP*17.+vec3(0.,T*.3,0.))-.5))*smoothstep(.34,.08,hd);
    c+=mix(vec3(2.7,.34,.05),vec3(4.2,2.3,1.),uBurn)*(core*(1.+uBurn)+web*(.16+uBurn*.7))*pulse*uHeart.w;
  }
  c+=vec3(1.,.25,.1)*uHit*(.2+fr)*.8;
  gl_FragColor=finish(c,vP);
}`;
export { U };
