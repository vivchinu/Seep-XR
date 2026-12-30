import * as THREE from 'three';
import { VOL_Y, LIGHT_RANGE, N } from '../world/map.js';
import { L } from './textures.js';

// Smooth noise is everywhere in here, so its random values are kept in a small 3D texture: one read instead of eight hashes.
const NOISE_N = 32, noise = new THREE.Data3DTexture(Uint8Array.from({ length: NOISE_N ** 3 }, (_, k) => { let a = Math.imul(k + 1, 0x9e3779b1); a = Math.imul(a ^ (a >>> 15), 0x85ebca6b); a = Math.imul(a ^ (a >>> 13), 0xc2b2ae35); return (a ^ (a >>> 16)) & 255; }), NOISE_N, NOISE_N, NOISE_N);
noise.format = THREE.RedFormat; noise.minFilter = noise.magFilter = THREE.LinearFilter; noise.wrapS = noise.wrapT = noise.wrapR = THREE.RepeatWrapping; noise.unpackAlignment = 1; noise.needsUpdate = true;

// Every material in the game shares these uniform objects, so one write updates everything.
export const U = {
  uTime: { value: 0 },
  uNoise: { value: noise },
  uVol: { value: null }, // baked light volume
  uGain: { value: null }, // per-tile light multiplier, rewritten every frame (flicker, power, monster, alarm)
  uDir: { value: null }, // which way the lamp is, from every spot on the floor
  uOcc: { value: null }, // walls, furniture and ceiling height seen from above, for soft shading in corners
  uLamp: { value: null }, // top-down picture of the lamps, for wet reflections
  uGoo: { value: null }, // where the floor and walls are covered in goo
  uFlPos: { value: new THREE.Vector3() },
  uFlDir: { value: new THREE.Vector3(0, 0, -1) },
  uFlCol: { value: new THREE.Vector3() },
  uFlCone: { value: new THREE.Vector2(0.86, 0.97) },
  uPt: { value: [new THREE.Vector4(0, -50, 0, 1), new THREE.Vector4(0, -50, 0, 1)] },
  uPtCol: { value: [new THREE.Vector3(), new THREE.Vector3()] },
  uGlitch: { value: 0 },
  uGlitchT: { value: 0 },
  uBreath: { value: 0 }, uDetail: { value: 1 },
  uFog: { value: new THREE.Vector4(0.012, 0.0008, 0.0008, 0.062) },
  uExposure: { value: 1.25 },
  uShMap: { value: null }, uShMat: { value: new THREE.Matrix4() }, uShOn: { value: 0 }, // what the torch can see (fx/shadow.js)
  uLut: { value: null }, uLutB: { value: null }, uGrade: { value: new THREE.Vector2(0, 0) }, // film look, and the one it bleeds into when you are hunted (fx/lut.js)
  uAlb: { value: null }, uGrime: { value: null },
  uNrm: { value: null },
};

export const NOISE = /* glsl */ `
uniform highp sampler3D uNoise;
float h11(float p){ p=fract(p*.1031); p*=p+33.33; p*=p+p; return fract(p); }
float h13(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
float vnoise(vec3 p){
  vec3 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return textureLod(uNoise,(i+f+.5)/${NOISE_N}.,0.).r;
}
`;

