import { Rng, hash } from './rng';

export const W = 30;
export const H = 26;

export const T = {
  soil: 0, rock: 1, sand: 2, snow: 3, ice: 4, shallow: 5, deep: 6, lava: 7,
  grass: 8, forest: 9, mud: 10, cliff: 11, dead: 12, toxic: 13, ash: 14, void: 15,
} as const;
export type Tile = (typeof T)[keyof typeof T];

export const TILE_NAME: Record<number, string> = {
  0: 'Đất', 1: 'Đá', 2: 'Cát', 3: 'Tuyết', 4: 'Mặt băng', 5: 'Nước nông', 6: 'Nước sâu', 7: 'Dung nham',
  8: 'Cỏ', 9: 'Rừng', 10: 'Bùn', 11: 'Vách núi', 12: 'Đất chết', 13: 'Đầm độc', 14: 'Tro tàn', 15: 'Hư không',
};

export interface World {
  heat: number;
  water: number;
  life: number;
  death: number;
  grid: Uint8Array;
  /** Dung nham và nước còn tràn được bao nhiêu ô khi hai thế giới va nhau. */
  lavaFlow: number;
  flood: number;
  food: number;
  hard: number;
}

export type StatKey = 'heat' | 'water' | 'life' | 'death';
export const STAT_NAME: Record<StatKey, string> = {
  heat: 'Nhiệt', water: 'Nước', life: 'Sự sống', death: 'Tử khí',
};

const idx = (x: number, y: number) => y * W + x;
const inside = (x: number, y: number) => x >= 0 && y >= 0 && x < W && y < H;

export function newWorld(seed: number): World {
  const r = new Rng(hash(seed, 101));
  const w: World = {
    heat: 5, water: 4, life: 4, death: 2,
    grid: new Uint8Array(W * H), lavaFlow: 0, flood: 0, food: 0, hard: 0,
  };
  scatter(w, r, 5, 3, T.rock);
  scatter(w, r, 4, 2, T.grass);
  scatter(w, r, 1, 2, T.shallow);
  return w;
}

type Filter = (t: number) => boolean;
const any: Filter = () => true;
export const isWet = (t: number) => t === T.shallow || t === T.deep || t === T.toxic;
const land: Filter = (t) => !isWet(t) && t !== T.lava && t !== T.cliff && t !== T.ice;

/** Mảng tròn méo mó. */
export function blob(w: World, r: Rng, cx: number, cy: number, rad: number, tile: number, ok: Filter = any) {
  const wob = [r.range(0.75, 1.2), r.range(0.75, 1.2), r.range(0.75, 1.2), r.range(0.75, 1.2)];
  const R = Math.ceil(rad * 1.3);
  for (let y = -R; y <= R; y++)
    for (let x = -R; x <= R; x++) {
      const X = Math.round(cx) + x;
      const Y = Math.round(cy) + y;
      if (!inside(X, Y)) continue;
      const q = (x >= 0 ? 1 : 0) + (y >= 0 ? 2 : 0);
      const lim = rad * wob[q] + r.range(-0.4, 0.4);
      if (x * x + y * y <= lim * lim && ok(w.grid[idx(X, Y)])) w.grid[idx(X, Y)] = tile;
    }
}

export function scatter(w: World, r: Rng, n: number, rad: number, tile: number, ok: Filter = any) {
  for (let i = 0; i < n; i++) blob(w, r, r.range(2, W - 3), r.range(2, H - 3), r.range(rad * 0.7, rad * 1.2), tile, ok);
}

function replace(w: World, r: Rng, from: Filter, to: number, chance: number) {
  for (let i = 0; i < w.grid.length; i++) if (from(w.grid[i]) && r.next() < chance) w.grid[i] = to;
}

/** Lan mềm: ô có nhiều hàng xóm cùng loại thì đổi theo, cho mảng đất liền khối. */
export function smooth(w: World, tile: number, ok: Filter) {
  const g = w.grid.slice();
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      let n = 0;
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) if ((dx || dy) && inside(x + dx, y + dy) && g[idx(x + dx, y + dy)] === tile) n++;
      const i = idx(x, y);
      if (g[i] !== tile && n >= 5 && ok(g[i])) w.grid[i] = tile;
      else if (g[i] === tile && n <= 1) w.grid[i] = tile === T.deep ? T.shallow : T.soil;
    }
}

