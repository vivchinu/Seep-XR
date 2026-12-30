// Level layout: pure logic, no three.js, so it can be tested in node.
// The world is a grid of 1 m tiles. Maze "cells" are 2 open tiles plus 1 wall tile.

export const CELLS = 22;
export const PITCH = 3;
export const N = CELLS * PITCH + 1; // 67 tiles = 67 m

export const Z = {
  SOLID: 0, HALL: 1, START: 2, BREAKER: 3, ARCADE: 4, CARNIVAL: 5, DRAIN: 6, SOURCE: 7, SAFE: 8, DOOR: 9, LIFT: 10,
};

// inclusive cell rectangles
export const ROOMS = {
  START: { zone: Z.START, c: [10, 19, 11, 20], h: 2.7 },
  BREAKER: { zone: Z.BREAKER, c: [6, 16, 7, 17], h: 3.0 },
  ARCADE: { zone: Z.ARCADE, c: [1, 10, 5, 14], h: 3.2 },
  CARNIVAL: { zone: Z.CARNIVAL, c: [16, 9, 20, 13], h: 4.8 },
  DRAIN: { zone: Z.DRAIN, c: [1, 2, 6, 5], h: 4.4 },
  SOURCE: { zone: Z.SOURCE, c: [9, 1, 14, 4], h: 5.4 },
  SAFE: { zone: Z.SAFE, c: [10, 10, 11, 11], h: 2.7 },
};

// [room cell x, y] -> [hall cell x, y]
const DOORS = [
  [10, 19, 10, 18], [6, 16, 6, 15], [7, 17, 8, 17],
  [5, 12, 6, 12], [3, 14, 3, 15],
  [16, 11, 15, 11], [18, 13, 18, 14],
  [6, 4, 7, 4], [3, 5, 3, 6],
  [10, 11, 10, 12], [11, 10, 11, 9],
];
const GATE = [11, 4, 11, 5];

// straight routes that always exist, so every seed is readable and beatable
const ARTERIES = [
  [[10, 18], [10, 12]],
  [[11, 9], [11, 5]],
  [[6, 12], [10, 12]],
  [[15, 11], [12, 11], [12, 12], [10, 12]],
  [[7, 4], [8, 4], [8, 5], [11, 5]],
  [[6, 15], [8, 15], [8, 17]], [[8, 15], [10, 15]],
];

export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const roomBounds = (name) => {
  const [x0, y0, x1, y1] = ROOMS[name].c;
  return { x0: x0 * PITCH + 1, z0: y0 * PITCH + 1, x1: x1 * PITCH + 3, z1: y1 * PITCH + 3 };
};
export const cellCenter = (cx, cz) => [cx * PITCH + 2, cz * PITCH + 2];
export const idx = (i, j) => j * N + i;

