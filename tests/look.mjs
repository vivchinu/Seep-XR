// Development helper: draws the running game from several free cameras at once, for checking models and poses.
// views: [{ from:[x,y,z], at:[x,y,z], fov }] in world space, or { hand: 0|1, from, at } relative to a hand.
export function sheet(views, { cols = Math.ceil(Math.sqrt(views.length)), hud = false } = {}) {
  const { THREE: T, renderer: r } = window.dev, g = window.game, W = innerWidth, H = innerHeight, rows = Math.ceil(views.length / cols), keep = g.fx.quad.visible; if (!hud) g.fx.quad.visible = false;
  r.setRenderTarget(null); r.autoClear = false; r.setScissorTest(false); r.clear(); r.setScissorTest(true);
  views.forEach((v, i) => {
    const w = W / cols, h = H / rows, x = (i % cols) * w, y = H - (((i / cols) | 0) + 1) * h, c = new T.PerspectiveCamera(v.fov || 40, w / h, 0.005, 60), a = new T.Vector3(...v.from), b = new T.Vector3(...v.at), up = new T.Vector3(...(v.up || [0, 1, 0]));
    if (v.hand !== undefined) { const o = g.player.hands[v.hand]; a.applyQuaternion(o.quat).add(o.pos); b.applyQuaternion(o.quat).add(o.pos); up.applyQuaternion(o.quat); }
    c.position.copy(a); c.up.copy(up); c.lookAt(b); c.updateMatrixWorld(true); r.setViewport(x, y, w, h); r.setScissor(x, y, w, h); r.clear(); r.render(g.scene, c);
  });
  r.setScissorTest(false); r.setViewport(0, 0, W, H); r.autoClear = true; g.fx.quad.visible = keep; return views.length;
}
/** Film strip: n frames of the running game, `gap` seconds apart, seen by the camera `cam()` returns ({ from, at, fov }). */
export function film(n, gap, cam, { cols = Math.ceil(Math.sqrt(n)), before, light = true } = {}) {
  const { THREE: T, renderer: r, U, tick } = window.dev, g = window.game, W = innerWidth, H = innerHeight, rows = Math.ceil(n / cols), w = W / cols, h = H / rows;
  r.setRenderTarget(null); r.autoClear = false; r.setScissorTest(false); r.clear();
  for (let i = 0; i < n; i++) {
    if (i) for (let k = 0; k < Math.round(gap * 72); k++) { before?.(); tick(1 / 72); } const v = cam(i), x = (i % cols) * w, y = H - (((i / cols) | 0) + 1) * h, c = new T.PerspectiveCamera(v.fov || 40, w / h, 0.005, 60), q = g.fx.quad.visible; c.position.set(...v.from); c.lookAt(...v.at); c.updateMatrixWorld(true);
    if (light) { U.uPt.value[0].set(v.from[0], v.from[1] + 0.8, v.from[2], 9); U.uPtCol.value[0].set(3.2, 2.9, 2.6); U.uPt.value[1].set(v.at[0] * 2 - v.from[0], 2.3, v.at[2] * 2 - v.from[2], 7); U.uPtCol.value[1].set(1.8, 0.35, 0.25); }
    g.fx.quad.visible = false; r.setScissorTest(true); r.setViewport(x, y, w, h); r.setScissor(x, y, w, h); r.clear(); r.render(g.scene, c); g.fx.quad.visible = q; r.setScissorTest(false);
  }
  r.setViewport(0, 0, W, H); r.autoClear = true; return n;
}
export const ROOMS = [[32, 55, 0, 0], [33.4, 59.6, 2.6, -0.12], [21, 52.6, 0.9, 0], [10, 39.6, 0.5, 0], [8.5, 15.6, -0.5, 0], [33.5, 35.4, 0.35, 0]];
/** Visits a list of [x, z, yaw, pitch] and shows what the player would see there, side by side. */
export async function tour(spots = ROOMS, { lamp = true, secs = 0.7, before } = {}) {
  const T = await import('/tests/playthrough.mjs?w=1'), pics = [], g = window.game;
  for (const [x, z, yaw, pitch = 0] of spots) { T.tp(x, z, yaw, pitch, 0.02); g.player.lamp = lamp; g.seep.wait = 99; g.walls.grabCd = 99; before?.(); window.dev.step(secs); pics.push(await createImageBitmap(window.dev.renderer.domElement)); }
  document.getElementById('cmp')?.remove(); const o = document.createElement('canvas'), W = 1536, H = 1152; o.id = 'cmp'; o.width = W; o.height = H; o.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;z-index:99'; o.onclick = () => o.remove(); const c = pics.length > 4 ? 3 : pics.length > 1 ? 2 : 1, r = Math.ceil(pics.length / c), q = o.getContext('2d');
  pics.forEach((p, i) => { const w = W / c, h = H / r, s = Math.max(w / p.width, h / p.height), sw = w / s, sh = h / s; q.drawImage(p, (p.width - sw) / 2, (p.height - sh) / 2, sw, sh, (i % c) * w, ((i / c) | 0) * h, w - 3, h - 3); }); document.body.append(o); return pics.length;
}
/** What one headset frame costs the graphics card here, in ms: two eyes at Quest size with 4x smoothing. Only good for comparing versions on the same PC. */
export async function cost(spots = ROOMS, n = 8, reps = 4) {
  const T = await import('/tests/playthrough.mjs?w=1'), { THREE: H, renderer: r, shadow } = window.dev, g = window.game, gl = r.getContext(), out = [], px = new Uint8Array(4), rt = new H.WebGLRenderTarget(1680, 1760, { samples: 4 }), cam = new H.PerspectiveCamera(100, 1680 / 1760, 0.05, 70);
  const pass = (k) => { for (let i = 0; i < k; i++) { shadow?.render(g.scene); r.setRenderTarget(rt); for (const x of [-0.032, 0.032]) { cam.position.copy(g.player.head); cam.quaternion.copy(g.camera.getWorldQuaternion(new H.Quaternion())); cam.translateX(x); cam.updateMatrixWorld(true); r.clear(); r.render(g.scene, cam); } } r.setRenderTarget(null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); };
  for (const [x, z, yaw, pitch = 0] of spots) { T.tp(x, z, yaw, pitch, 0.02); g.player.lamp = true; g.seep.wait = 99; g.walls.grabCd = 99; window.dev.step(0.3); pass(4); r.info.reset(); pass(1); const c = [r.info.render.calls, r.info.render.triangles]; let best = 1e9; for (let k = 0; k < reps; k++) { const t = performance.now(); pass(n); best = Math.min(best, (performance.now() - t) / n); } out.push([+best.toFixed(1), ...c]); } rt.dispose(); return out;
}
