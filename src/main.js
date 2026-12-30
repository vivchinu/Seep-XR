import * as THREE from 'three';
import { paintTextures } from './core/textures.js';
import { U } from './core/gl.js';
import { Input } from './player/input.js';
import { Audio } from './audio/audio.js';
import { loadAssets } from './monsters/assets.js';
import { Game, DIFF } from './game.js';
import { Osd } from './fx/osd.js';
import { Tape } from './fx/tape.js';
import { timecode } from './fx/recorder.js';
import { TorchShadow } from './fx/shadow.js';
import { Grade } from './fx/lut.js';

const Q = new URLSearchParams(location.search), $ = (s) => document.querySelector(s);
if (Q.has('tick') && import.meta.env.DEV) window.requestAnimationFrame = (f) => setTimeout(() => f(performance.now()), 13); // keeps running in a hidden window
if (Q.has('emu') && import.meta.env.DEV) { // a fake Quest 3 for testing on a PC
  const { XRDevice, metaQuest3 } = await import('iwer'); window.xrDevice = new XRDevice(metaQuest3); window.xrDevice.installRuntime({ forceInstall: true });
}
const canvas = $('#view'), renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: Q.has('dev') });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75)); renderer.setSize(innerWidth, innerHeight); renderer.outputColorSpace = THREE.LinearSRGBColorSpace; // shaders encode sRGB themselves
renderer.autoClear = true; renderer.setClearColor(0x000000, 1); renderer.info.autoReset = false;
renderer.xr.enabled = true; renderer.xr.setReferenceSpaceType('local-floor'); renderer.xr.setFoveation(1);
const camera = new THREE.PerspectiveCamera(78, innerWidth / innerHeight, 0.04, 70), rig = new THREE.Group(); camera.rotation.order = 'YXZ'; rig.add(camera);
const input = new Input(renderer, camera, rig, canvas), audio = new Audio();
const options = { turn: 'snap', vignette: true, calm: matchMedia('(prefers-reduced-motion: reduce)').matches, ...DIFF.hunted };
await document.fonts.load('88px VT323').catch(() => {}); // the display is drawn once, so the font has to be there first
const osd = new Osd(camera), tape = new Tape(renderer, U);
let game, assets, paused = false, manual = false, last = 0;

const bar = $('#bar'), status = $('#status');
const small = /OculusBrowser|Quest|Android|Mobile/i.test(navigator.userAgent), tex = paintTextures(renderer, small ? {} : { aniso: 8, relief: 1024 }), shadow = new TorchShadow(renderer, U), grade = new Grade(THREE, U); U.uAlb.value = tex.albedo; U.uGrime.value = tex.grime; U.uNrm.value = tex.normal;
const make = (seed = Q.has('seed') ? +Q.get('seed') : (Math.random() * 1e6) | 0) => { game?.dispose(); game = new Game({ renderer, camera, rig, input, audio, assets, options, seed, osd }); window.game = game; };
try { assets = await loadAssets(import.meta.env.BASE_URL, (f) => { bar.style.transform = `scaleX(${f})`; }); make(); document.body.classList.add('ready'); } catch (e) { console.error(e); status.textContent = 'The level could not load. Check the connection and reload the page.'; throw e; }

const vr = $('#vr'), pc = $('#pc'); let vrOk = false;
if (navigator.xr) vrOk = await navigator.xr.isSessionSupported('immersive-vr').catch(() => false);
if (vrOk) { vr.disabled = false; status.textContent = ''; } else { vr.hidden = true; pc.classList.add('main'); status.textContent = isSecureContext ? 'No VR headset found here. Open this page in the Quest 3 browser to play in VR.' : 'VR needs a secure (https) address. See the README for how to open this on your Quest.'; }

// a headset draws everything twice, so it gets a lighter version of the extras
const readOptions = (vrNow = false) => { const f = new FormData($('#opts')); if (!renderer.xr.isPresenting) renderer.xr.setFramebufferScaleFactor(f.get('pic') === 'fast' ? 0.72 : 1); const fast = vrNow && f.get('pic') === 'fast'; U.uDetail.value = fast ? 0 : vrNow ? 0.6 : 1; shadow.on = !fast; options.turn = f.get('turn'); options.calm = f.get('flash') === 'reduced'; options.vignette = f.get('vig') === 'on'; options.finder = f.get('find') === 'on'; Object.assign(options, DIFF[f.get('diff')]); };
if (options.calm) $('[name=flash][value=reduced]').checked = true;
// film looks change the picture behind the menu at once, so you can choose by eye
const looks = $('#opts').elements.lut, cube = $('#cube'), cubeName = $('#cubename'); let look = 'sick';
const pick = (id) => { look = id; looks.value = id; grade.set(id); };
$('#looks').addEventListener('change', () => { if (looks.value !== 'file') return pick(looks.value); if (grade.custom) pick('file'); else { looks.value = look; cube.click(); } });
cubeName.parentElement.addEventListener('click', () => { if (look === 'file') cube.click(); }); // choosing it a second time swaps the file
cube.addEventListener('change', async () => {
  const f = cube.files[0]; cube.value = ''; if (!f) return;
  try { if (f.size > 6e7) throw new Error('This file is too large to be a .cube LUT.'); const c = grade.load(await f.text()); cubeName.textContent = (c.name || f.name.replace(/\.cube$/i, '')).slice(0, 24); pick('file'); status.textContent = ''; } catch (e) { status.textContent = `${e.message} The film look has not changed.`; }
});
const wakeAudio = async (note) => { if (audio.ready) return audio.ctx.resume(); note.textContent = 'Waking it up...'; try { await audio.start(); } catch (e) { console.error('Playing without sound:', e); } };
const launch = () => { if (game.phase !== 'menu') return; game.startAudio(); game.begin(); };

