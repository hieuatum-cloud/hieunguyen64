import { Rng, hash } from './rng';
import { ALL_PARTS, PART, Parts, SLOTS, conflict } from './parts';
import { Card, CARD, CARDS } from './cards';
import { MUT, MUTATIONS } from './mutations';
import type { Species } from './phys';
import { StatKey, World, clampStat, climate, newWorld } from './terrain';

export const ERAS = 12;
export const MAX_SPECIES = 4;
export const COLORS = 8;

/** Mọi lựa chọn của người chơi được ghi lại thành chuỗi hành động.
 *  Phát lại chuỗi này với cùng hạt giống luôn ra đúng thế giới đó,
 *  nên không thể gửi lên một thế giới "gian lận". */
export type Action =
  | { t: 'design'; name: string; color: number; parts: Parts }
  | { t: 'card'; i: number }
  | { t: 'mut'; i: number }
  | { t: 'reshape'; s: number; parts: Parts };

export interface MutOffer {
  m: string;
  s: number;
}

export type Step = 'design' | 'card' | 'reshape' | 'mut' | 'done';

export interface Build {
  seed: number;
  /** 1 hoặc 2. Hai người được chia cùng bộ thẻ, nhưng đất đai của mỗi người một khác. */
  who: number;
  world: World;
  species: Species[];
  era: number;
  step: Step;
  cards: string[];
  muts: MutOffer[];
  mutsLeft: number;
  taken: string[];
  log: Action[];
}

export function startBuild(seed: number, who = 1): Build {
  return {
    seed, who, world: newWorld(hash(seed, who)), species: [], era: 0, step: 'design',
    cards: [], muts: [], mutsLeft: 0, taken: [], log: [],
  };
}

function offerCards(b: Build): string[] {
  const r = new Rng(hash(b.seed, 7, b.era));
  const n = b.species.length;
  const pool = CARDS.filter((c) => !b.taken.includes(c.id) && (!c.when || c.when(b.world, n, b.era)));
  const out: string[] = [];
  const add = (from: Card[]) => {
    const xs = from.filter((c) => !out.includes(c.id));
    if (xs.length) out.push(r.pick(xs).id);
  };
  // Cứ vài thời kỳ lại chắc chắn có một cơ hội tạo loài mới.
  if ((b.era === 1 || b.era === 4 || b.era === 7) && n < MAX_SPECIES) add(pool.filter((c) => c.species));
  const kinds = new Set<string>();
  let guard = 0;
  while (out.length < 3 && guard++ < 40) {
    const c = r.pick(pool);
    if (out.includes(c.id)) continue;
    // Ưu tiên ba thẻ khác loại để lựa chọn thật sự khác nhau.
    if (kinds.has(c.kind) && guard < 20) continue;
    if (c.species && out.some((o) => CARD[o].species)) continue;
    kinds.add(c.kind);
    out.push(c.id);
  }
  while (out.length < 3) add(pool);
  return out;
}

function offerMuts(b: Build): MutOffer[] {
  const r = new Rng(hash(b.seed, 13, b.era, b.mutsLeft, b.log.length));
  const all: { o: MutOffer; w: number }[] = [];
  b.species.forEach((sp, s) => {
    // Loài ít đột biến hơn được ưu tiên để không loài nào bị bỏ quên.
    const need = 1 / (1 + sp.muts.length * 0.45);
    for (const m of MUTATIONS) {
      if (sp.muts.includes(m.id)) continue;
      if (m.ok && !m.ok(sp.parts, sp.muts)) continue;
      const f = m.fit(b.world);
      if (f > 0) all.push({ o: { m: m.id, s }, w: f * need });
    }
  });
  const out: MutOffer[] = [];
  while (out.length < 3 && all.length) {
    let sum = 0;
    for (const a of all) sum += a.w;
    let k = r.next() * sum;
    let i = 0;
    while (i < all.length - 1 && (k -= all[i].w) > 0) i++;
    const o = all[i].o;
    out.push(o);
    for (let j = all.length - 1; j >= 0; j--) if (all[j].o.m === o.m) all.splice(j, 1);
  }
  return out;
}

function nextEra(b: Build) {
  b.era++;
  b.muts = [];
  if (b.era >= ERAS) {
    b.step = 'done';
    b.cards = [];
  } else {
    b.step = 'card';
    b.cards = offerCards(b);
  }
}

function toMut(b: Build) {
  b.muts = offerMuts(b);
  if (!b.muts.length) nextEra(b);
  else b.step = 'mut';
}

