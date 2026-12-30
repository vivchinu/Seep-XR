import * as THREE from 'three';
import { VOL_Y, LIGHT_RANGE, N } from '../world/map.js';

// Every material in the game shares these uniform objects, so one write updates everything.
export const U = {
  uTime: { value: 0 },
  uVol: { value: null }, // baked light volume
  uGain: { value: null }, // per-tile light multiplier, rewritten every frame (flicker, power, monster, alarm)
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
  uAlb: { value: null },
  uNrm: { value: null },
};

export const NOISE = /* glsl */ `
float h11(float p){ p=fract(p*.1031); p*=p+33.33; p*=p+p; return fract(p); }
float h13(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
float vnoise(vec3 p){
  vec3 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(mix(h13(i),h13(i+vec3(1,0,0)),f.x),mix(h13(i+vec3(0,1,0)),h13(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(h13(i+vec3(0,0,1)),h13(i+vec3(1,0,1)),f.x),mix(h13(i+vec3(0,1,1)),h13(i+vec3(1,1,1)),f.x),f.y),f.z);
}
`;

// safe in both vertex and fragment shaders
export const LIGHT_CORE = /* glsl */ `
precision highp float; precision highp sampler3D; precision highp sampler2DArray;
uniform float uTime,uGlitch,uGlitchT,uExposure;
uniform sampler3D uVol; uniform sampler2D uGain,uLamp,uGoo;
uniform vec3 uFlPos,uFlDir,uFlCol; uniform vec2 uFlCone;
uniform vec4 uPt[2]; uniform vec3 uPtCol[2]; uniform vec4 uFog;
#define WORLD ${N.toFixed(1)}
${NOISE}
vec3 gainAt(vec2 xz){ vec3 g=texture(uGain,xz/WORLD).rgb; return g*g*4.; }
vec3 bakedLight(vec3 p, vec3 n){
  vec3 q=p+n*.2; q.y=clamp(q.y,.2,${(VOL_Y - 0.2).toFixed(2)});
  vec3 v=texture(uVol,vec3(q.x/WORLD,q.z/WORLD,q.y/${VOL_Y.toFixed(2)})).rgb;
  return v*v*${LIGHT_RANGE.toFixed(1)}*gainAt(q.xz);
}
// follow a reflected ray to the ceiling and read the lamps there: cheap wet-floor reflections
vec3 lampReflect(vec3 p, vec3 r, float rough){
  if(r.y<.04) return vec3(0.);
  float t=(2.7-p.y)/r.y; vec2 h=p.xz+r.xz*t;
  return textureLod(uLamp,h/WORLD,rough*6.).rgb*gainAt(h)*smoothstep(9.,2.5,t)*3.;
}
float ggx(float nh,float a){ float a2=a*a, d=nh*nh*(a2-1.)+1.; return a2/(3.1416*d*d); }
vec3 flashlight(vec3 p, vec3 n, vec3 v, vec3 alb, float rough, float f0){
  if(uFlCol.r+uFlCol.b<.001) return vec3(0.);
  vec3 L=uFlPos-p; float d2=dot(L,L); L*=inversesqrt(d2);
  float c=dot(-L,uFlDir); if(c<uFlCone.x) return vec3(0.);
  float s=smoothstep(uFlCone.x,uFlCone.y,c); s=s*(.55+.45*s)*(.95+.05*sin(c*200.));
  float a=max(rough*rough,.03);
  float sp=min(ggx(max(dot(n,normalize(L+v)),0.),a)*f0,6.);
  return uFlCol*(s*mix(.3,1.,smoothstep(.2,9.,d2))/(1.+.085*d2))*max(dot(n,L),0.)*(alb+sp);
}
vec3 pointLights(vec3 p, vec3 n, vec3 alb){
  vec3 o=vec3(0.);
  for(int i=0;i<2;i++){ vec3 L=uPt[i].xyz-p; float d2=dot(L,L), r=uPt[i].w; float w=max(0.,1.-d2/(r*r)); o+=uPtCol[i]*w*w/(1.+d2)*(.25+.75*max(dot(n,L)*inversesqrt(d2),0.)); }
  return o*alb;
}
`;

// fragment only: tearing, fog, tone mapping
export const LIGHTING = LIGHT_CORE + /* glsl */ `
vec2 tearUV(vec2 uv){
  if(uGlitch>.02){ float b=floor(gl_FragCoord.y/38.)+uGlitchT*17.; float k=h11(b); if(k<uGlitch*.3) uv.x+=(h11(b+7.)-.5)*uGlitch*.8; }
  return uv;
}
vec4 finish(vec3 c, vec3 p){
  float d=length(p-cameraPosition);
  c=mix(uFog.rgb*(.4+.6*gainAt(p.xz).r),c,exp(-d*d*uFog.w*uFog.w));
  if(uGlitch>.02){
    float b=floor(gl_FragCoord.y/22.)+uGlitchT*31.;
    float k=h11(b);
    if(k<uGlitch*.2) c=vec3(dot(c,vec3(.6,.3,.1))*2.6+.03,c.g*.15,c.b*.25);
    c*=1.-.35*uGlitch*step(.5,fract(gl_FragCoord.y*.25));
  }
  c*=uExposure;
  c=(c*(2.51*c+.03))/(c*(2.43*c+.59)+.14);
  c=pow(clamp(c,0.,1.),vec3(1./2.2));
  c+=(h13(vec3(gl_FragCoord.xy,fract(uTime)*61.))-.5)*(1.6/255.+.012*(1.-c.r));
  return vec4(c,1.);
}
`;

export const shared = (extra = {}) => ({ ...U, ...extra });