const held = () => { status.textContent = 'The recording is paused.'; document.body.classList.add('held'); $('#tc').textContent = timecode(game.fx.rec.rec); };

vr.onclick = async () => {
  readOptions(true); vr.disabled = true; const sound = wakeAudio(status);
  try {
    const s = await navigator.xr.requestSession('immersive-vr', { optionalFeatures: ['local-floor', 'bounded-floor', 'layers'] });
    s.addEventListener('end', () => { document.body.classList.remove('playing'); vr.disabled = false; vr.textContent = 'Return to VR'; held(); paused = true; audio.pause(true); const h = game.player.head; game.player.saved = { x: h.x, z: h.z }; });
    s.addEventListener('visibilitychange', () => { paused = s.visibilityState !== 'visible'; audio.pause(paused); });
    await renderer.xr.setSession(s); try { await s.updateTargetFrameRate?.(s.supportedFrameRates?.includes(72) ? 72 : s.supportedFrameRates?.[0]); } catch { /* the headset keeps its default */ }
    document.body.classList.add('playing'); await sound; paused = false; status.textContent = ''; game.player.calib = 0.6; launch();
  } catch (e) { console.error(e); vr.disabled = false; status.textContent = 'VR did not start. Close other VR apps and try again.'; }
};
pc.onclick = async () => { readOptions(); pc.disabled = true; await wakeAudio(status); status.textContent = ''; pc.disabled = false; canvas.requestPointerLock?.(); document.body.classList.add('playing'); paused = false; launch(); };
input.onLock = (on) => { if (renderer.xr.isPresenting) return; paused = !on && game.phase !== 'menu'; audio.pause(paused); document.body.classList.toggle('playing', on || !paused); if (paused) { pc.textContent = 'Resume'; held(); } };
canvas.addEventListener('click', () => { if (!renderer.xr.isPresenting && !input.locked && !paused && game.phase !== 'menu') canvas.requestPointerLock?.(); });
addEventListener('resize', () => { if (renderer.xr.isPresenting) return; camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75)); renderer.setSize(innerWidth, innerHeight); });

function step(dt) {
  const p = game.player; if (p.calib > 0 && input.xr) { p.calib -= dt; if (p.calib <= 0) { const y = camera.position.y; p.lift = y < 1.35 && y > 0.3 ? 1.6 - y : 0; rig.position.y = p.lift; if (game.phase === 'menu' || game.phase === 'intro') game.begin(); else if (p.saved) p.teleport(p.saved.x, p.saved.z, Math.atan2(-p.fwd.x, -p.fwd.z)); } } // seated players are raised to standing height
  if (game.phase === 'won' && (input.hands[1].aDown || input.hands[0].aDown)) { const lift = p.lift || 0; make((Math.random() * 1e6) | 0); game.player.lift = lift; rig.position.y = lift; game.startAudio(); game.begin(); }
  game.update(dt); grade.update(dt, game.threat);
}
function draw() { renderer.info.reset(); shadow.render(game.scene); if (renderer.xr.isPresenting) renderer.render(game.scene, camera); else tape.render(game.scene, camera, Math.min(1, game.threat * 0.7 + (game.phase === 'dead' ? 1 : 0)), options.calm); }
let pace = 0.0139, paceT = 0; // if the headset cannot keep up, drop the torch's shadows, then the fine surface detail, before the player feels it
function frame(t) {
  const raw = (t - last) / 1000 || 0.016, dt = Math.min(0.05, raw); last = t; if (manual) return;
  if (renderer.xr.isPresenting && !paused && raw < 0.2) { pace += (raw - pace) * 0.02; paceT += raw; if (paceT > 6 && pace > 1 / 63) { if (shadow.on) shadow.on = false; else U.uDetail.value = 0; paceT = 0; } }
  if (!paused) step(dt); draw();
}
renderer.setAnimationLoop(frame);
// deterministic stepping for tests: advances the game without waiting for real time
window.dev = { step: (secs, dt = 1 / 60) => { manual = true; for (let k = 0; k < secs / dt; k++) step(dt); draw(); return { calls: renderer.info.render.calls, tris: renderer.info.render.triangles }; }, tick: (dt) => { manual = true; step(dt); }, live: () => { manual = false; }, hold: () => { manual = true; }, get game() { return game; }, audio, input, renderer, options, THREE, U, shadow, grade, launch: () => { launch(); document.body.classList.add('playing'); } };
