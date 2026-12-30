import * as THREE from 'three';

// Surface textures are painted on the GPU at start-up: nothing to download, and they tile.
export const L = {
  WALLPAPER: 0, CARPET: 1, CEILING: 2, CONCRETE: 3, TILE: 4, CIRCUS: 5, RUST: 6, PLANKS: 7,
  LAMP: 8, GOO: 9, PAINT: 10, NEON: 11, RUBBER: 12, SCREEN: 13,
  GRIME: 14, // not in the arrays: a small texture of its own
};
// metres covered by one repeat
export const SIZE = [2.7, 1.5, 1.2, 3, 1.2, 2.4, 2, 2, 1, 1.5, 1.2, 2.5, 0.6, 1];
const LAYERS = 14;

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
float n2(vec2 u,vec2 f){ u*=f; vec2 i=floor(u),w=fract(u); w=w*w*(3.-2.*w); // stretched noise that still tiles
  #define G(a) hh(mod(i+a,f)+f.yx*.37)
  return mix(mix(G(vec2(0)),G(vec2(1,0)),w.x),mix(G(vec2(0,1)),G(vec2(1,1)),w.x),w.y); }
vec2 cell(vec2 u,float f){ u*=f; vec2 i=floor(u),w=fract(u); vec2 o=vec2(9.,0.); // distance to the nearest scattered point, and that point's own number
  for(int y=-1;y<2;y++)for(int x=-1;x<2;x++){ vec2 g=vec2(x,y),c=mod(i+g,f),r=g+vec2(hh(c),hh(c+71.))-w; float d=dot(r,r); if(d<o.x) o=vec2(d,hh(c+13.)); } return vec2(sqrt(o.x),o.y); }