export function generateMap(seed = 1) {
  const R = rng(seed);
  const open = new Uint8Array(N * N);
  const zone = new Uint8Array(N * N);
  const ceil = new Float32Array(N * N);
  const cellZone = new Uint8Array(CELLS * CELLS).fill(Z.HALL);

  const carve = (x0, z0, x1, z1, zn, h) => {
    for (let j = z0; j < z1; j++) for (let i = x0; i < x1; i++) {
      open[idx(i, j)] = 1; zone[idx(i, j)] = zn; ceil[idx(i, j)] = h;
    }
  };

  for (const r of Object.values(ROOMS)) {
    const [x0, y0, x1, y1] = r.c;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) cellZone[y * CELLS + x] = r.zone;
    carve(x0 * PITCH + 1, y0 * PITCH + 1, x1 * PITCH + 3, y1 * PITCH + 3, r.zone, r.h);
  }

  // the lift shaft behind the start room: only reachable through that room
  cellZone[21 * CELLS + 10] = cellZone[21 * CELLS + 11] = Z.LIFT;
  carve(33, 63, 35, 66, Z.LIFT, 2.35);

  // hall cells
  const isHall = (x, y) => x >= 0 && y >= 0 && x < CELLS && y < CELLS && cellZone[y * CELLS + x] === Z.HALL;
  for (let y = 0; y < CELLS; y++) for (let x = 0; x < CELLS; x++) {
    if (isHall(x, y)) carve(x * PITCH + 1, y * PITCH + 1, x * PITCH + 3, y * PITCH + 3, Z.HALL, 2.7);
  }

  // open the wall between two neighbouring cells
  const link = (ax, ay, bx, by, zn = Z.HALL, h = 2.7) => {
    if (ax !== bx) {
      const w = Math.max(ax, bx) * PITCH;
      carve(w, ay * PITCH + 1, w + 1, ay * PITCH + 3, zn, h);
    } else {
      const w = Math.max(ay, by) * PITCH;
      carve(ax * PITCH + 1, w, ax * PITCH + 3, w + 1, zn, h);
    }
  };

  // randomised depth-first maze over every hall cell (the halls may be split into islands by rooms)
  const seen = new Uint8Array(CELLS * CELLS);
  const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  for (let sy = 0; sy < CELLS; sy++) for (let sx = 0; sx < CELLS; sx++) {
    if (!isHall(sx, sy) || seen[sy * CELLS + sx]) continue;
    const stack = [[sx, sy]];
    seen[sy * CELLS + sx] = 1;
    while (stack.length) {
      const [x, y] = stack[stack.length - 1];
      const next = DIRS.map(([dx, dy]) => [x + dx, y + dy]).filter(([a, b]) => isHall(a, b) && !seen[b * CELLS + a]);
      if (!next.length) { stack.pop(); continue; }
      const [a, b] = next[(R() * next.length) | 0];
      seen[b * CELLS + a] = 1;
      link(x, y, a, b);
      stack.push([a, b]);
    }
  }
  // knock out extra walls: loops mean the chase always has a way out
  for (let y = 0; y < CELLS; y++) for (let x = 0; x < CELLS; x++) {
    if (!isHall(x, y)) continue;
    if (isHall(x + 1, y) && R() < 0.36) link(x, y, x + 1, y);
    if (isHall(x, y + 1) && R() < 0.36) link(x, y, x, y + 1);
  }
  for (const pts of ARTERIES) for (let k = 1; k < pts.length; k++) {
    let [x, y] = pts[k - 1];
    const [tx, ty] = pts[k];
    while (x !== tx || y !== ty) {
      const nx = x + Math.sign(tx - x), ny = x === tx ? y + Math.sign(ty - y) : y;
      link(x, y, nx, ny);
      x = nx; y = ny;
    }
  }
  // posts left standing alone become pillars, or vanish to form wider rooms
  for (let y = 1; y < CELLS; y++) for (let x = 1; x < CELLS; x++) {
    const i = x * PITCH, j = y * PITCH;
    if (open[idx(i, j)]) continue;
    if (open[idx(i + 1, j)] && open[idx(i - 1, j)] && open[idx(i, j + 1)] && open[idx(i, j - 1)] && R() < 0.45) {
      open[idx(i, j)] = 1; zone[idx(i, j)] = Z.HALL; ceil[idx(i, j)] = 2.7;
    }
  }

  const doors = DOORS.map(([ax, ay, bx, by]) => {
    link(ax, ay, bx, by, Z.DOOR, 2.2);
    const horiz = ax !== bx;
    return {
      x: horiz ? Math.max(ax, bx) * PITCH + 0.5 : ax * PITCH + 2,
      z: horiz ? ay * PITCH + 2 : Math.max(ay, by) * PITCH + 0.5,
      horiz, room: cellZone[ay * CELLS + ax],
    };
  });
  link(...GATE, Z.DOOR, 2.6);
  const gate = { x: GATE[0] * PITCH + 2, z: GATE[3] * PITCH + 0.5 };

  const map = { seed, open, zone, ceil, doors, gate, lift: { x: 34, z: 65 } };
  map.gateTiles = [idx(gate.x - 1, GATE[3] * PITCH), idx(gate.x, GATE[3] * PITCH)];
  map.distSource = bfs(map, 36, 7);
  map.distLift = bfs(map, 34, 64);
  map.lamps = placeLamps(map, R);
  map.lampOf = nearestLamp(map);
  return map;
}

export const NOPATH = 65535;

// distance field over open tiles (4-neighbour steps, orthogonal cost 1)
export function bfs(map, ti, tj, blocked = null, out = new Uint16Array(N * N)) {
  out.fill(NOPATH);
  ti |= 0; tj |= 0;
  const s = idx(ti, tj);
  if (!map.open[s]) return out;
  const q = bfs.q || (bfs.q = new Uint32Array(N * N));
  let h = 0, t = 0;
  q[t++] = s; out[s] = 0;
  while (h < t) {
    const c = q[h++], d = out[c] + 1;
    for (const n of [c + 1, c - 1, c + N, c - N]) {
      if (map.open[n] && out[n] === NOPATH && !(blocked && blocked[n])) { out[n] = d; q[t++] = n; }
    }
  }
  return out;
}

