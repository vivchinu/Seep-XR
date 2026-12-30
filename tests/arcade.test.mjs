import test from 'node:test';
import assert from 'node:assert/strict';
import { SeepMan, Headliners, LastBreath } from '../src/arcade/games.js';
import { rng } from '../src/world/map.js';
import { mazeBot, gunBot, swimBot } from './bots.mjs';

const play = (G, seed, bot, limit = 120) => { const g = new G({ rng: rng(seed) }); let t = 0; const b = bot(rng(seed + 999)); while (g.state === 'play' && (t += 1 / 60) < limit) g.update(1 / 60, b(g, t)); return { s: g.state, t }; };
const rate = (G, bot, n = 80) => { let w = 0, tt = 0; for (let s = 1; s <= n; s++) { const r = play(G, s, bot); if (r.s === 'win') { w++; tt += r.t; } } return [w / n, tt / Math.max(1, w)]; };

test('SEEP-MAN: careful play wins, blind play is risky', () => { const [a, t] = rate(SeepMan, mazeBot(true), 50), [b] = rate(SeepMan, mazeBot(false), 50); console.log(`maze careful ${a} (${t.toFixed(0)}s) careless ${b}`); assert.ok(a >= 0.7 && a > b, `careful ${a}, careless ${b}`); assert.ok(b < 0.9); });
test('HEADLINERS: beatable at human reaction speed, not by spraying', () => { const [a, t] = rate(Headliners, gunBot(0.45, 22, 0.05)), [b] = rate(Headliners, gunBot(0.3, 30, 0.9)); console.log(`gallery careful ${a} (${t.toFixed(0)}s) trigger-happy ${b}`); assert.ok(a > 0.75, `careful ${a}`); assert.ok(b < 0.3, `spray ${b}`); });
test('LAST BREATH: steady hands win, no input always drowns', () => { const [a] = rate(LastBreath, swimBot(0.12, 16)), [b] = rate(LastBreath, () => () => ({ x: 0, y: 0, btn: false })); console.log(`swim ${a} idle ${b}`); assert.ok(a > 0.6, `steady ${a}`); assert.equal(b, 0); });