export function cleanName(s: unknown, fallback: string): string {
  const t = String(s ?? '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 18);
  return t || fallback;
}

export function validParts(p: unknown): Parts | null {
  if (!p || typeof p !== 'object') return null;
  const o = p as Record<string, string>;
  for (const s of SLOTS) if (!PART[o[s]] || PART[o[s]].slot !== s) return null;
  const q: Parts = { body: o.body, head: o.head, legs: o.legs, weapon: o.weapon, special: o.special };
  return conflict(q) ? null : q;
}

const cloneB = (b: Build): Build => ({
  ...b,
  world: { ...b.world, grid: b.world.grid.slice() },
  species: b.species.map((s) => ({ ...s, muts: s.muts.slice() })),
  taken: b.taken.slice(),
  log: b.log.slice(),
});

/** Áp một hành động. Hành động không hợp lệ thì trả về nguyên trạng. */
export function act(b0: Build, a: Action): Build {
  const b = cloneB(b0);
  if (a.t === 'design' && b.step === 'design') {
    const parts = validParts(a.parts);
    if (!parts) return b0;
    b.species.push({
      name: cleanName(a.name, `Loài ${b.species.length + 1}`),
      color: Math.abs(a.color | 0) % COLORS, parts, muts: [],
    });
    b.log.push(a);
    if (b.species.length === 1 && b.era === 0 && !b.taken.length) {
      b.step = 'card';
      b.cards = offerCards(b);
    } else toMut(b);
    return b;
  }
  if (a.t === 'card' && b.step === 'card') {
    const id = b.cards[a.i];
    if (!id) return b0;
    const c = CARD[id];
    b.log.push(a);
    b.taken.push(id);
    const r = new Rng(hash(b.seed, 29, b.era, a.i, b.who));
    for (const k of Object.keys(c.stats) as StatKey[]) b.world[k] = clampStat(b.world[k] + (c.stats[k] ?? 0));
    c.shape?.(b.world, r);
    climate(b.world, r);
    b.mutsLeft = c.mutations ?? 1;
    if (c.species && b.species.length < MAX_SPECIES) b.step = 'design';
    else if (c.redesign) b.step = 'reshape';
    else toMut(b);
    return b;
  }
  if (a.t === 'reshape' && b.step === 'reshape') {
    const parts = validParts(a.parts);
    const sp = b.species[a.s];
    if (!parts || !sp) return b0;
    sp.parts = parts;
    // Đột biến không còn hợp với cơ thể mới thì mất đi.
    sp.muts = sp.muts.filter((m) => !MUT[m].ok || MUT[m].ok!(parts, sp.muts.filter((x) => x !== m)));
    b.log.push(a);
    toMut(b);
    return b;
  }
  if (a.t === 'mut' && b.step === 'mut') {
    const o = b.muts[a.i];
    if (!o) return b0;
    b.species[o.s].muts.push(o.m);
    b.log.push(a);
    b.mutsLeft--;
    if (b.mutsLeft > 0) toMut(b);
    else nextEra(b);
    return b;
  }
  return b0;
}

export function replay(seed: number, who: number, log: unknown): Build {
  let b = startBuild(seed, who);
  if (Array.isArray(log)) for (const a of log.slice(0, 80)) if (a && typeof a === 'object') b = act(b, a as Action);
  return b;
}

const NAMES_A = ['Hắc', 'Huyết', 'U', 'Cốt', 'Tàn', 'Quỷ', 'Thạch', 'Độc', 'Vong', 'Xích', 'Hoang', 'Nanh'];
const NAMES_B = ['Lang', 'Xà', 'Trùng', 'Giao', 'Kình', 'Thú', 'Ưng', 'Hổ', 'Yêu', 'Long', 'Quy', 'Ma'];

export function randomDesign(r: Rng): { name: string; color: number; parts: Parts } {
  for (;;) {
    const parts = Object.fromEntries(SLOTS.map((s) => [s, r.pick(ALL_PARTS[s]).id])) as unknown as Parts;
    if (conflict(parts)) continue;
    return { name: `${r.pick(NAMES_A)} ${r.pick(NAMES_B)}`, color: r.int(COLORS), parts };
  }
}

/** Hết giờ thì phần còn lại được chọn tự động. */
export function autoFinish(b0: Build): Build {
  let b = b0;
  let guard = 0;
  while (b.step !== 'done' && guard++ < 100) {
    const r = new Rng(hash(b.seed, 97, b.log.length, b.who));
    if (b.step === 'design') b = act(b, { t: 'design', ...randomDesign(r) });
    else if (b.step === 'card') b = act(b, { t: 'card', i: r.int(b.cards.length) });
    else if (b.step === 'reshape') b = act(b, { t: 'reshape', s: 0, parts: b.species[0].parts });
    else b = act(b, { t: 'mut', i: r.int(b.muts.length) });
  }
  return b;
}
