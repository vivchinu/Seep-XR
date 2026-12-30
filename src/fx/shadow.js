import * as THREE from 'three';

const SIZE = 1024, LAYER = 7, NEAR = 0.09, FAR = 17, at = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), side = new THREE.Vector3(1, 0, 0), c = new THREE.Vector3();
const twins = new WeakMap();
// The same vertex shader as the real material, so skinned, instanced and liquid bodies all cast the shape you see.
function twin(m) {
  let t = twins.get(m); if (t) return t;
  const cut = m.uniforms.uCut?.value > 0;
  t = new THREE.ShaderMaterial({ uniforms: m.uniforms, defines: m.defines, vertexShader: m.vertexShader, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1.5, polygonOffsetUnits: 4,
    fragmentShader: cut ? 'uniform sampler2D map; uniform float uCut; varying vec2 vUv; void main(){ if(texture(map,vUv).a<uCut) discard; gl_FragColor=vec4(1.); }' : 'void main(){ gl_FragColor=vec4(1.); }' });
  twins.set(m, t); return t;
}

/** Real shadows for the torch: once a frame the level is drawn from the lens, depth only. */
export class TorchShadow {
  constructor(renderer, U) {
    this.r = renderer; this.U = U; this.on = true; this.cam = new THREE.PerspectiveCamera(64, 1, NEAR, FAR); this.cam.layers.set(LAYER); this.list = []; this.kept = [];
    const d = new THREE.DepthTexture(SIZE, SIZE, THREE.UnsignedIntType); d.compareFunction = THREE.LessEqualCompare; d.minFilter = d.magFilter = THREE.LinearFilter;
    this.rt = new THREE.WebGLRenderTarget(SIZE, SIZE, { depthTexture: d, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); U.uShMap.value = d;
    renderer.setRenderTarget(this.rt); renderer.clear(); renderer.setRenderTarget(null); // it has to exist before the first frame, lit or not: a shader that names a missing shadow map draws nothing
  }
  render(scene) {
    const { U, cam, r, list, kept } = this, col = U.uFlCol.value, dir = U.uFlDir.value, pos = U.uFlPos.value; U.uShOn.value = 0; if (!this.on || col.x + col.z < 0.001) return;
    cam.fov = Math.min(110, Math.acos(U.uFlCone.value.x) * 114.6 + 3); cam.position.copy(pos); cam.up.copy(Math.abs(dir.y) > 0.95 ? side : up); cam.lookAt(at.copy(pos).add(dir)); cam.updateProjectionMatrix(); cam.updateMatrixWorld(true);
    list.length = kept.length = 0;
    scene.traverseVisible((o) => {
      const m = o.material; if (!o.isMesh || !m.isShaderMaterial || m.transparent || !m.depthWrite || o.userData.noShadow) return;
      if (!o.frustumCulled && !o.geometry.isInstancedBufferGeometry) { c.setFromMatrixPosition(o.matrixWorld).sub(pos); const d = c.length(); if (d > FAR + 3 || (d > 4 && c.dot(dir) < d * 0.35)) return; } // creatures skip the engine's own test, so do it here
      o.layers.enable(LAYER); list.push(o); kept.push(m); o.material = twin(m);
    });
    const rt = r.getRenderTarget(), xr = r.xr.enabled; r.xr.enabled = false; r.setRenderTarget(this.rt); r.clear(); r.render(scene, cam); r.xr.enabled = xr; r.setRenderTarget(rt);
    for (let k = 0; k < list.length; k++) { list[k].material = kept[k]; list[k].layers.disable(LAYER); }
    U.uShMat.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); U.uShOn.value = 1;
  }
}
