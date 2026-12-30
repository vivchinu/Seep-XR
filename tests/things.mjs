// Uses every loose thing and every weakness once, through the keyboard and mouse controls. Dev server only.
// In the browser console, on ?dev&tick&seed=7:  (await import('/tests/things.mjs')).run()
const DT = 1 / 60;
import { bfs } from '/src/world/map.js';
export function kit() {
  const { dev } = window, g = dev.game, I = dev.input, P = g.player, S = g.seep, T = g.things, L = S.lead;
  const tick = (secs, f) => { for (let t = 0; t < secs; t += DT) { if (f?.() === false) return true; dev.tick(DT); } return false; };
  const face = (x, y, z) => { const h = P.head; I.yaw = Math.atan2(-(x - h.x), -(z - h.z)); I.pitch = Math.atan2(y - h.y, Math.hypot(x - h.x, z - h.z)); };
  const quiet = () => { S.reset(1e9); g.scareT = 1e9; g.walls.grabCd = 1e9; P.health = 1; P.battery = 1; P.lamp = true; for (const k of 'abcd') g.said[k] = 1; };
  const go = (x, z, yaw = 0, pitch = 0) => { P.teleport(x, z, yaw); I.pitch = pitch; tick(0.15); };
  const hit = (code) => { I.hit.add(code); dev.tick(DT); };
  const flash = () => { P.burstCd = 0; I.keys.delete('Mouse0'); dev.tick(DT); I.keys.add('Mouse0'); dev.tick(DT); I.keys.delete('Mouse0'); };
  const press = (it) => { face(it.pos.x, it.pos.y, it.pos.z); tick(0.05); if (g.interact.hot !== it) throw new Error(`cannot reach it, hot = ${g.interact.hot && (g.interact.hot.label?.call ? g.interact.hot.label() : g.interact.hot.label)}`); hit('KeyE'); };
  const item = (o) => g.interact.items.find((q) => q.pos === o.item);
  /** Stand in front of something on a wall and use it. */
  const use = (o, r, d = 0.9) => { go(o.item.x + Math.sin(r) * d, o.item.z + Math.cos(r) * d); press(item(o)); };
  /** The longest straight hall: [x, z, dx, dz, length]. */
  const lane = () => { const m = g.level.map; let best = [0]; for (let z = 40; z < 57; z++) for (let x = 28; x < 37; x++) { let n = 0; while (n < 12 && m.open[(z - n) * m.n + x] && m.zone[(z - n) * m.n + x] === 1) n++; if (n > best[0]) best = [n, x + 0.5, z + 0.5]; } return best; };
  /** Walk n tiles away from a point, to somewhere you can stand. */
  const away = (x, z, n) => { const f = bfs(g.level.map, x, z, g.level.blocked), m = g.level.map; for (let k = 0; k < f.length; k++) if (f[k] === n && m.zone[k] === 1) { go((k % m.n) + 0.5, ((k / m.n) | 0) + 0.5); return true; } return false; };
  g.level.map.n = Math.sqrt(g.level.map.open.length); return { dev, g, I, P, S, T, L, tick, face, quiet, go, hit, flash, press, item, use, lane, away };
}
export async function run() {
  const K = kit(), { dev, g, I, P, S, T, L, tick, face, quiet, go, hit, flash, use } = K, out = {}; if (g.phase === 'menu') { dev.launch(); dev.step(10); } if (g.phase === 'intro') g.phase = 'explore'; quiet();
  const [n, lx, lz] = K.lane(); out.lane = n; const hunt = (d) => { quiet(); go(lx, lz); L.rise(lx, lz - d, 0, { rate: 9 }); S.startHunt(L); tick(0.15); };
  // sound: a thrown bottle draws it away from you
  const bottle = T.list.find((o) => o.kind === 'bottle' && o.pos.y < 0.3); go(bottle.pos.x, bottle.pos.z); { const a = g.level.slots.loose, at = { x: bottle.pos.x, z: bottle.pos.z }; g.level.collide(at, 0.5); void a; go(at.x + 0.01, at.z); } K.press(K.item(bottle)); out.tookBottle = T.carry === bottle;
  hunt(8); I.pitch = -0.42; const d0 = L.dist(); hit('Mouse2'); tick(1.4); out.bottleBroke = bottle.state === 'gone'; out.heard = S.state === 'lured'; tick(1.5); out.lured = [+d0.toFixed(1), +L.dist().toFixed(1), S.state];
  // light: flash, then hold the beam on the heart
  hunt(3.4); face(L.x, 1.3, L.z); flash(); S.kills = 0; let secs = 0; const burnt = tick(2.6, () => { face(L.p.hx, L.p.hy, L.p.hz); secs += DT; return !S.kills; }); out.heart = burnt ? +secs.toFixed(2) : `survived, burn ${L.burn.toFixed(2)}`; out.afterHeart = [S.state, Math.round(S.wait)]; S.kills = 0;
  // flash alone still only buys time
  hunt(3.4); face(L.x, 1.3, L.z); flash(); I.pitch = -1.2; tick(1.5); out.flashOnly = [S.state, S.kills, +L.stun.toFixed(1)];
  // cold: freeze it, then break it
  quiet(); const tank = T.list.find((o) => o.kind === 'tank' && Math.hypot(o.home[0] - 31, o.home[2] - 60.35) > 1); use(tank, tank.home[3]); out.tookTank = T.carry === tank; hunt(4.2); secs = 0; I.keys.add('Mouse2'); const froze = tick(4, () => { face(L.x, 1.2, L.z); secs += DT; P.health = 1; return L.ice <= 0; }); I.keys.delete('Mouse2'); out.froze = froze ? [+secs.toFixed(2), +L.dist().toFixed(1), Math.round(tank.charge * 100) + '% left'] : 'no'; const x0 = L.x; tick(1); out.stoodStill = Math.abs(L.x - x0) < 1e-6 && S.state === 'hunt';
  if (froze) { const d = L.dist(); go(L.x + ((lx - L.x) / d) * 1.3, L.z + 1.3); face(L.x, 1.3, L.z); tick(0.05); hit('KeyE'); out.smashed = [S.kills, S.state, Math.round(S.wait)]; S.kills = 0; } if (T.carry) { I.pitch = 0.9; tick(0.05); hit('KeyE'); } out.putDown = !T.carry && tank.state === 'rest';
  // a radio calls it from anywhere near
  quiet(); const radio = T.radios[0], rr = radio.m.rotation.y; use(radio, rr, 1.0); out.radioOn = radio.on > 0; K.away(radio.x + Math.sin(rr) * 0.6, radio.z + Math.cos(rr) * 0.6, 7); tick(4); out.dances = [S.state, !!S.bait?.music, +Math.hypot(L.x - radio.x, L.z - radio.z).toFixed(1)]; T.hush(radio, 1);
  // a phone rings, and tells you something true
  quiet(); const ph = T.phones[0]; go(ph.item.x + Math.sin(ph.r) * 0.9, ph.item.z + Math.cos(ph.r) * 0.9); tick(0.5); out.rang = ph.state; if (ph.state === 'ring') { K.press(K.item(ph)); out.tip = g.fx.rec.cap.lines.join(' / '); }
  // lockers: unseen, it looks for you and gives up; with the torch on, it does not
  const lock = T.lockers[0]; const hide = () => { go(lock.front.x, lock.front.z); K.press(K.item(lock)); tick(0.8); }; quiet(); hide(); out.inside = [P.hiding === lock, P.lamp, +Math.hypot(P.head.x - lock.inside.x, P.head.z - lock.inside.z).toFixed(2)];
  const seek = () => { const s = g.spot(5, 8, { los: false }) || g.spot(4, 10, {}); L.rise(s.x, s.z, 0, { rate: 9 }); S.startHunt(L); S.saw = false; tick(0.3); }; seek(); out.sniffs = S.state; const h0 = P.health; tick(18, () => S.state === 'sniff'); out.gaveUp = [S.state, P.health >= h0, !!P.hiding]; seek(); tick(0.5); P.lamp = true; tick(9, () => !!P.hiding); out.foundByLight = [!P.hiding, +P.health.toFixed(2)];
  quiet(); if (!P.hiding) hide(); hit('KeyE'); tick(0.8); out.gotOut = !P.hiding && Math.hypot(P.head.x - lock.front.x, P.head.z - lock.front.z) < 0.3;
  // the bride
  quiet(); go(lx, lz); S.hunts = 1; for (const [bx, bz] of [[lx, lz], [21, 52.6], [10, 39.6], [28, 45]]) { const at = { x: bx, z: bz }; g.level.collide(at, 0.4); go(at.x, at.z); if (S.bride() && !(tick(3.2, () => S.state === 'bride'))) break; S.reset(1e9); } out.bride = S.state === 'bride'; if (out.bride) { const a = g.goalField[(L.z | 0) * g.level.map.n + (L.x | 0)], b = g.goalField[(P.head.z | 0) * g.level.map.n + (P.head.x | 0)]; out.leads = [a, b]; quiet(); go(lx, lz); L.rise(lx, lz - 3.4, Math.PI, { dis: 1, rate: 9, quiet: true, gown: 1 }); L.p.melt = 0; S.lit = 0; S.set('bride'); P.lamp = true; tick(3, () => { face(L.x, 1.4, L.z); return S.state === 'bride'; }); out.lit = S.state; tick(3); out.then = [S.state, +L.p.gown.toFixed(2), +L.p.veil.toFixed(2)]; } quiet(); return out;
}
