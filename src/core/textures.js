import * as THREE from 'three';

// Surface textures are painted on the GPU at start-up: nothing to download, and they tile.
export const L = {
  WALLPAPER: 0, CARPET: 1, CEILING: 2, CONCRETE: 3, TILE: 4, CIRCUS: 5, RUST: 6, PLANKS: 7,
  LAMP: 8, GOO: 9, PAINT: 10, NEON: 11, RUBBER: 12,
};
// metres covered by one repeat
export const SIZE = [2.7, 1.5, 1.2, 3, 1.2, 2.4, 2, 2, 1, 1.5, 1.2, 2.5, 0.6];
const LAYERS = 13;

const FRAG = /* glsl */ `
precision highp float; precision highp int;
in vec2 vUv; out vec4 o; uniform int uLayer, uMode;
float hh(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float n(vec2 u,float f){ u*=f; vec2 i=floor(u),w=fract(u); w=w*w*(3.-2.*w);
  #define H(a) hh(mod(i+a,f)+f*.37)
  return mix(mix(H(vec2(0)),H(vec2(1,0)),w.x),mix(H(vec2(0,1)),H(vec2(1,1)),w.x),w.y); }
float fbm(vec2 u,float f){ float a=.5,s=0.; for(int i=0;i<5;i++){ s+=a*n(u,f); f*=2.; a*=.5; } return s; }
float vor(vec2 u,float f){ u*=f; vec2 i=floor(u),w=fract(u); float a=9.,b=9.;
  for(int y=-1;y<2;y++)for(int x=-1;x<2;x++){ vec2 g=vec2(x,y); vec2 c=mod(i+g,f); vec2 r=g+vec2(hh(c),hh(c+71.))-w; float d=dot(r,r); if(d<a){b=a;a=d;}else if(d<b)b=d; } return sqrt(b)-sqrt(a); }
float line(float x,float w){ float d=abs(fract(x+.5)-.5); return smoothstep(w,w*.4,d); }
// returns albedo, roughness and height for one texel
void surf(vec2 u,out vec3 c,out float r,out float h){
  c=vec3(.5); r=.8; h=.5; float g=fbm(u,4.), g2=fbm(u+.31,9.), fine=n(u,240.);
  if(uLayer==0){ // damp wallpaper with a skirting board
    float s=fract(u.x*18.); float stripe=smoothstep(.08,.12,s)-smoothstep(.88,.92,s);
    vec2 q=fract(vec2(u.x*18.,u.y*13.+floor(u.x*18.)*.5))-.5; float chev=smoothstep(.07,.03,abs(q.y+abs(q.x)*.7-.15))*step(abs(q.x),.34);
    float dot1=smoothstep(.09,.06,length(q-vec2(0.,-.25)));
    c=mix(vec3(.50,.40,.17),vec3(.60,.50,.24),stripe); c=mix(c,vec3(.40,.31,.12),max(chev,dot1)*.55);
    float drip=smoothstep(.52,.8,n(vec2(u.x,u.y*.06),26.)*.5+g*.62)*smoothstep(.1,.95,u.y);
    float mold=smoothstep(.60,.95,g2*.62+fbm(u+.7,28.)*.42+.16*(1.-smoothstep(0.,.3,u.y))+.1*smoothstep(.8,1.,u.y));
    c*=mix(vec3(1.),vec3(.52,.36,.2),drip*.85); c=mix(c,vec3(.10,.08,.04),mold*.8); c*=.82+.3*g;
    float peel=smoothstep(.02,.0,abs(fract(u.x*3.)-.5)-.488); h=.5+.05*chev+.1*g+.03*fine-peel*.25; r=.72-.25*drip;
    float sk=step(u.y,.04); c=mix(c,vec3(.17,.12,.07)*(.6+.6*g2),sk); h=mix(h,.9-.3*step(.034,u.y),sk); r=mix(r,.5,sk);
  } else if(uLayer==1){ // wet carpet
    float fib=n(u,300.)*.6+n(u.yx,170.)*.4; float w=smoothstep(.48,.72,g); c=vec3(.30,.235,.12)*(.55+.75*fib)*(.7+.6*g2);
    c*=mix(1.,.38,w); r=mix(.97,.42,w); h=.4+.35*fib-.12*w;
  } else if(uLayer==2){ // ceiling tile
    vec2 t=u*2.; float bar=max(line(t.x,.03),line(t.y,.03)); float hole=smoothstep(.68,.84,n(u,150.))*smoothstep(.45,.7,n(u+.5,90.));
    float st=smoothstep(.5,.66,g)-.55*smoothstep(.6,.74,g); c=vec3(.52,.48,.40)*(.85+.25*g2)*(1.-.55*hole); c=mix(c,vec3(.30,.19,.09),st*.6);
    c=mix(c,vec3(.36,.33,.28),bar); h=.55-.35*hole+bar*.4; r=.92-.4*bar;
  } else if(uLayer==3){ // concrete
    float cr=smoothstep(.016,.0,vor(u+g*.09,4.))*smoothstep(.46,.62,g2); float seam=max(line(u.x,.004),line(u.y*2.,.008));
    c=vec3(.27,.25,.235)*(.55+.8*g)*(.8+.35*g2); float st=smoothstep(.5,.75,n(vec2(u.x,u.y*.1),22.)*.5+g*.55); c=mix(c,vec3(.11,.06,.04),st*.7);
    c*=1.-.75*max(cr,seam); h=.5+.3*g2-.5*max(cr,seam)+.06*fine; r=.86-.35*st;
  } else if(uLayer==4){ // bathroom tile
    vec2 t=u*8.; float gr=max(line(t.x,.045),line(t.y,.045)); float id=hh(mod(floor(t),8.));
    float cr=smoothstep(.05,.0,vor(u,7.))*step(.72,id); c=vec3(.52,.56,.52)*(.75+.3*id); c=mix(c,vec3(.09,.075,.055),gr*.9);
    float gm=smoothstep(.42,.75,g+.12*gr); c=mix(c,vec3(.13,.13,.06),gm*.8); c*=1.-.8*cr; h=.75-.55*gr-.4*cr; r=.12+.65*gr+.4*gm;
  } else if(uLayer==5){ // circus canvas
    float s=smoothstep(.0,.03,abs(fract(u.x*4.)-.5)-.25); c=mix(vec3(.42,.02,.02),vec3(.60,.51,.38),s);
    c*=.45+.85*g; float st=smoothstep(.56,.95,g2*.6+fbm(u+.2,30.)*.45); c=mix(c,vec3(.09,.04,.025),st*.7);
    float w=n(u,150.); h=.5+.25*w+.25*g; r=.9;
  } else if(uLayer==6){ // rusted metal
    float ru=smoothstep(.38,.62,g*.7+g2*.35); c=mix(vec3(.20,.20,.21),vec3(.30,.10,.035)*(.5+g2),ru); vec2 t=fract(u*4.)-.5;
    float rv=smoothstep(.06,.045,length(abs(t)-.42)); float seam=max(line(u.x*2.,.006),line(u.y*2.,.006)); c*=1.-.7*seam;
    h=.5+.25*rv+.18*ru*n(u,60.)-.4*seam; r=mix(.34,.88,ru);
  } else if(uLayer==7){ // planks
    float y=u.y*10.,id=floor(y); float off=hh(vec2(mod(id,10.),3.)); float gap=max(line(y,.03),line(u.x*2.+off,.006));
    float gn=fbm(vec2(u.x*.25+off,u.y*2.),16.); c=mix(vec3(.16,.09,.045),vec3(.34,.21,.11),gn)*(.55+.6*hh(vec2(mod(id,10.),7.)));
    c*=(.6+.6*g)*(1.-.88*gap); h=.6+.3*gn-.6*gap; r=.62+.25*gn;
  } else if(uLayer==8){ // lamp diffuser
    vec2 t=u*14.; float p=abs(fract(t.x)-.5)+abs(fract(t.y)-.5); c=vec3(.75+.35*p); float bug=smoothstep(.7,.8,n(u,14.))*.8; c*=1.-bug; h=p; r=.4;
  } else if(uLayer==9){ // goo
    float v=vor(u+g*.12,6.); c=vec3(.03,.002,.004)*(.4+g)+vec3(.12,.0,.004)*smoothstep(.09,.0,v)*g; h=.35+.8*g+.35*smoothstep(0.,.25,v); r=.09+.1*g2;
  } else if(uLayer==10){ // painted metal, tinted per object
    float sc=smoothstep(.72,.8,n(vec2(u.x*.08,u.y),220.))*smoothstep(.45,.6,g2); float chip=smoothstep(.72,.78,g*.55+n(u,70.)*.3+n(u,31.)*.22);
    c=vec3(.8)*(.7+.4*g); c=mix(c,vec3(.3,.22,.17),max(sc*.4,chip)); h=.6-.3*chip+.04*fine; r=.36+.4*chip+.15*g2;
  } else if(uLayer==11){ // arcade carpet
    c=vec3(.03,.015,.05); for(int k=0;k<14;k++){ float fk=float(k); vec2 p=vec2(hh(vec2(fk,1.)),hh(vec2(fk,2.))); vec2 d=abs(fract(u-p+.5)-.5); float a=hh(vec2(fk,3.))*6.28; vec2 e=mat2(cos(a),-sin(a),sin(a),cos(a))*(fract(u-p+.5)-.5);
      float m= k%3==0? smoothstep(.012,.006,abs(length(e)-.06)) : k%3==1? smoothstep(.012,.006,abs(e.y+.02*sin(e.x*60.)))*step(abs(e.x),.11) : smoothstep(.05,.045,abs(e.x)+abs(e.y));
      vec3 q= k%4==0?vec3(.6,.02,.25):k%4==1?vec3(.02,.35,.5):k%4==2?vec3(.55,.25,.02):vec3(.4,.02,.02); c=mix(c,q,m*.8); }
    float fib=n(u,320.); c*=(.45+.8*fib)*(.6+.6*g); r=.95; h=.4+.4*fib;
  } else { // rubber / plastic, tinted per object
    c=vec3(.8)*(.82+.25*g); h=.5+.25*n(u,90.)+.12*g2; r=.5+.2*g2;
  }
}
void main(){
  vec3 c; float r,h; surf(vUv,c,r,h);
  if(uMode==0){ o=vec4(sqrt(clamp(c,0.,1.)),clamp(r,.04,1.)); return; }
  o=vec4(h,h,h,1.);
}`;