// safe in both vertex and fragment shaders
export const LIGHT_CORE = /* glsl */ `
precision highp float; precision highp sampler3D; precision highp sampler2DArray;
uniform float uTime,uGlitch,uGlitchT,uExposure,uDetail;
uniform sampler3D uVol; uniform sampler2D uGain,uLamp,uGoo,uDir;
uniform vec3 uFlPos,uFlDir,uFlCol; uniform vec2 uFlCone;
uniform vec4 uPt[2]; uniform vec3 uPtCol[2]; uniform vec4 uFog;
#define WORLD ${N.toFixed(1)}
${NOISE}
vec3 gainAt(vec2 xz){ vec3 g=texture(uGain,xz/WORLD).rgb; return g*g*4.; }
// light arriving at a point: rgb = all of it, a = the share that has already bounced off something
vec4 lightAt(vec3 p, vec3 n){
  vec3 q=p+n*.2; q.y=clamp(q.y,.2,${(VOL_Y - 0.2).toFixed(2)});
  vec4 v=texture(uVol,vec3(q.x/WORLD,q.z/WORLD,q.y/${VOL_Y.toFixed(2)}));
  return vec4(v.rgb*v.rgb*${LIGHT_RANGE.toFixed(1)}*gainAt(q.xz),v.a);
}
vec3 bakedLight(vec3 p, vec3 n){ return lightAt(p,n).rgb; }
vec3 lampDir(vec3 p, vec3 n){ vec4 d=texture(uDir,(p.xz+n.xz*.2)/WORLD); return normalize(vec3(d.x*16.-8.,max(d.b*6.-p.y,.02),d.y*16.-8.)); }
// the same light on a surface: straight from the lamp on the side that faces it, only the bounce on the rest
vec3 roomLight(vec3 p, vec3 g, vec3 n){ vec4 v=lightAt(p,g); return v.rgb*(v.a+(1.-v.a)*1.7*max(dot(n,lampDir(p,g))*.85+.15,0.)); }
// follow a reflected ray to the ceiling and read the lamps there: cheap wet-floor reflections
vec3 lampReflect(vec3 p, vec3 r, float rough){
  if(r.y<.04) return vec3(0.);
  float t=(2.7-p.y)/r.y; vec2 h=p.xz+r.xz*t;
  return textureLod(uLamp,h/WORLD,rough*6.).rgb*gainAt(h)*smoothstep(9.,2.5,t)*3.;
}
float ggx(float nh,float a){ float a2=a*a, d=nh*nh*(a2-1.)+1.; return a2/(3.1416*d*d); }
float torchShadow(vec3 p, vec3 n);
vec3 flashlight(vec3 p, vec3 n, vec3 v, vec3 alb, float rough, float f0){
  if(uFlCol.r+uFlCol.b<.001) return vec3(0.);
  vec3 L=uFlPos-p; float d2=dot(L,L); L*=inversesqrt(d2);
  float c=dot(-L,uFlDir); if(c<uFlCone.x) return vec3(0.);
  float s=smoothstep(uFlCone.x,uFlCone.y,c); s=s*(.55+.45*s)*(.95+.05*sin(c*200.));
  float a=max(rough*rough,.03);
  float sp=min(ggx(max(dot(n,normalize(L+v)),0.),a)*f0,6.);
  float nl=max(dot(n,L),0.); if(nl<=0.) return vec3(0.);
  return uFlCol*(s*mix(.24,.86,smoothstep(.2,12.,d2))/(1.+.085*d2))*nl*(alb+sp)*torchShadow(p,n);
}
vec3 pointLights(vec3 p, vec3 n, vec3 alb){
  vec3 o=vec3(0.);
  for(int i=0;i<2;i++){ vec3 L=uPt[i].xyz-p; float d2=dot(L,L), r=uPt[i].w; float w=max(0.,1.-d2/(r*r)); o+=uPtCol[i]*w*w/(1.+d2)*(.25+.75*max(dot(n,L)*inversesqrt(d2),0.)); }
  return o*alb;
}
`;

// for the vertex shaders, which do without shadows
export const NO_SHADOW = 'float torchShadow(vec3 p, vec3 n){ return 1.; }';

// fragment only: torch shadows, tearing, air, tone mapping, film look
export const LIGHTING = LIGHT_CORE + /* glsl */ `
uniform sampler2DShadow uShMap; uniform mat4 uShMat; uniform float uShOn; uniform sampler3D uLut,uLutB; uniform vec2 uGrade;
float torchShadow(vec3 p, vec3 n){
  if(uShOn<.5) return 1.;
  float d=distance(p,uFlPos); vec4 q=uShMat*vec4(p+n*(.003+.004*d),1.); vec3 s=q.xyz/q.w*.5+.5; s.z-=.00004;
  float a=fract(52.9829*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))))*6.2832, r=(.7+.35*d)/1024.; vec2 e=vec2(cos(a),sin(a))*r, f=vec2(-e.y,e.x); // the lens is not a point, so edges soften with distance
  if(uDetail<.75) return (texture(uShMap,vec3(s.xy+e*.7,s.z))+texture(uShMap,vec3(s.xy-e*.7,s.z)))*.5;
  return (texture(uShMap,vec3(s.xy+e,s.z))+texture(uShMap,vec3(s.xy-e,s.z))+texture(uShMap,vec3(s.xy+f,s.z))+texture(uShMap,vec3(s.xy-f,s.z)))*.25;
}
vec2 tearUV(vec2 uv){
  if(uGlitch>.02){ float b=floor(gl_FragCoord.y/38.)+uGlitchT*17.; float k=h11(b); if(k<uGlitch*.3) uv.x+=(h11(b+7.)-.5)*uGlitch*.8; }
  return uv;
}
vec4 finish(vec3 c, vec3 p){
  float d=length(p-cameraPosition);
  vec3 air=uFog.rgb*(.4+.6*gainAt(p.xz).r);
  if(uDetail>.5){ vec3 m=mix(cameraPosition,p,.62); m.y=mix(m.y,1.8,.4); vec3 a=bakedLight(m,vec3(0.)); air+=a*.02; c+=a*.011*(1.-exp(-d*.3)); } // damp air catches the light of the lamps it hangs under
  c=mix(air,c,exp(-d*d*uFog.w*uFog.w));
  if(uGlitch>.02){
    float b=floor(gl_FragCoord.y/22.)+uGlitchT*31.;
    float k=h11(b);
    if(k<uGlitch*.2) c=vec3(dot(c,vec3(.6,.3,.1))*2.6+.03,c.g*.15,c.b*.25);
    c*=1.-.35*uGlitch*step(.5,fract(gl_FragCoord.y*.25));
  }
  c*=uExposure;
  c=(c*(2.51*c+.03))/(c*(2.43*c+.59)+.14);
  c=pow(clamp(c,0.,1.),vec3(1./2.2));
  if(uGrade.x>0.){ vec3 q=c*(31./32.)+.5/32., l=texture(uLut,q).rgb; if(uGrade.y>.01) l=mix(l,texture(uLutB,q).rgb,uGrade.y); c=mix(c,l,uGrade.x); }
  c+=(h13(vec3(gl_FragCoord.xy,fract(uTime)*61.))-.5)*(1.6/255.+.012*(1.-c.r));
  return vec4(c,1.);
}
`;