// steer from (x,z) downhill on a distance field, looking at 8 neighbours without cutting corners
export function steer(map, field, x, z, out) {
  const i = x | 0, j = z | 0, c = idx(i, j);
  let best = field[c], bx = 0, bz = 0, bestScore = field[c];
  for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
    if (!di && !dj) continue;
    const n = c + dj * N + di;
    if (!map.open[n] || field[n] === NOPATH) continue;
    if (di && dj && (!map.open[c + di] || !map.open[c + dj * N])) continue;
    const s = field[n] + (di && dj ? 0.4 : 0);
    if (s < bestScore) { bestScore = s; best = field[n]; bx = di; bz = dj; }
  }
  if (!bx && !bz) { out.x = 0; out.z = 0; return best; }
  const dx = i + bx + 0.5 - x, dz = j + bz + 0.5 - z, l = Math.hypot(dx, dz) || 1;
  out.x = dx / l; out.z = dz / l;
  return best;
}

export function lineOfSight(map, x0, z0, x1, z1, blocked = null) {
  const dx = x1 - x0, dz = z1 - z0, d = Math.hypot(dx, dz);
  const n = Math.ceil(d / 0.2);
  for (let k = 1; k < n; k++) {
    const t = idx((x0 + (dx * k) / n) | 0, (z0 + (dz * k) / n) | 0);
    if (!map.open[t] || (blocked && blocked[t])) return false;
  }
  return true;
}

const RED = [1, 0.075, 0.045], SICK = [1, 0.66, 0.24], WHITE = [0.8, 0.93, 1], GREEN = [0.22, 0.85, 0.3];
const AMBER = [1, 0.45, 0.1], MAG = [1, 0.04, 0.42], CYAN = [0.03, 0.55, 1];

function placeLamps(map, R) {
  const L = [];
  // kind: 'panel' (recessed ceiling panel), 'bulb', 'strip'; f: how unstable the lamp is, 0..1
  const add = (x, z, c, I, kind = 'panel', f = 0.2, r = 6.5) => {
    const y = map.ceil[idx(x | 0, z | 0)] - 0.06;
    L.push({ x, z, y, color: c, I, kind, f, r, zone: map.zone[idx(x | 0, z | 0)] });
  };
  for (let y = 0; y < CELLS; y++) for (let x = 0; x < CELLS; x++) {
    const [wx, wz] = cellCenter(x, y);
    if (map.zone[idx(wx, wz)] !== Z.HALL) continue;
    const r = R(), kindR = R(), fR = R();
    if ((x + y) % 2 || r < 0.2) continue;
    // near the lift there is still some of the old yellow light; it dies out towards the source
    const sick = Math.max(0, 1 - map.distLift[idx(wx, wz)] / 26);
    const c = kindR < 0.1 + sick * 0.75 ? SICK : RED;
    add(wx, wz, c, c === RED ? 1.55 : 0.6, 'panel', fR < 0.35 ? 0.95 : 0.15);
  }
  add(33.5, 60.5, SICK, 0.85, 'panel', 0.5);
  add(34, 65.2, WHITE, 0.4, 'panel', 0.1, 4);
  for (const [x, z] of [[32.5, 32.5], [35, 34.5]]) add(x, z, WHITE, 0.85, 'panel', 0, 5);
  add(21.5, 51.5, RED, 1.3, 'bulb', 0.3, 6);
  add(20, 53, AMBER, 0.35, 'bulb', 0.6, 5);
  // arcade: neon
  add(6, 33.5, MAG, 2.6, 'strip', 0.25, 9); add(14, 33.5, CYAN, 1.7, 'strip', 0.3, 9);
  add(6, 41.5, RED, 3.0, 'strip', 0.2, 9); add(14, 41.5, MAG, 2.3, 'strip', 0.5, 9); add(10, 37.5, RED, 3.2, 'strip', 0.7, 9);
  // carnival: bulbs on wires
  for (const [x, z, c, I] of [[52, 30.5, AMBER, 0.8], [60, 30.5, RED, 1.8], [52, 39, RED, 1.8], [60, 39, AMBER, 0.8], [56, 34.8, RED, 1.9]]) add(x, z, c, I, 'bulb', 0.35, 8);
  // drain: drowned green, with red at the far end
  for (const [x, z, c, I] of [[7, 9, GREEN, 0.55], [18, 9, RED, 1.6], [7, 15.5, RED, 1.5], [18, 15.5, GREEN, 0.5], [12.5, 12, RED, 1.2]]) add(x, z, c, I, 'panel', 0.45, 8);
  // source: red, everywhere
  for (const [x, z] of [[31, 6], [41, 6], [31, 12], [41, 12], [36, 9]]) add(x, z, RED, 2.1, 'bulb', 0.5, 9);
  for (const d of map.doors) if (d.room !== Z.SAFE) add(d.x, d.z, RED, 0.55, 'exit', 0.1, 3.5);
  return L;
}