const NORMAL = /* glsl */ `
precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D uH; uniform float uPx;
void main(){ float h=texture(uH,vUv).r; vec2 d=vec2(h-texture(uH,fract(vUv+vec2(uPx,0.))).r,h-texture(uH,fract(vUv+vec2(0.,uPx))).r)*2.2; o=vec4(clamp(d*.5+.5,0.,1.),h,1.); }`;

export function paintTextures(renderer, aniso = 4) {
  const mat = (fragmentShader, uniforms) => new THREE.RawShaderMaterial({
    glslVersion: THREE.GLSL3, fragmentShader, uniforms, depthTest: false, depthWrite: false,
    vertexShader: 'in vec3 position; in vec2 uv; out vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }',
  });
  const NS = 512;
  const height = new THREE.WebGLRenderTarget(NS, NS, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  const paint = mat(FRAG, { uLayer: { value: 0 }, uMode: { value: 0 } }), bump = mat(NORMAL, { uH: { value: height.texture }, uPx: { value: 1 / NS } });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), paint); quad.frustumCulled = false;
  const scene = new THREE.Scene(), cam = new THREE.Camera(); scene.add(quad);
  const target = (size) => {
    const rt = new THREE.WebGLArrayRenderTarget(size, size, LAYERS, { depthBuffer: false, generateMipmaps: false }), t = rt.texture;
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = aniso; return rt;
  };
  const draw = (m, rt, layer) => { quad.material = m; renderer.setRenderTarget(rt, layer); renderer.render(scene, cam); };
  const albedo = target(1024), normal = target(NS);
  for (let i = 0; i < LAYERS; i++) {
    albedo.texture.generateMipmaps = normal.texture.generateMipmaps = i === LAYERS - 1; // build the mip chain once, after the last layer
    paint.uniforms.uLayer.value = i;
    paint.uniforms.uMode.value = 0; draw(paint, albedo, i);
    paint.uniforms.uMode.value = 1; draw(paint, height, 0);
    draw(bump, normal, i);
  }
  renderer.setRenderTarget(null);
  height.dispose(); quad.geometry.dispose(); paint.dispose(); bump.dispose();
  return { albedo: albedo.texture, normal: normal.texture };
}
