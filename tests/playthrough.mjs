// Plays the whole game through the real keyboard controls, stepping time by hand.
// Dev server only. In the browser console:  (await import('/tests/playthrough.mjs')).run()
import { mazeBot, gunBot, swimBot } from './bots.mjs';
import { CABS } from '/src/world/props.js';

const DT = 1 / 60;
export async function run({ calm = true, until = 'won', log = [] } = {}) {
  const { dev } = window, I = dev.input, g = dev.game, P = g.player, note = (s) => log.push(`${g.clock.toFixed(0)}s ${s}`);
  const keys = (...k) => { I.keys.clear(); for (const c of k) I.keys.add(c); };
  const face = (x, y, z) => { const h = P.head; I.yaw = Math.atan2(-(x - h.x), -(z - h.z)); I.pitch = Math.atan2(y - h.y, Math.hypot(x - h.x, z - h.z)); };
  class Died extends Error {} const deaths = {}; let grabs = 0, was = null, tap = 0; const free = () => { if (P.held !== was) { was = P.held; if (was) grabs++; } if (P.held && tap++ % 9 === 0) I.hit.add('KeyE'); }; const tick = (n = 1) => { for (let k = 0; k < n; k++) { free(); dev.tick(DT); if (g.phase === 'dead') { const k2 = g.killer; deaths[k2] = (deaths[k2] || 0) + 1; note(`killed by ${k2}`); keys(); let t = 0; while (g.phase === 'dead' && t++ < 600) dev.tick(DT); if (g.phase === 'dead') fail('no respawn'); throw new Died(k2); } } };
  const fail = (m) => { throw new Error(`${m} | phase ${g.phase} at ${P.head.x.toFixed(1)},${P.head.z.toFixed(1)} goal "${g.goals().text}" | ${log.slice(-6).join(' / ')}`); };
  const press = (it) => { while (P.held) tick(1); face(it.pos.x, it.pos.y, it.pos.z); tick(2); if (g.interact.hot !== it) fail(`cannot reach "${typeof it.label === 'function' ? it.label() : it.label}"`); I.hit.add('KeyE'); I.keys.add('KeyE'); tick(1); I.keys.delete('KeyE'); tick(14); };
  // turn round and flash whatever is chasing us
  let fights = 0; const defend = () => { const P2 = P.head, foes = [...g.mimics.filter((m) => m.state === 'chase' && m.dist() < 4).map((m) => m.c.root.position), ...g.seep.bodies.filter((b) => !b.gone && b.up && b.stun <= 0 && b.disguise < 0.5 && b.dist() < 4 && g.seep.hunting).map((b) => ({ x: b.x, z: b.z })), ...(g.top.state === 'chase' && g.top.stun <= 0 && g.top.dist() < 4 ? [g.top.c.root.position] : [])]; if (!foes.length || P.burstCd > 0 || P.battery < 0.3) return false; const q = foes.sort((a, b) => Math.hypot(a.x - P2.x, a.z - P2.z) - Math.hypot(b.x - P2.x, b.z - P2.z))[0]; if (g.cab) { I.hit.add('KeyQ'); keys(); tick(1); } const y = I.yaw, pi = I.pitch; face(q.x, 1.2, q.z); keys(); tick(1); keys('Mouse0'); tick(2); keys(); I.yaw = y; I.pitch = pi; fights++; return true; };
  const near = (p, r = 0.02) => g.interact.items.find((q) => q.on() && q.pos.distanceTo(p) < r);
  // walk where the wrist arrow points until `done`
  const follow = (what, done, max = 150) => {
    let t = 0, stuck = 0, lx = 0, lz = 0, n = 0, p = P.head; while (!done()) {
      t += DT; defend(); if (n++ % 6 === 0) p = g.hud().target || p; if (t > max) fail(`never got to: ${what}`); 
      const cab = g.cabin, wait = g.level.map.zone[(P.head.z | 0) * g.level.map.n + (P.head.x | 0)] === DRAIN && (cab.awake || cab.state === 'waking');
      I.yaw = Math.atan2(-(p.x - P.head.x), -(p.z - P.head.z)) + (stuck > 0.7 ? Math.sin(t * 5) * 1.4 : 0); I.pitch = 0; if (wait) keys(); else keys('KeyW', ...(run_ || g.hunt > 0.3 ? ['ShiftLeft'] : []), ...(P.battery < 0.7 ? ['KeyR'] : [])); tick(1);
      stuck = Math.hypot(P.head.x - lx, P.head.z - lz) < 0.01 && !wait ? stuck + DT : Math.max(0, stuck - DT * 2); lx = P.head.x; lz = P.head.z; } keys(); note(`${what} (${t.toFixed(0)}s walk)`);
  };
  let run_ = false; const DRAIN = g.level.map.Z?.DRAIN ?? (await import('/src/world/map.js')).Z.DRAIN; g.level.map.n = (await import('/src/world/map.js')).N;
  const stand = (x, z) => { let t = 0; while (Math.hypot(P.head.x - x, P.head.z - z) > 0.12 && (t += DT) < 6) { const wait = P.zone() === DRAIN && (g.cabin.awake || g.cabin.state === 'waking'); I.yaw = Math.atan2(-(x - P.head.x), -(z - P.head.z)); I.pitch = 0; if (wait) { keys(); t -= DT; } else keys('KeyW'); defend(); tick(1); } keys(); tick(4); };
  const cabinet = (k, bot) => { const c = g.cabs[k], cfg = CABS[k]; stand(cfg.x + Math.sin(cfg.ry) * 0.95, cfg.z + Math.cos(cfg.ry) * 0.95); for (let n = 0; n < 14 && !c.won; n++) { press(near(c.btn.position)); if (!c.playing) fail(`${k} did not start`); let t = 0; const b = bot(Math.random); while (c.playing && t < 130) { t += DT; if (defend()) { note(`fought at ${k}`); break; } const q = c.count > 0 || c.hold || c.game.state !== 'play' ? { x: 0, y: 0 } : b(c.game, t); keys(...(q.x > 0.3 ? ['KeyD'] : q.x < -0.3 ? ['KeyA'] : []), ...(q.y > 0.3 ? ['KeyS'] : q.y < -0.3 ? ['KeyW'] : []), ...(q.btn ? ['Space'] : []));
          if (q.aim) { const s = c.screen; const v = s.localToWorld(new dev.THREE.Vector3((q.aim.x / 256 - 0.5) * 0.56, (0.5 - q.aim.y / 216) * 0.47, 0)); face(v.x, v.y, v.z); I.keys.add('Mouse0'); } else if (k !== 'carnival') face(c.screen.position.x, c.screen.position.y, c.screen.position.z); tick(1);  } } keys(); if (!c.won) fail(`${k} not won`); note(`won ${k} after ${c.tries} tries`); tick(30); press(near(c.core.position)); if (!c.taken) fail('core not taken'); };

  const tryhard = (f, n = 25) => { for (let k = 0; k < n; k++) { try { return f(); } catch (e) { if (!(e instanceof Died)) throw e; } } fail(`gave up after ${n} deaths`); };
  if (g.phase === 'menu') dev.launch(); I.pitch = I.yaw = 0; let t = 0; while (g.phase === 'intro' && t < 20) { t += DT; if (g.lift.k > 0.9) keys('KeyW'); tick(1); } keys(); if (g.phase !== 'explore') fail('intro did not end'); note('left the lift');
  if (calm) { g.seep.wait = 1e9; g.scareT = 1e9; }
  const jobs = { arcade() {
    if (!g.breakers.done) { follow('breaker room', () => Math.hypot(P.head.x - 21.5, P.head.z - 53) < 0.7); stand(21.5, 53); const B = g.breakers; let pick; for (let m = 1; m < 64; m++) if (B.v.reduce((a, n, i) => a + (m >> i & 1 ? n : 0), 0) === B.target) pick = m; const lev = g.interact.items.filter((q) => typeof q.label === 'function' && /AMPS/.test(q.label())); for (let i = 0; i < 6; i++) if (pick >> i & 1) press(lev[i]); if (!B.done) fail('breakers'); note('power restored'); }
    follow('SEEP-MAN', () => Math.hypot(P.head.x - 5.5, P.head.z - 38) < 1); cabinet('arcade', () => mazeBot(true)());
  }, carnival() {
    follow('organ', () => Math.hypot(P.head.x - 56, P.head.z - 35) < 0.8); const O = g.organ; const pad = (i) => { stand(O.pads[i].p.x, O.pads[i].p.z + 0.75); press(near(O.pads[i].p)); }; pad(1); let guard = 0; while (!O.done && guard++ < 6000) { if (O.state === 'listen') pad(O.seq[O.k]); else { defend(); keys(...(P.battery < 0.95 ? ['KeyR'] : [])); tick(1); } } if (!O.done) fail('organ'); note('organ solved');
    follow('HEADLINERS', () => Math.hypot(P.head.x - 61.5, P.head.z - 34.6) < 1); cabinet('carnival', (R) => gunBot(0.45, 20, 0.04)(R)); run_ = true; let e = 0; while (g.top.state === 'wake' && e < 4) { e += DT; P.stamina = 1; const p = g.path; I.yaw = Math.atan2(-(p.x - P.head.x), -(p.z - P.head.z)); keys('KeyW', 'ShiftLeft'); tick(1); } note(`big top: ${g.top.state}, ${g.top.dist().toFixed(1)} m behind`);
  }, drain() {
    follow('keypad', () => Math.hypot(P.head.x - 5, P.head.z - 11.2) < 0.8); stand(4.85, 11.2); for (const n of g.keypad.code) { const key = g.interact.items.filter((q) => q.r === 0.036)[n - 1]; press(key); } if (!g.keypad.done) fail('keypad'); note('keypad open'); cabinet('drain', (R) => swimBot(0.1, 10)(R));
  } };
  while (!(g.done.arcade && g.done.carnival && g.done.drain)) { g.hud(); const s = g.goals().text, k = /ARCADE/.test(s) ? 'arcade' : /ORGAN|HEAD/.test(s) ? 'carnival' : 'drain'; tryhard(() => { if (!g.done[k]) jobs[k](); }); note(`core from ${k}, carried ${g.carried}`); if (until === k) return log; }
  run_ = true; const D = g.gate; tryhard(() => { if (D.open) return; follow('gate', () => Math.hypot(P.head.x - 32.6, P.head.z - 16.8) < 0.7); stand(32.6, 16.75); while (g.socketed < 3) press(near(D.pos)); if (!D.open) fail('gate'); note('gate open'); tick(240); });
  tryhard(() => follow('the source', () => g.phase === 'finale')); if (calm) g.rise = 1e9; if (until === 'finale') return log;
  const AT = [[29.1, 11], [43.9, 11], [42.2, 4.9]]; let need = 1; while (g.phase === 'finale') tryhard(() => {
    if (g.phase !== 'finale') return;     let id = -1; follow(`valve ${need++}`, () => { if (calm) g.rise = 1e9; id = AT.findIndex(([x, z], k) => !g.source.valves[k].done && Math.hypot(P.head.x - x, P.head.z - z) < 1.1); return id >= 0; }, 40); const v = g.source.valves[id]; stand(...AT[id]);
    face(v.p.x, v.p.y, v.p.z); let q = 0; while (!v.done && q < 30) { if (defend()) { stand(...AT[id]); } q += DT; keys('KeyE'); face(v.p.x, v.p.y, v.p.z); tick(1); } keys(); if (!v.done) fail(`valve ${id}`); note(`valve ${id} shut in ${q.toFixed(1)}s`);
  });
  if (until === 'escape') return log; if (calm) g.escGrace = 1e9; let L = null; tryhard(() => { follow('the lift', () => P.head.z > 64.3, 90); stand(34, 64.5); note(`${g.escT.toFixed(0)}s left`); press(g.interact.items.find((q) => q.label === 'CLOSE THE DOORS')); }); void L; if (g.phase !== 'lift') fail('lift button'); t = 0; while (g.phase === 'lift' && t < 40) { t += DT; tick(1); } if (g.phase !== 'won') fail('ending'); note(`ending reached, clock ${g.clock.toFixed(0)}s, deaths ${g.deaths} ${JSON.stringify(deaths)}, fights ${fights}, grabbed ${grabs} times`); return log;
}

/** Drop the player somewhere and look around, with the wandering monster parked. For screenshots. */
export function tp(x, z, yaw, pitch = 0, secs = 0.5) { const { dev } = window, g = dev.game; if (g.phase === 'menu') { dev.launch(); dev.step(10); } if (g.phase === 'intro') g.phase = 'explore'; g.seep.wait = g.scareT = 1e9; for (const k of 'abcd') g.said[k] = 1; g.fx.txtT = 0.01; g.player.teleport(x, z, yaw); dev.input.pitch = pitch; g.player.battery = 1; return dev.step(secs); }