float dots(vec2 u,float f,float r,float keep){ vec2 k=cell(u,f); float q=r*(.35+.65*fract(k.y*17.)); return step(k.y,keep)*smoothstep(q,q*.55,k.x); }
// returns albedo, roughness and height for one texel. Stains are not painted here: gl.js places them by position, so they never repeat
void surf(vec2 u,out vec3 c,out float r,out float h){
  c=vec3(.5); r=.8; h=.5; float g=fbm(u,4.), g2=fbm(u+.31,9.), fine=n(u,240.);
  if(uLayer==0){ // wallpaper: worn print on fibrous paper, hung in strips, lifting in places
    float s=fract(u.x*18.); float stripe=smoothstep(.08,.12,s)-smoothstep(.88,.92,s), ink=.55+.45*smoothstep(.3,.55,g2+.12*(fine-.5));
    vec2 q=fract(vec2(u.x*18.,u.y*13.+floor(u.x*18.)*.5))-.5; float chev=smoothstep(.07,.03,abs(q.y+abs(q.x)*.7-.15))*step(abs(q.x),.34);
    float dot1=smoothstep(.09,.06,length(q-vec2(0.,-.25))), fib=n2(u,vec2(420.,150.))*.5+n2(u+.3,vec2(130.,380.))*.5;
    c=mix(vec3(.475,.40,.165),vec3(.585,.51,.25),mix(.5,stripe,ink)); c=mix(c,vec3(.36,.285,.10),max(chev,dot1)*.62*ink); c*=.9+.2*fib; c=mix(c,vec3(.60,.53,.33),.22*smoothstep(.55,.75,g));
    float seam=line(u.x*5.,.0045), lift=smoothstep(.03,.0,abs(fract(u.x*5.+.5)-.5))*smoothstep(.48,.7,n2(u,vec2(5.,9.)));
    float bub=smoothstep(.64,.86,n(u+.2,13.)), cre=smoothstep(.05,.0,abs(n(u+.6,8.)-.5))*smoothstep(.5,.72,g2);
    c*=1.-.45*seam; c*=1.+.08*cre; h=.45+.03*stripe+.05*chev*ink+.05*fib+.22*bub+.10*cre+.16*lift-.28*seam; r=.8-.16*max(chev,dot1)*ink+.06*fib;
  } else if(uLayer==1){ // office carpet: twisted loops, a few pulled or bleached
    vec2 k=cell(u,190.); float dome=clamp(1.-k.x*1.25,0.,1.), rows=.5+.5*sin(u.x*6.2832*95.); float tw=n2(u,vec2(300.,120.));
    c=mix(vec3(.225,.18,.095),vec3(.34,.275,.15),k.y)*(.42+.78*dome)*(.86+.22*rows)*(.8+.4*g2); c=mix(c,vec3(.16,.10,.07)*(.5+dome),step(.93,k.y)); c=mix(c,vec3(.42,.37,.25)*(.5+.6*dome),step(k.y,.05));
    h=.2+.6*dome+.1*tw; r=.97;
  } else if(uLayer==2){ // mineral-fibre ceiling tiles in a metal grid
    vec2 q=abs(fract(u*2.+.5)-.5), id=mod(floor(u*2.),2.); float e=min(q.x,q.y), bar=smoothstep(.0215,.0185,e), lip=smoothstep(.036,.025,e)*(1.-bar);
    float pin=dots(u,168.,.36,.42)*.8, worm=smoothstep(.06,.02,abs(n(u+id*.23,88.)-.5))*smoothstep(.62,.72,n(u+.4,104.))*.7;
    c=vec3(.565,.535,.465)*(.92+.10*g2+.07*fine); c*=1.-.5*max(pin*.75,worm*.8); c*=1.-.6*lip; vec3 metal=vec3(.50,.485,.44)*(.82+.25*g)*(1.-.35*smoothstep(.6,.75,n2(u,vec2(70.,64.))));
    c=mix(c,metal,bar); vec2 l=fract(u*2.)-.5; h=.52-.13*max(pin,worm)+.04*fine-.10*dot(l,l)-.22*lip+.26*bar; r=mix(.95,.42,bar);
  } else if(uLayer==3){ // poured concrete: pores, trowel marks, hairline cracks
    vec2 w=u+(vec2(n(u,5.),n(u+.4,5.))-.5)*.13+(vec2(n(u,31.),n(u+.4,31.))-.5)*.014; float cr=smoothstep(.010,.0,vor(w,3.))*smoothstep(.52,.70,n(u+.9,4.)); float seam=max(line(u.x,.0025),line(u.y*2.,.005)), pore=dots(u,64.,.30,.2)+dots(u+.5,150.,.4,.12)*.6;
    float tro=n2(u+g*.05,vec2(9.,70.))*.5+n2(u.yx,vec2(12.,90.))*.5; c=vec3(.315,.298,.275)*(.62+.52*g+.22*g2)*(.88+.22*tro); c*=.95+.1*fine; c*=1.-.72*max(cr,seam*.8); c*=1.-.5*clamp(pore,0.,1.);
    h=.5+.24*g2+.12*tro-.45*max(cr,seam*.8)-.30*clamp(pore,0.,1.)+.07*fine; r=.84-.12*tro;
  } else if(uLayer==4){ // glazed tile: each one set at its own slight angle, crazed with age
    vec2 t=u*8.,l=fract(t)-.5,k=mod(floor(t),8.); float id=hh(k); vec2 m=abs(l); float e=max(m.x,m.y), gr=smoothstep(.463,.478,e+.008*(fine-.5)), pill=smoothstep(.39,.47,e);
    vec2 cn=vec2(hh(k+4.)<.5?-.5:.5,hh(k+6.)<.5?-.5:.5); float chip=step(.86,hh(k+8.))*smoothstep(.17,.13,length(l-cn)+.05*(n(u,60.)-.5)); float cr=smoothstep(.035,.0,vor(u,34.))*step(.6,hh(k+5.))*.3, split=smoothstep(.03,.0,vor(u+(g-.5)*.1,5.))*step(.86,hh(k+2.));
    c=vec3(.585,.61,.555)*(.84+.22*id)*(.94+.12*g)*(1.-cr); c=mix(c,vec3(.17,.15,.115)*(.55+.9*g2),gr); c=mix(c,vec3(.42,.36,.28)*(.7+.5*fine),chip*(1.-gr)); c*=1.-.8*split*(1.-gr);
    h=.72-.5*gr-.14*pill-.32*chip-.3*split+dot(l,vec2(hh(k+3.),hh(k+9.))-.5)*.30*(1.-gr); r=mix(.13+.10*g2+.25*cr,.86,max(gr,chip));
  } else if(uLayer==5){ // circus canvas: heavy weave, sewn stripes, folds
    float sx=abs(fract(u.x*4.)-.5)-.25, s=smoothstep(.0,.02,sx), sew=smoothstep(.022,.012,abs(sx-.012))*step(.4,fract(u.y*90.)); float wv=(.5+.5*sin(u.x*6.2832*230.))*(.5+.5*sin(u.y*6.2832*230.));
    c=mix(vec3(.40,.022,.02),vec3(.57,.485,.36),s); c*=.62+.5*g+.18*wv; c=mix(c,vec3(.5,.42,.3),sew*.5); float fold=n2(u+g*.06,vec2(11.,2.)); c*=.82+.3*fold;
    float fade=smoothstep(.5,.8,g2); c=mix(c,vec3(dot(c,vec3(.33)))*vec3(1.15,1.,.85),fade*.35); h=.35+.14*wv+.42*fold-.1*smoothstep(.02,.0,abs(sx)); r=.92;
  } else if(uLayer==6){ // rusted metal
    float ru=smoothstep(.38,.62,g*.7+g2*.35); c=mix(vec3(.20,.20,.21),vec3(.30,.10,.035)*(.5+g2),ru); vec2 t=fract(u*4.)-.5;
    float rv=smoothstep(.06,.045,length(abs(t)-.42)); float seam=max(line(u.x*2.,.006),line(u.y*2.,.006)); c*=1.-.7*seam;
    h=.5+.25*rv+.18*ru*n(u,60.)-.4*seam; r=mix(.34,.88,ru);
  } else if(uLayer==7){ // planks: grain, knots, nail heads, worn edges
    float y=u.y*10.,id=mod(floor(y),10.),off=hh(vec2(id,3.)); vec2 l=vec2(fract(u.x*2.+off),fract(y)); float bx=min(l.x,1.-l.x),by=min(l.y,1.-l.y); float gap=max(smoothstep(.035,.015,by),smoothstep(.007,.003,bx)), worn=smoothstep(.16,.03,by);
    vec2 kn=vec2(u.x*2.+off,l.y)-vec2(floor(u.x*2.+off)+.25+.5*hh(vec2(id,21.)),.5); float kd=length(kn*vec2(5.,1.)), knot=step(.55,hh(vec2(id,5.)))*smoothstep(.34,.1,kd);
    float bend=u.y+.012*exp(-kd*kd*4.)*sign(kn.y)+.004*n2(u+off,vec2(7.,20.)); float gn=n2(vec2(u.x+off,bend),vec2(5.,170.))*.55+n2(vec2(u.x,bend),vec2(12.,420.))*.45;
    c=mix(vec3(.13,.075,.038),vec3(.36,.225,.12),gn)*(.62+.55*hh(vec2(id,7.))); c=mix(c,vec3(.075,.04,.022),knot*.75); c=mix(c,vec3(.33,.25,.17),worn*.28*g); c*=(.72+.5*g)*(1.-.9*gap);
    float nail=smoothstep(.10,.06,length(vec2((bx-.018)*14.,(abs(l.y-.5)-.28)*1.4))); c=mix(c,vec3(.10,.08,.07),nail); h=.62+.22*gn-.6*gap-.12*worn-.2*nail; r=.58+.3*gn-.2*nail;
  } else if(uLayer==8){ // light diffuser: ribbed plastic, two tubes behind it, dead flies in front of them
    vec2 t=u*40.; float p=abs(fract(t.x)-.5)+abs(fract(t.y)-.5), tb=exp(-pow((abs(u.y-.5)-.235)*9.,2.)), end=smoothstep(0.,.1,min(u.x,1.-u.x)); float fly=dots(u,11.,.10,.35)*.8+dots(u+.4,29.,.16,.12)*.7;
    c=vec3(.52+.62*tb*(.55+.45*end))*(.86+.2*p)*(.88+.2*g); c*=1.-.85*clamp(fly,0.,1.); h=p; r=.4;
  } else if(uLayer==9){ // goo
    float v=vor(u+g*.12,6.); c=vec3(.03,.002,.004)*(.4+g)+vec3(.12,.0,.004)*smoothstep(.09,.0,v)*g; h=.35+.8*g+.35*smoothstep(0.,.25,v); r=.09+.1*g2;
  } else if(uLayer==10){ // painted metal, tinted per object
    float sc=smoothstep(.72,.8,n(vec2(u.x*.08,u.y),220.))*smoothstep(.45,.6,g2); float chip=smoothstep(.72,.78,g*.55+n(u,70.)*.3+n(u,31.)*.22);
    c=vec3(.8)*(.7+.4*g); c=mix(c,vec3(.3,.22,.17),max(sc*.4,chip)); h=.6-.10*chip+.04*fine; r=.36+.4*chip+.15*g2;
  } else if(uLayer==11){ // arcade carpet
    c=vec3(.03,.015,.05); for(int k=0;k<14;k++){ float fk=float(k); vec2 p=vec2(hh(vec2(fk,1.)),hh(vec2(fk,2.))); vec2 d=abs(fract(u-p+.5)-.5); float a=hh(vec2(fk,3.))*6.28; vec2 e=mat2(cos(a),-sin(a),sin(a),cos(a))*(fract(u-p+.5)-.5);
      float m= k%3==0? smoothstep(.012,.006,abs(length(e)-.06)) : k%3==1? smoothstep(.012,.006,abs(e.y+.02*sin(e.x*60.)))*step(abs(e.x),.11) : smoothstep(.05,.045,abs(e.x)+abs(e.y));
      vec3 q= k%4==0?vec3(.6,.02,.25):k%4==1?vec3(.02,.35,.5):k%4==2?vec3(.55,.25,.02):vec3(.4,.02,.02); c=mix(c,q,m*.8); }
    float fib=n(u,320.); c*=(.45+.8*fib)*(.6+.6*g); r=.95; h=.4+.4*fib;
  } else if(uLayer==14){ // not a surface: the maps gl.js uses to age every other one
    float w=fbm(u+(vec2(g,g2)-.5)*.16,3.); c=vec3(clamp((fbm(u+.55,3.)-.485)*2.3+.5,0.,1.),clamp((w-.485)*2.5+.5,0.,1.),smoothstep(.25,.85,n2(u,vec2(44.,3.))*.55+n2(u+.3,vec2(118.,5.))*.45));
    r=dots(u,60.,.3,.3); h=.4+.3*fine+.35*n(u,97.)+.25*n(u+.7,41.);
  } else if(uLayer==13){ // an arcade screen left in attract mode
    vec2 p=floor(u*vec2(72.,60.)), k=floor(p/vec2(12.,10.)), q=mod(p,vec2(12.,10.))-vec2(2.,1.); float in1=step(0.,q.x)*step(q.x,7.)*step(0.,q.y)*step(q.y,7.), m=min(q.x,7.-q.x);
    float bug=in1*step(.42,hh(vec2(m,q.y)+vec2(k.y*3.,7.)))*step(1.5,k.y)*step(.12,hh(k+3.)), star=step(.988,hh(p+5.)), shipp=step(abs(p.x-40.),max(0.,4.-abs(p.y-5.)*1.6))*step(abs(p.y-5.),2.5), txt=step(.5,hh(p*vec2(1.,1.)+9.))*step(abs(p.y-13.),1.5)*step(abs(p.x-36.),13.);
    vec2 f=fract(u*vec2(72.,60.))-.5; c=vec3(.02+.9*max(max(bug,shipp),max(star*.5,txt*.7)))*(1.-1.1*dot(f,f)); c*=.8+.4*g; r=.25; h=.5;
  } else { // rubber / plastic, tinted per object
    c=vec3(.8)*(.82+.25*g); h=.5+.25*n(u,90.)+.12*g2; r=.5+.2*g2;
  }
}
void main(){
  vec3 c; float r,h; surf(vUv,c,r,h);
  if(uMode==2){ o=vec4(c,h); return; }
  if(uMode==0){ o=vec4(sqrt(clamp(c,0.,1.)),clamp(r,.04,1.)); return; }
  o=vec4(h,h,h,1.);
}`;

const NORMAL = /* glsl */ `
precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D uH; uniform float uPx;
void main(){ float h=texture(uH,vUv).r; vec2 d=vec2(h-texture(uH,fract(vUv+vec2(uPx,0.))).r,h-texture(uH,fract(vUv+vec2(0.,uPx))).r)*(.0043/uPx); o=vec4(clamp(d*.5+.5,0.,1.),h,1.); }`;

export function paintTextures(renderer, { aniso = 4, relief = 512 } = {}) {
  const mat = (fragmentShader, uniforms) => new THREE.RawShaderMaterial({
    glslVersion: THREE.GLSL3, fragmentShader, uniforms, depthTest: false, depthWrite: false,
    vertexShader: 'in vec3 position; in vec2 uv; out vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }',
  });
  const NS = relief;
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
  const grime = new THREE.WebGLRenderTarget(512, 512, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter }); grime.texture.wrapS = grime.texture.wrapT = THREE.RepeatWrapping;
  paint.uniforms.uLayer.value = L.GRIME; paint.uniforms.uMode.value = 2; draw(paint, grime, 0);
  renderer.setRenderTarget(null);
  height.dispose(); quad.geometry.dispose(); paint.dispose(); bump.dispose();
  return { albedo: albedo.texture, normal: normal.texture, grime: grime.texture };
}