// index of the lamp that "owns" each open tile, used to flicker whole pools of light
function nearestLamp(map) {
  const own = new Int16Array(N * N).fill(-1);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    if (!map.open[idx(i, j)]) continue;
    let b = 1e9;
    map.lamps.forEach((l, k) => {
      const d = (l.x - i - 0.5) ** 2 + (l.z - j - 0.5) ** 2;
      if (d < b && d < 110 && (d < 2 || lineOfSight(map, i + 0.5, j + 0.5, l.x, l.z))) { b = d; own[idx(i, j)] = k; }
    });
  }
  return own;
}

// ---- light volume -------------------------------------------------------------------------
export const VOX = 4; // voxels per metre in x and z
export const VOL_W = N * VOX;
export const VOL_H = 8; // vertical layers
export const VOL_Y = 5.6; // metres covered vertically
export const LIGHT_RANGE = 6; // stored as sqrt(v / LIGHT_RANGE)

export function bakeLight(map) {
  const acc = new Float32Array(VOL_W * VOL_W * VOL_H * 3);
  const ys = Array.from({ length: VOL_H }, (_, k) => ((k + 0.5) / VOL_H) * VOL_Y);
  const visible = (x0, z0, x1, z1) => {
    const dx = x1 - x0, dz = z1 - z0, n = Math.ceil(Math.hypot(dx, dz) * 3.5);
    for (let k = 1; k < n; k++) if (!map.open[idx((x0 + (dx * k) / n) | 0, (z0 + (dz * k) / n) | 0)]) return false;
    return true;
  };
  for (const l of map.lamps) {
    const spread = l.kind === 'panel' ? 0.42 : l.kind === 'strip' ? 0.8 : 0.22;
    const pts = [[-spread, -spread], [spread, -spread], [-spread, spread], [spread, spread]]
      .map(([a, b]) => [l.x + a, l.z + b]).filter(([a, b]) => map.open[idx(a | 0, b | 0)]);
    if (!pts.length) pts.push([l.x, l.z]);
    const v0 = Math.max(0, Math.floor((l.z - l.r) * VOX)), v1 = Math.min(VOL_W - 1, Math.ceil((l.z + l.r) * VOX));
    const u0 = Math.max(0, Math.floor((l.x - l.r) * VOX)), u1 = Math.min(VOL_W - 1, Math.ceil((l.x + l.r) * VOX));
    for (let v = v0; v <= v1; v++) for (let u = u0; u <= u1; u++) {
      const x = (u + 0.5) / VOX, z = (v + 0.5) / VOX;
      if (!map.open[idx(x | 0, z | 0)]) continue;
      const d2 = (x - l.x) ** 2 + (z - l.z) ** 2;
      if (d2 > l.r * l.r) continue;
      let vis = 0;
      for (const [a, b] of pts) if (visible(x, z, a, b)) vis++;
      if (!vis) continue;
      const w = (vis / pts.length) * (1 - d2 / (l.r * l.r)) ** 1.5 * l.I;
      for (let k = 0; k < VOL_H; k++) {
        const dy = l.y - ys[k];
        const below = dy > 0 ? 1 : 0.35; // recessed lamps barely light what is above them
        const e = (w * below * 2.1) / (0.55 + d2 * 0.62 + dy * dy * 0.42);
        const o = (k * VOL_W * VOL_W + v * VOL_W + u) * 3;
        acc[o] += e * l.color[0]; acc[o + 1] += e * l.color[1]; acc[o + 2] += e * l.color[2];
      }
    }
  }
  const data = new Uint8Array(VOL_W * VOL_W * VOL_H * 4);
  for (let p = 0, o = 0; o < data.length; p += 3, o += 4) {
    data[o] = Math.min(255, Math.sqrt((acc[p] + 0.006) / LIGHT_RANGE) * 255);
    data[o + 1] = Math.min(255, Math.sqrt((acc[p + 1] + 0.0016) / LIGHT_RANGE) * 255);
    data[o + 2] = Math.min(255, Math.sqrt((acc[p + 2] + 0.0022) / LIGHT_RANGE) * 255);
    data[o + 3] = 255;
  }
  return data;
}