// Ageing, placed by where a surface is in the building rather than by its texture, so no two metres of wall look alike.
export const WEATHER = /* glsl */ `
uniform sampler2DArray uAlb; uniform sampler2D uOcc,uGrime; // uGrime: r soft clouds, g blotches, b streaks, a fine bumps
vec4 occAt(vec3 p, vec3 n){ return texture(uOcc,(p.xz+n.xz*.28)/WORLD); }
// how much of the room a point can see: less in corners, along the skirting and under furniture
float occlude(vec3 p, vec3 n, vec4 o){
  float side=1.-abs(n.y), top=max(o.b*6.-p.y,0.), v=(1.-o.r*mix(.9,.75,side))*(1.-.4*o.a);
  v*=1.-side*(.42*exp(-p.y*7.)+.4*exp(-top*6.));
  return v*(1.-o.g*(n.y>.6?.8*step(p.y,.12):side*.45*smoothstep(1.1,.2,p.y)));
}
void weather(vec3 p, vec3 n, float layer, vec4 o, inout vec3 alb, inout float rough, inout float wet, inout vec2 nd){
  float side=1.-abs(n.y), top=max(o.b*6.-p.y,0.); vec2 u=n.y*n.y>.36?p.xz:abs(n.x)>abs(n.z)?vec2(p.z+n.x*7.3,p.y):vec2(p.x+n.z*3.1,p.y);
  vec4 g=texture(uGrime,u/6.1+.13), h=texture(uGrime,u.yx/1.93+vec2(.37,.71));
  alb*=.70+.44*g.r+.16*h.r;
  if(side>.5){ // walls: leaks run down from the ceiling, damp climbs up from the floor, mould keeps to the corners
    vec4 k=texture(uGrime,vec2(u.x/6.7,.37+p.y/60.)); float leak=smoothstep(.56,.86,k.g), run=leak*smoothstep(.2,.75,k.b+.3*leak)*smoothstep(.3+2.3*leak,.1,top+.5*h.r-.25);
    alb*=mix(vec3(1.),vec3(.56,.40,.24),run*.85); rough=mix(rough,.42,run*.8); wet=max(wet,run*.16);
    float edge=smoothstep(.0,.35,run)*(1.-smoothstep(.35,.8,run)); alb*=1.-.22*edge;
    float rise=smoothstep(.12+.75*g.g+.25*h.r,0.,p.y); alb*=mix(vec3(1.),vec3(.36,.29,.22),rise*.8);
    float mould=smoothstep(.62,.86,h.g*.5+g.r*.3+o.r*.45+.3*exp(-top*3.5)+.22*exp(-p.y*4.)); alb=mix(alb,vec3(.055,.055,.032)*(.6+.8*h.r),mould*.82);
  } else if(n.y<0.) { // ceilings: every tile has aged on its own, and water leaves brown rings
    float tile=layer==${L.CEILING}.?h13(vec3(floor(p.xz/.6),3.)):.5; alb*=.84+.28*tile; float w=g.g*.8+h.r*.2+(tile-.5)*.05, body=smoothstep(.6,.66,w), ring=smoothstep(.58,.62,w)*(1.-smoothstep(.62,.72,w));
    alb*=mix(vec3(1.),vec3(.76,.58,.37),body*.75)*mix(vec3(1.),vec3(.52,.34,.18),ring*.85); alb*=1.-.35*o.r;
  } else { // floors: soaked patches, a trodden path down the middle, dirt along the walls
    float soak=smoothstep(.55,.72,g.g+.12*h.r-.06); vec3 dirt=mix(vec3(1.),vec3(.4,.35,.28),clamp(o.r*1.1+smoothstep(.55,.9,h.g)*.35,0.,1.));
    if(layer==${L.CARPET}.||layer==${L.NEON}.){ alb*=mix(1.18,.9,clamp(o.a*2.6,0.,1.))*dirt; alb*=1.-.5*soak; rough=mix(rough,.4,soak); wet=max(wet,soak*.3); }
    else { alb*=dirt*(1.-.45*soak); rough=mix(rough,.1,soak); wet=max(wet,soak*.8); nd*=1.-.8*soak; }
  }
}
`;

export const shared = (extra = {}) => ({ ...U, ...extra });