export function lake(w: World, r: Rng, cx: number, cy: number, rad: number) {
  blob(w, r, cx, cy, rad + 1.4, T.shallow);
  blob(w, r, cx, cy, rad, T.deep);
}

export function volcano(w: World, r: Rng, cx: number, cy: number, rad: number) {
  blob(w, r, cx, cy, rad + 2, T.ash, land);
  blob(w, r, cx, cy, rad + 1, T.cliff);
  blob(w, r, cx, cy, rad * 0.6, T.lava);
  // Một dòng dung nham chảy về phía chiến tuyến.
  let x = Math.round(cx);
  let y = Math.round(cy);
  const len = 6 + r.int(5);
  for (let i = 0; i < len; i++) {
    x += 1;
    y += r.int(3) - 1;
    if (inside(x, y)) w.grid[idx(x, y)] = T.lava;
    if (inside(x, y + 1) && r.next() < 0.5) w.grid[idx(x, y + 1)] = T.lava;
  }
}

export function river(w: World, r: Rng, deep: boolean) {
  let y = r.range(5, H - 6);
  let v = 0;
  for (let x = 0; x < W; x++) {
    v = (v + r.range(-0.5, 0.5)) * 0.8;
    y = Math.max(2, Math.min(H - 3, y + v));
    for (let d = -2; d <= 2; d++) {
      const Y = Math.round(y) + d;
      if (!inside(x, Y)) continue;
      w.grid[idx(x, Y)] = Math.abs(d) <= 1 && deep ? T.deep : T.shallow;
    }
  }
}

/** Dãy núi dựng đứng, chừa vài đèo để đi qua. */
export function ridge(w: World, r: Rng, x0: number, gaps: number) {
  const pass = new Set<number>();
  for (let i = 0; i < gaps; i++) {
    const g = Math.floor(((i + r.range(0.25, 0.75)) * H) / gaps);
    for (let d = -1; d <= 1; d++) pass.add(g + d);
  }
  let x = x0;
  for (let y = 0; y < H; y++) {
    x += r.int(3) - 1;
    x = Math.max(x0 - 2, Math.min(x0 + 2, x));
    if (pass.has(y)) {
      for (let d = -1; d <= 1; d++) if (inside(x + d, y)) w.grid[idx(x + d, y)] = T.rock;
      continue;
    }
    for (let d = 0; d <= 1; d++) if (inside(x + d, y)) w.grid[idx(x + d, y)] = T.cliff;
  }
}

/** Khí hậu ngấm dần vào mặt đất sau mỗi thẻ. */
export function climate(w: World, r: Rng) {
  if (w.heat <= 2) {
    replace(w, r, (t) => t === T.shallow, T.ice, 0.55);
    replace(w, r, (t) => t === T.deep, T.ice, 0.12);
    replace(w, r, (t) => t === T.grass || t === T.soil, T.snow, 0.3);
    smooth(w, T.snow, (t) => t === T.grass || t === T.soil || t === T.mud);
  }
  if (w.heat >= 5) {
    replace(w, r, (t) => t === T.snow, T.mud, 0.45);
    replace(w, r, (t) => t === T.ice, T.shallow, 0.7);
  }
  if (w.heat >= 8) {
    replace(w, r, (t) => t === T.shallow, T.mud, 0.25);
    replace(w, r, (t) => t === T.grass, T.sand, 0.3);
    smooth(w, T.sand, (t) => t === T.grass || t === T.soil);
  }
  if (w.water >= 7) replace(w, r, (t) => t === T.soil, T.mud, 0.12);
  if (w.water <= 1) replace(w, r, (t) => t === T.mud || t === T.shallow, T.soil, 0.35);
  if (w.life >= 6) replace(w, r, (t) => t === T.soil, T.grass, 0.25);
  if (w.life <= 1) replace(w, r, (t) => t === T.grass || t === T.forest, T.dead, 0.25);
  if (w.death >= 7) {
    replace(w, r, (t) => t === T.grass || t === T.soil, T.dead, 0.2);
    smooth(w, T.dead, (t) => t === T.grass || t === T.soil);
  }
}

export const clampStat = (n: number) => Math.max(0, Math.min(10, n));

export const op = { idx, inside, land, any, replace };
