import { Rng, hash } from '../game/rng';
import type { Attack } from '../game/parts';
import type { Build } from '../game/build';
import { Phys, Species, derive, hardiness, headcount, massScale } from '../game/phys';
import { H, T, W, World } from '../game/terrain';
import { BH, BW, DIGGABLE, NO, Post, cleanPosts, tileCost } from './move';
import { ATTACK_NAME, strike } from './rules';

// Trận chiến phải ra kết quả y hệt trên hai máy khác nhau, nên trong tệp này chỉ dùng
// cộng trừ nhân chia và Math.sqrt/floor/min/max/abs. Không dùng sin, cos, pow, hypot, random.

export const TPS = 10;
export const DT = 1 / TPS;
/** Từ giây này đất bắt đầu sụp, và từ giây kia không ai trụ mãi được. */
export const CRUMBLE_AT = 170;
export const DOOM_AT = 250;
export const HARD_END = 330;
const N = BW * BH;

export type Cause =
  | Attack | 'bleed' | 'poison' | 'burn' | 'drown' | 'dry' | 'lava' | 'ice' | 'heat' | 'cold'
  | 'void' | 'spike' | 'cloud' | 'fall' | 'end' | 'flip';

export type Mark = 'mud' | 'flip' | 'fog' | 'ambush' | 'panic' | 'tired' | 'held' | 'crack' | 'wet' | 'frozen' | 'blind' | 'wing' | 'alien';
const MARKS: Mark[] = ['mud', 'flip', 'fog', 'ambush', 'panic', 'tired', 'held', 'crack', 'wet', 'frozen', 'blind', 'wing', 'alien'];

export interface Ref { side: 0 | 1; sp: number }

export interface Army {
  build: Build;
  species: Species[];
  phys: Phys[];
  counts: number[];
  posts: Post[];
  hard: number;
}

export interface Unit {
  id: number; side: 0 | 1; sp: number; p: Phys;
  /** Giá bước vào từng loại ô, tính sẵn cho nhanh. */
  ct: Float64Array;
  x: number; y: number; px: number; py: number; face: 1 | -1;
  blood: number; max: number;
  bleed: number; bleedBy: Ref | null; bleedHow: Attack;
  dose: number; doseBy: Ref | null; doseHow: Cause;
  burn: number; burnBy: Ref | null;
  chill: number; chillBy: Ref | null; frozen: number;
  heat: number; breath: number; sta: number; tired: boolean;
  shell: number; legs: number; legHits: number; wingHits: number; wingBroken: boolean; eyeHits: number; blind: boolean;
  stun: number; panic: number; panicCd: number; flip: number; flipCd: number;
  air: boolean; low: number; under: boolean; digCd: number; shown: number;
  holding: Unit | null; hold: number; heldBy: Unit | null;
  cd: number; roarCd: number; run: number; wait: boolean; route: number;
  target: Unit | null; aim: number; useless: number;
  path: number[]; pi: number; pathAt: number; goal: number;
  rest: boolean; eat: number; sink: boolean; submerged: boolean;
  risen: boolean; rising: number; dead: boolean; deadAt: number;
  cause: Cause; by: Ref | null; mark: Partial<Record<Mark, number>>;
  swing: number; hurtAt: number; moving: boolean;
}

export interface Death {
  t: number; side: 0 | 1; sp: number; cause: Cause; by: Ref | null; how: Attack; flags: Mark[]; origin: number;
}
export interface LogLine { t: number; text: string; big: boolean }
export interface Fx { k: string; x: number; y: number; x2?: number; y2?: number; v?: number }
export interface Corpse { x: number; y: number; side: 0 | 1; sp: number; meat: number; at: number; face: 1 | -1 }

/** Nguồn gốc của một ô đã biến đổi, để giải thích được vì sao. */
export const O = { none: 0, melt: 1, thaw: 2, flood: 3, lava: 4, burnt: 5, froze: 6, dried: 7 } as const;

export function makeArmy(build: Build, posts: unknown): Army {
  const phys = build.species.map(derive);
  return {
    build, species: build.species, phys,
    counts: headcount(build.world, build.species),
    posts: cleanPosts(posts, phys, build.world),
    hard: hardiness(build.world),
  };
}

export class Battle {
  tick = 0;
  tile = new Uint8Array(N);
  origin = new Uint8Array(N);
  fire = new Uint8Array(N);
  fireBy = new Int8Array(N).fill(-1);
  fog = new Float32Array(N);
  /** Ô nào vừa đổi thì phần vẽ cập nhật lại. */
  dirty: number[] = [];
  units: Unit[] = [];
  corpses: Corpse[] = [];
  clouds: { x: number; y: number; t: number; by: Ref }[] = [];
  fx: Fx[] = [];
  log: LogLine[] = [];
  deaths: Death[] = [];
  force: [number, number][] = [];
  /** hits[bên][loài đánh][loài đỡ] = [tổng số đòn, số đòn vô hại, máu gây ra] */
  hits: [number, number, number][][][] = [[], []];
  /** Giây mà mỗi loài tung hoặc nhận đòn đầu tiên. */
  joined: number[][] = [[], []];
  env = { melt: 0, thaw: 0, flood: 0, lava: 0, burnt: 0, steam: 0, froze: 0 };
  over = false;
  winner: 0 | 1 | -1 = -1;
  /** Vùng còn lại khi đất sụp. */
  mx = 0;
  my = 0;
  private said = new Set<string>();
  private rng: Rng;
  private lavaLeft: [number, number];
  private floodLeft: [number, number];
  private total: [number, number] = [0, 0];

  constructor(public armies: [Army, Army], seed: number) {
    this.rng = new Rng(hash(seed, 555));
    const [a, b] = armies;
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        this.tile[y * BW + x] = a.build.world.grid[y * W + x];
        this.tile[y * BW + (BW - 1 - x)] = b.build.world.grid[y * W + x];
      }
    this.lavaLeft = [a.build.world.lavaFlow, b.build.world.lavaFlow];
    this.floodLeft = [a.build.world.flood, b.build.world.flood];
    // Xen kẽ hai bên để không bên nào luôn được đi trước.
    for (const s of [0, 1] as const)
      armies[s].species.forEach((_, i) => {
        this.hits[s].push(armies[1 - s].species.map(() => [0, 0, 0]));
        this.spawn(s, i);
      });
    for (const u of this.units) this.total[u.side] += u.p.upkeep;
    this.record();
  }

  world(s: 0 | 1): World { return this.armies[s].build.world; }
  at(x: number, y: number): number {
    const X = Math.floor(x);
    const Y = Math.floor(y);
    return X < 0 || Y < 0 || X >= BW || Y >= BH ? T.void : this.tile[Y * BW + X];
  }
  cell(u: { x: number; y: number }): number {
    return Math.min(BH - 1, Math.max(0, Math.floor(u.y))) * BW + Math.min(BW - 1, Math.max(0, Math.floor(u.x)));
  }
  time() { return this.tick * DT; }
  name(r: Ref) { return `⟦${r.side}:${r.sp}⟧`; }
  say(key: string, text: string, big = false) {
    if (this.said.has(key)) return;
    this.said.add(key);
    this.log.push({ t: this.time(), text, big });
  }

  private spawn(side: 0 | 1, sp: number) {
    const army = this.armies[side];
    const p = army.phys[sp];
    const post = army.posts[sp];
    const X0 = side === 0 ? post.x : BW - 1 - post.x;
    const cells: [number, number][] = [];
    const ct = new Float64Array(16);
    for (let t = 0; t < 16; t++) ct[t] = tileCost(p, t, false);
    for (let r = 0; r < 30 && cells.length < army.counts[sp]; r++)
      for (let dy = -r; dy <= r; dy++)
        for (let dx = -r; dx <= r; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
          const x = X0 + dx * (side === 0 ? 1 : -1);
          const y = post.y + dy;
          if (y < 0 || y >= BH) continue;
          if (side === 0 ? x < 0 || x > W - 2 : x >= BW || x < W + 1) continue;
          if (p.mass > 4 && (dx + dy) % 2 !== 0) continue;
          if (tileCost(p, this.tile[y * BW + x], false) < 5) cells.push([x, y]);
        }
    for (let i = 0; i < army.counts[sp]; i++) {
      const [cx, cy] = cells[i % Math.max(1, cells.length)] ?? [X0, post.y];
      const max = p.blood * army.hard;
      const u: Unit = {
        id: 0, side, sp, p, ct, x: cx + 0.5, y: cy + 0.5, px: cx + 0.5, py: cy + 0.5, face: side === 0 ? 1 : -1,
        blood: max, max, bleed: 0, bleedBy: null, bleedHow: p.attack, dose: 0, doseBy: null, doseHow: 'poison',
        burn: 0, burnBy: null, chill: 0, chillBy: null, frozen: 0, heat: 0, breath: 100, sta: p.stamina, tired: false,
        shell: p.shell, legs: 0, legHits: 0, wingHits: 0, wingBroken: false, eyeHits: 0, blind: false,
        stun: 0, panic: 0, panicCd: 0, flip: 0, flipCd: 0, air: p.fly && post.mind !== 'ambush', low: 0, under: false, digCd: 0, shown: 0,
        holding: null, hold: 0, heldBy: null, cd: (i % 5) * 0.12, roarCd: i * 1.7, run: 0,
        wait: post.mind === 'ambush' || post.mind === 'guard', route: post.mind === 'flank' ? 1 : 0,
        target: null, aim: 0, useless: 0, path: [], pi: 0, pathAt: -99, goal: -1,
        rest: false, eat: 0, sink: false, submerged: false, risen: false, rising: 0, dead: false, deadAt: 0,
        cause: 'end', by: null, mark: {}, swing: 0, hurtAt: -99, moving: false,
      };
      u.id = this.units.length;
      this.units.push(u);
    }
  }

  // ───────────────────────── Môi trường ─────────────────────────

  private front() { return Math.min(16, 1 + this.time() * 0.12); }
  private mix(x: number) {
    const f = this.front();
    return Math.max(0, Math.min(1, (x - (W - f)) / (2 * f)));
  }
  heatAt(i: number): number {
    const x = i % BW;
    const a = this.mix(x + 0.5);
    let h = this.world(0).heat * (1 - a) + this.world(1).heat * a;
    const t = this.tile[i];
    if (this.fire[i]) h += 3;
    if (t === T.lava) h += 4;
    else if (t === T.snow || t === T.ice) h -= 1;
    else if (t === T.shallow || t === T.deep) h += (5 - h) * 0.3;
    return h;
  }
  private deathAt(x: number) {
    const a = this.mix(x);
    return this.world(0).death * (1 - a) + this.world(1).death * a;
  }

  private setTile(i: number, t: number, origin: number) {
    if (this.tile[i] === t) return;
    this.tile[i] = t;
    if (origin) this.origin[i] = origin;
    this.dirty.push(i);
    if (t !== T.forest && t !== T.grass) this.fire[i] = 0;
  }
  private around(i: number, f: (j: number) => void) {
    const x = i % BW;
    if (x > 0) f(i - 1);
    if (x < BW - 1) f(i + 1);
    if (i >= BW) f(i - BW);
    if (i < N - BW) f(i + BW);
  }
  private steam(i: number, v: number) {
    const x0 = i % BW;
    const y0 = (i / BW) | 0;
    for (let y = Math.max(0, y0 - 3); y <= Math.min(BH - 1, y0 + 3); y++)
      for (let x = Math.max(0, x0 - 3); x <= Math.min(BW - 1, x0 + 3); x++) {
        const d = Math.abs(x - x0) + Math.abs(y - y0);
        this.fog[y * BW + x] = Math.min(9, this.fog[y * BW + x] + v / (1 + d));
      }
    this.env.steam++;
  }
  ignite(i: number, by: 0 | 1 | -1) {
    const t = this.tile[i];
    if (this.fire[i] || (t !== T.forest && t !== T.grass)) return;
    this.fire[i] = t === T.forest ? 16 : 7;
    this.fireBy[i] = by;
    this.dirty.push(i);
    this.env.burnt++;
    if (this.env.burnt === 12) this.say('wildfire', 'Lửa bén vào cỏ cây và lan thành biển lửa.', true);
  }

  private stepEnv() {
    const r = this.rng;
    const t0 = this.time();
    // Dung nham và nước tràn qua chiến tuyến.
    for (const s of [0, 1] as const) {
      const dir = s === 0 ? 1 : -1;
      for (const kind of [T.lava, T.shallow] as const) {
        const left = kind === T.lava ? this.lavaLeft : this.floodLeft;
        if (left[s] <= 0) continue;
        for (let k = 0; k < (kind === T.lava ? 10 : 14) && left[s] > 0; k++) {
          const y = r.int(BH);
          const x = s === 0 ? W - 12 + r.int(24) : W + 11 - r.int(24);
          const i = y * BW + x;
          const c = this.tile[i];
          const src = kind === T.lava ? c === T.lava : c === T.shallow || c === T.deep;
          const nx = x + dir;
          if (nx < 0 || nx >= BW) continue;
          const seam = kind === T.shallow ? Math.abs(x - W) <= 1 && t0 < 25 : Math.abs(x - W) <= 1 && t0 < 14;
          if (!src && !seam) continue;
          const j = y * BW + nx;
          const n = this.tile[j];
          if (n === T.cliff || n === T.void || n === T.lava || n === T.shallow || n === T.deep || n === T.ice) continue;
          this.setTile(j, kind, kind === T.lava ? O.lava : O.flood);
          left[s]--;
          if (kind === T.lava) this.env.lava++;
          else this.env.flood++;
        }
      }
    }
    if (this.env.lava === 6 || this.env.lava === 7) this.say('lavaflow', 'Dung nham tràn qua chiến tuyến, thiêu cháy mọi thứ trên đường đi.', true);
    if (this.env.flood >= 8) this.say('flood', 'Nước dâng cao, tràn sang thế giới bên kia.', true);

    const fog = this.fog;
    for (let i = 0; i < N; i++) {
      const t = this.tile[i];
      if (fog[i] > 0) fog[i] = Math.max(0, fog[i] * 0.985 - 0.012);
      if (t === T.void) continue;
      if (t === T.lava) {
        this.around(i, (j) => {
          const n = this.tile[j];
          if (n === T.shallow || n === T.deep || n === T.ice) {
            if (r.next() < 0.25) {
              this.steam(j, 4);
              this.setTile(j, n === T.deep || n === T.ice ? T.shallow : T.mud, n === T.ice ? O.thaw : O.dried);
              if (r.next() < 0.6) this.setTile(i, T.rock, O.lava);
              this.say('steam', 'Dung nham gặp nước: hơi nước bốc lên mù mịt, mắt thường không nhìn thấy gì.', true);
            }
          } else if (n === T.snow && r.next() < 0.3) {
            this.setTile(j, T.mud, O.melt);
            this.env.melt++;
            this.steam(j, 1.5);
          } else if ((n === T.forest || n === T.grass) && r.next() < 0.08) this.ignite(j, -1);
        });
        if (this.origin[i] === O.lava && r.next() < 0.006) this.setTile(i, T.rock, O.lava);
        continue;
      }
      if (this.fire[i]) {
        this.fire[i]--;
        const by = this.fireBy[i] as 0 | 1 | -1;
        this.around(i, (j) => {
          const n = this.tile[j];
          const c = n === T.forest ? 0.16 : n === T.grass ? 0.1 : n === T.snow ? -1 : 0;
          if (c < 0) {
            if (r.next() < 0.1) { this.setTile(j, T.mud, O.melt); this.env.melt++; }
          } else if (c && !this.fire[j]) {
            // Nhà ẩm ướt thì lửa khó lan.
            const wet = this.world(j % BW < W ? 0 : 1).water;
            if (r.next() < c * (wet >= 7 ? 0.45 : wet <= 2 ? 1.4 : 1)) this.ignite(j, by);
          }
        });
        if (!this.fire[i]) this.setTile(i, T.ash, O.burnt);
        continue;
      }
      if (t === T.snow || t === T.ice || t === T.shallow || t === T.deep) {
        const h = this.heatAt(i);
        if (t === T.snow && h >= 3.6 && r.next() < 0.018 * (h - 2.6)) {
          this.setTile(i, T.mud, O.melt);
          if (++this.env.melt === 14) this.say('melt', 'Hơi nóng làm tuyết tan. Mặt đất biến thành bùn lầy.', true);
        } else if (t === T.ice && h >= 3.4 && r.next() < 0.014 * (h - 2.4)) {
          let deep = 0;
          this.around(i, (j) => { if (this.tile[j] === T.deep || this.tile[j] === T.ice) deep++; });
          this.setTile(i, deep >= 3 ? T.deep : T.shallow, O.thaw);
          if (++this.env.thaw === 8) this.say('thaw', 'Mặt băng nứt vỡ, để lộ làn nước đen bên dưới.', true);
        } else if ((t === T.shallow || t === T.deep) && h <= 2.4 && r.next() < (t === T.deep ? 0.006 : 0.02)) {
          this.setTile(i, T.ice, O.froze);
          if (++this.env.froze === 10) this.say('freeze', 'Giá rét tràn sang, mặt nước đông thành băng.', true);
        } else if (t === T.shallow && h >= 8 && r.next() < 0.01) {
          this.setTile(i, T.mud, O.dried);
          this.steam(i, 1.5);
        }
      }
    }
    // Tận thế: đất sụp từ rìa vào giữa.
    if (t0 >= CRUMBLE_AT) {
      this.say('crumble', 'Hai thế giới không chịu nổi nhau nữa. Mặt đất bắt đầu sụp từ rìa vào.', true);
      const k = Math.min(1, (t0 - CRUMBLE_AT) / 95);
      this.mx = Math.floor(k * 23);
      this.my = Math.floor(k * 8);
      for (let y = 0; y < BH; y++)
        for (let x = 0; x < BW; x++) {
          if (x >= this.mx && x < BW - this.mx && y >= this.my && y < BH - this.my) continue;
          const i = y * BW + x;
          if (this.tile[i] !== T.void && r.next() < 0.45) this.setTile(i, T.void, 0);
        }
    }
    for (const c of this.clouds) {
      c.t -= 0.5;
      for (const u of this.units)
        if (!u.dead && !u.air && !u.under && !u.p.undead && this.d2(u, c) < 4) this.poison(u, 0.1, c.by, 'cloud');
    }
    this.clouds = this.clouds.filter((c) => c.t > 0);
    for (const u of this.units) if (!u.dead && u.flipCd <= 0 && u.flip <= 0) this.tryFlip(u);
  }

  // ───────────────────────── Tiện ích ─────────────────────────

  private d2(a: { x: number; y: number }, b: { x: number; y: number }) {
    return (a.x - b.x) * (a.x - b.x) + (a.y - b.y) * (a.y - b.y);
  }
  private dist(a: { x: number; y: number }, b: { x: number; y: number }) { return Math.sqrt(this.d2(a, b)); }
  private isWet(i: number) { const t = this.tile[i]; return t === T.shallow || t === T.deep || t === T.toxic; }
  private flag(u: Unit, m: Mark) { u.mark[m] = this.tick; }
  armour(u: Unit): 0 | 1 | 2 {
    if (!u.p.shell) return 0;
    return u.shell <= 0 ? 2 : u.shell <= u.p.shell * 0.6 ? 1 : 0;
  }
  private coldBlood(p: Phys) { return p.hide === 'scale' || p.hide === 'chitin' || p.undead; }

  private lose(u: Unit, n: number, cause: Cause, by: Ref | null) {
    if (n <= 0) return;
    u.blood -= n;
    u.cause = cause;
    u.by = by;
  }
  private poison(u: Unit, dose: number, by: Ref | null, how: Cause) {
    if (u.p.undead) return;
    u.dose = Math.min(5, u.dose + dose);
    u.doseBy = by;
    u.doseHow = how;
  }
  private scare(u: Unit, sec: number, ): boolean {
    if (u.p.fearless || u.risen || u.panicCd > 0 || u.dead) return false;
    if (u.p.pack && this.mates(u, 5) >= 2) return false;
    u.panic = sec;
    u.panicCd = 12;
    u.target = null;
    this.flag(u, 'panic');
    return true;
  }
  private mates(u: Unit, r: number): number {
    let n = 0;
    for (const v of this.units) if (v !== u && !v.dead && v.side === u.side && v.sp === u.sp && this.d2(u, v) < r * r) n++;
    return n;
  }

  /** Câu hỏi thứ nhất: có nhận ra nó ở đó không? */
  private sees(u: Unit, v: Unit): boolean {
    const d2 = this.d2(u, v);
    const p = u.p;
    if (v.under) return p.sense === 'tremor' && d2 < p.range * p.range;
    if (d2 < 3.2) return true;
    const R = p.range;
    if (d2 > (R + 5) * (R + 5)) return false;
    const vi = this.cell(v);
    const lit = v.shown > 0 || v.burn > 0;
    switch (p.sense) {
      case 'smell':
        return d2 < R * R && !v.air && !v.submerged && !v.p.undead;
      case 'tremor':
        return d2 < R * R && !v.air && this.tile[vi] !== T.deep;
      case 'echo':
        return d2 < R * R;
      case 'warmth':
        return d2 < R * R && !v.submerged && !this.coldBlood(v.p);
      default: {
        if (u.blind) return false;
        let r = v.p.fly && v.air ? R + 2 : R;
        if (!p.seeAll) {
          if (this.fog[this.cell(u)] > 1 || this.fog[vi] > 1) { if (d2 > 4.84 && d2 < r * r) this.flag(u, 'fog'); r = 2.2; }
          else if (!lit) {
            if (this.tile[vi] === T.forest && !v.air) r = 3;
            if (v.submerged) r = 2.5;
            if (this.hidden(v)) r = 2;
          }
        } else if (v.submerged && !lit) r = 4;
        return d2 < r * r;
      }
    }
  }
  /** Đang ngụy trang hoàn hảo với mắt thường. */
  private hidden(v: Unit): boolean {
    if (v.shown > 0 || v.burn > 0) return false;
    if (v.p.camo === 'all') return !v.air;
    if (v.p.camo === 'snow') { const t = this.tile[this.cell(v)]; return !v.air && (t === T.snow || t === T.ice); }
    return false;
  }
  private lurking(u: Unit): boolean {
    return u.under || u.submerged || this.hidden(u) || (u.wait && this.tile[this.cell(u)] === T.forest);
  }

  /** Câu hỏi thứ hai: có với tới được không? */
  private canTouch(u: Unit, v: Unit): boolean {
    if (v.under) return u.p.attack === 'crush';
    const melee = u.p.reach < 2;
    if (v.air && v.low <= 0 && melee && !u.air) return false;
    if (v.submerged && v.shown <= 0 && !(u.p.swim > 0 || u.p.attack === 'shock' || u.p.attack === 'frost')) return false;
    return true;
  }

  // ───────────────────────── Suy nghĩ ─────────────────────────

  private setTarget(u: Unit, v: Unit | null) {
    if (u.target === v) return;
    if (u.target) u.target.aim--;
    u.target = v;
    if (v) v.aim++;
    u.pathAt = -99;
    u.run = 0;
  }

  private think(u: Unit) {
    const p = u.p;
    const mind = this.armies[u.side].posts[u.sp].mind;
    if (u.holding) return;
    let best: Unit | null = null;
    let bs = 0;
    let near = 99;
    for (const v of this.units) {
      if (v.dead || v.side === u.side || !this.sees(u, v)) continue;
      const d = this.dist(u, v);
      if (d < near) near = d;
      if (mind === 'ambush' && u.wait && d > (this.lurking(u) ? 3.6 : 6) && u.hurtAt < this.tick - 30) continue;
      if (mind === 'guard' && u.wait && (u.side === 0 ? v.x > W + 3 : v.x < W - 3) && u.hurtAt < this.tick - 30) continue;
      const touch = this.canTouch(u, v);
      const b = strike(p, v.p, this.armour(v), p.attack === 'gore' && !p.legless, v.flip > 0);
      let use = b.depth + (b.crack > 0 ? 0.35 : 0);
      if (v.p.undead && p.attack === 'sting') use *= 0.4;
      if (!touch) use *= 0.12;
      let s = (use + 0.04) * (1.5 - 0.6 * (v.blood / v.max)) / (2.5 + d);
      if (v.flip > 0 || v.frozen > 0) s *= 1.8;
      if (mind === 'hunt') s *= v.aim > 5 ? 0.8 : 1 + 0.1 * v.aim;
      if (mind === 'flank' && (v.p.reach > 2 || v.p.mass < 3)) s *= 1.6;
      if (v === u.target) s *= 1.15;
      if (v.heldBy && v.heldBy.side === u.side) s *= 1.2;
      if (s > bs) { bs = s; best = v; }
    }
    if (!best) {
      // Nghe theo tiếng gọi của đồng loại gần đó.
      let bd = 49;
      if (!u.wait)
        for (const v of this.units) {
          if (v.dead || v.side !== u.side || !v.target || v.target.dead || v.target.under) continue;
          const d = this.d2(u, v);
          if (d < bd) { bd = d; best = v.target; }
        }
    } else if (u.wait) {
      u.wait = false;
      if (mind === 'ambush') for (const v of this.units) if (v.side === u.side && v.sp === u.sp && this.d2(u, v) < 64) v.wait = false;
    }
    this.setTarget(u, best);
    if (u.wait && this.time() > 45) u.wait = false;

    // Nghỉ lấy sức khi an toàn.
    if (!p.fury) {
      if (u.sta < p.stamina * 0.22 && near > 5) u.rest = true;
      if (u.sta > p.stamina * 0.75 || near < 2.5) u.rest = false;
    }
    // Chui xuống đất để áp sát.
    if (p.dig && !u.under && u.digCd <= 0 && best && !u.tired && u.burn <= 0) {
      const d = this.dist(u, best);
      if (d > 2.6 && d < 14 && DIGGABLE.has(this.tile[this.cell(u)])) { u.under = true; this.fx.push({ k: 'dig', x: u.x, y: u.y }); }
    }
    // Tiếng gầm.
    if (p.roar && u.roarCd <= 0 && near < 5) {
      u.roarCd = 16;
      this.fx.push({ k: 'roar', x: u.x, y: u.y });
      let n = 0;
      for (const v of this.units)
        if (!v.dead && v.side !== u.side && this.d2(u, v) < 36 && !v.p.stunproof && this.scare(v, v.p.sense === 'echo' ? 4.4 : 2.4)) n++;
      if (n >= 3) this.say(`roar${u.side}${u.sp}`, `Tiếng gầm của ${this.name(u)} khiến cả bầy địch bỏ chạy tán loạn.`);
    }
    if (p.pack && this.mates(u, 7) === 0 && this.armies[u.side].counts[u.sp] > 2 && near < 6) this.scare(u, 2);
  }

  // ───────────────────────── Di chuyển ─────────────────────────

  private speedAt(u: Unit): number {
    const p = u.p;
    if (u.air) return p.speed * 1.25 * (u.tired ? 0.6 : 1) + 0.6;
    const t = this.tile[this.cell(u)];
    let s = p.speed;
    if (u.under) return s * 0.95;
    if (t === T.deep || (t === T.shallow && p.swim > s)) s = p.swim > 0 ? p.swim : p.floats ? 0.6 : p.mass >= 6 ? 0.12 : 0.4;
    else s /= Math.min(6, u.ct[t]);
    s *= u.legs === 0 ? 1 : u.legs === 1 ? 0.6 : 0.32;
    if (u.tired) s *= 0.55;
    if (u.chill > 25) s *= 1 - Math.min(0.55, (u.chill - 25) / 130);
    if (u.panic > 0) s *= 1.2;
    else if (this.armies[u.side].posts[u.sp].mind === 'hunt') s *= 1.08;
    if (u.risen) s *= 0.75;
    if (t === T.mud && p.mud < 0.7) this.flag(u, 'mud');
    return s;
  }

  private costAt(u: Unit, i: number): number {
    const t = this.tile[i];
    if (u.air) return t === T.void ? NO : 1;
    const c = u.under ? (DIGGABLE.has(t) ? 1 : NO) : u.ct[t];
    return this.fire[i] && !u.p.fireproof ? c + 9 : c;
  }

  private lineClear(u: Unit, x1: number, y1: number): boolean {
    const dx = x1 - u.x;
    const dy = y1 - u.y;
    const n = Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) * 2);
    for (let k = 1; k <= n; k++) {
      const x = Math.floor(u.x + (dx * k) / n);
      const y = Math.floor(u.y + (dy * k) / n);
      if (x < 0 || y < 0 || x >= BW || y >= BH) return false;
      if (this.costAt(u, y * BW + x) > 1.8) return false;
    }
    return true;
  }

  private g = new Float64Array(N);
  private from = new Int32Array(N);
  private stamp = new Int32Array(N);
  private closed = new Int32Array(N);
  private gen = 0;
  private heapK: number[] = [];
  private heapV: number[] = [];
  private push(k: number, v: number) {
    const K = this.heapK, V = this.heapV;
    let i = K.length;
    K.push(k); V.push(v);
    while (i > 0) {
      const q = (i - 1) >> 1;
      if (K[q] <= k) break;
      K[i] = K[q]; V[i] = V[q];
      i = q;
    }
    K[i] = k; V[i] = v;
  }
  private pop(): number {
    const K = this.heapK, V = this.heapV;
    const top = V[0];
    const k = K.pop()!;
    const v = V.pop()!;
    const n = K.length;
    if (n) {
      let i = 0;
      for (;;) {
        let c = i * 2 + 1;
        if (c >= n) break;
        if (c + 1 < n && K[c + 1] < K[c]) c++;
        if (K[c] >= k) break;
        K[i] = K[c]; V[i] = V[c];
        i = c;
      }
      K[i] = k; V[i] = v;
    }
    return top;
  }

  /** A* trên lưới. Không tới được thì đi tới chỗ gần nhất có thể. */
  private findPath(u: Unit, goal: number): number[] {
    const gen = ++this.gen;
    const start = this.cell(u);
    const gx = goal % BW;
    const gy = (goal / BW) | 0;
    const h = (x: number, y: number) => {
      const dx = x > gx ? x - gx : gx - x;
      const dy = y > gy ? y - gy : gy - y;
      return (dx + dy - 0.6 * (dx < dy ? dx : dy)) * 0.75;
    };
    const { g, from, stamp, closed } = this;
    this.heapK.length = 0;
    this.heapV.length = 0;
    g[start] = 0; stamp[start] = gen; from[start] = -1;
    let best = start;
    let bh = h(start % BW, (start / BW) | 0);
    this.push(bh, start);
    let guard = 0;
    while (this.heapV.length && guard++ < 1600) {
      const i = this.pop();
      if (closed[i] === gen) continue;
      closed[i] = gen;
      const x = i % BW;
      const y = (i / BW) | 0;
      const hi = h(x, y);
      if (hi < bh) { bh = hi; best = i; }
      if (i === goal) break;
      const gi = g[i];
      const cR = x + 1 < BW ? this.costAt(u, i + 1) : NO;
      const cL = x > 0 ? this.costAt(u, i - 1) : NO;
      const cD = y + 1 < BH ? this.costAt(u, i + BW) : NO;
      const cU = y > 0 ? this.costAt(u, i - BW) : NO;
      const add = (j: number, X: number, Y: number, c: number) => {
        const v = gi + c;
        if (closed[j] !== gen && (stamp[j] !== gen || v < g[j])) {
          stamp[j] = gen; g[j] = v; from[j] = i;
          this.push(v + h(X, Y), j);
        }
      };
      if (cR < NO) add(i + 1, x + 1, y, cR);
      if (cL < NO) add(i - 1, x - 1, y, cL);
      if (cD < NO) add(i + BW, x, y + 1, cD);
      if (cU < NO) add(i - BW, x, y - 1, cU);
      if (cR < NO && cD < NO) { const c = this.costAt(u, i + BW + 1); if (c < NO) add(i + BW + 1, x + 1, y + 1, c * 1.4); }
      if (cR < NO && cU < NO) { const c = this.costAt(u, i - BW + 1); if (c < NO) add(i - BW + 1, x + 1, y - 1, c * 1.4); }
      if (cL < NO && cD < NO) { const c = this.costAt(u, i + BW - 1); if (c < NO) add(i + BW - 1, x - 1, y + 1, c * 1.4); }
      if (cL < NO && cU < NO) { const c = this.costAt(u, i - BW - 1); if (c < NO) add(i - BW - 1, x - 1, y - 1, c * 1.4); }
    }
    const out: number[] = [];
    for (let i = best; i !== start && i >= 0; i = from[i]) out.push(i);
    out.reverse();
    return out;
  }

  private walk(u: Unit, x: number, y: number, mul = 1) {
    x = Math.max(0.3, Math.min(BW - 0.3, x));
    y = Math.max(0.3, Math.min(BH - 0.3, y));
    let tx = x;
    let ty = y;
    const far = this.d2(u, { x, y });
    if (far < 0.01) return;
    if (!u.air && !this.lineClear(u, x, y)) {
      const goal = Math.floor(y) * BW + Math.floor(x);
      const age = this.tick - u.pathAt;
      if (age > 22 || (u.goal !== goal && age > 9) || u.pi >= u.path.length) {
        if (age > 6) {
          u.path = this.findPath(u, goal);
          u.pi = 0; u.pathAt = this.tick; u.goal = goal;
        }
      }
      if (u.pi < u.path.length) {
        const c = u.path[u.pi];
        tx = (c % BW) + 0.5;
        ty = ((c / BW) | 0) + 0.5;
        if (this.d2(u, { x: tx, y: ty }) < 0.2) {
          u.pi++;
          if (u.pi < u.path.length) { tx = (u.path[u.pi] % BW) + 0.5; ty = ((u.path[u.pi] / BW) | 0) + 0.5; }
        }
      } else {
        // Hết đường: đứng ở mép nhìn sang.
        u.run = 0;
        return;
      }
    }
    const dx = tx - u.x;
    const dy = ty - u.y;
    const d = Math.sqrt(dx * dx + dy * dy);
    if (d < 0.02) return;
    const sp = this.speedAt(u) * mul;
    const st = Math.min(d, sp * DT);
    const nx = u.x + (dx / d) * st;
    const ny = u.y + (dy / d) * st;
    this.shift(u, nx, ny);
    if (Math.abs(dx) > 0.15) u.face = dx > 0 ? 1 : -1;
    u.moving = true;
    // Lấy đà.
    if (sp > u.p.speed * 0.8 && !u.p.legless) u.run += st;
    else u.run = 0;
    const m = u.p.mass;
    u.sta -= (u.air ? 0 : 0.5 + 0.28 * m) * mul * DT * (u.under ? 1.4 : 1) * (this.tile[this.cell(u)] === T.mud && u.p.mud < 0.7 && !u.air ? 1.8 : 1);
  }

  /** Di chuyển tới vị trí mới nếu đứng được, không thì trượt theo mép. */
  private shift(u: Unit, x: number, y: number) {
    x = Math.max(0.2, Math.min(BW - 0.2, x));
    y = Math.max(0.2, Math.min(BH - 0.2, y));
    const here = this.cell(u);
    const ok = (X: number, Y: number) => {
      const j = Math.floor(Y) * BW + Math.floor(X);
      return j === here || this.costAt(u, j) < NO;
    };
    if (ok(x, y)) { u.x = x; u.y = y; }
    else if (ok(x, u.y)) u.x = x;
    else if (ok(u.x, y)) u.y = y;
  }

  private nearestTile(u: Unit, ok: (t: number, i: number) => boolean, R: number): number {
    const x0 = Math.floor(u.x);
    const y0 = Math.floor(u.y);
    for (let r = 1; r <= R; r++) {
      let best = -1;
      let bd = 1e9;
      for (let dy = -r; dy <= r; dy++)
        for (let dx = -r; dx <= r; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
          const X = x0 + dx, Y = y0 + dy;
          if (X < 0 || Y < 0 || X >= BW || Y >= BH) continue;
          const i = Y * BW + X;
          if (!ok(this.tile[i], i)) continue;
          const d = dx * dx + dy * dy;
          if (d < bd) { bd = d; best = i; }
        }
      if (best >= 0) return best;
    }
    return -1;
  }

  // ───────────────────────── Đánh ─────────────────────────

  private tryFlip(u: Unit) {
    const p = u.p;
    if (u.air || u.under || p.steady || p.mass < 5 || !p.shell || this.armour(u) === 2) return;
    const stuck = this.tile[this.cell(u)] === T.mud && p.mud < 0.7;
    if (!stuck && !u.tired && u.stun <= 0) return;
    let n = 0;
    let m = 0;
    let who: Unit | null = null;
    for (const v of this.units) {
      if (v.dead || v.side === u.side || v.air || v.under || v.stun > 0 || v.p.reach >= 2) continue;
      if (this.d2(u, v) < 3.4) { n++; m += v.p.mass; who ??= v; }
    }
    if (n < 3 || m < p.mass * 0.8 || !who) return;
    u.flip = 5; u.flipCd = 13; u.stun = Math.max(u.stun, 1);
    this.flag(u, 'flip');
    this.fx.push({ k: 'flip', x: u.x, y: u.y });
    this.say(`flip${u.side}${u.sp}`, `${this.name(u)} ${stuck ? 'lún trong bùn' : 'kiệt sức'}, bị ${this.name(who)} lật ngửa để lộ bụng mềm.`, true);
  }

  private breakWing(u: Unit, by: Ref) {
    if (!u.p.fly || u.wingBroken) return;
    u.wingHits++;
    if (u.wingHits < (u.p.frail ? 2 : 6)) return;
    u.wingBroken = true;
    this.flag(u, 'wing');
    this.say(`wing${u.side}${u.sp}`, `${this.name(u)} bị ${this.name(by)} đánh gãy cánh, rơi xuống đất.`);
    if (u.air) this.fall(u);
  }
  private fall(u: Unit) {
    u.air = false;
    this.fx.push({ k: 'fall', x: u.x, y: u.y });
    const t = this.tile[this.cell(u)];
    if (t === T.void) return;
    if (t !== T.deep && t !== T.shallow) this.lose(u, 6 + u.p.mass * 5, 'fall', null);
    u.stun = Math.max(u.stun, 0.8);
  }

  private hit(u: Unit, v: Unit, mul: number, main: boolean) {
    const p = u.p;
    const q = v.p;
    const vi = this.cell(v);
    const charge = p.attack === 'gore' && u.run >= 3;
    const wasArmour = this.armour(v);
    const b = strike(p, q, wasArmour, charge, v.flip > 0);
    const rec = this.hits[u.side][u.sp][v.sp];
    let surprise = 1;
    if (main && this.lurking(u) && !q.noAmbush && !this.knows(v, u)) {
      surprise = 1.9;
      this.flag(v, 'ambush');
      this.say(`amb${u.side}${u.sp}${v.sp}`, `${this.name(u)} ${u.under ? 'trồi lên từ lòng đất' : u.submerged ? 'lao lên từ dưới nước' : 'lao ra từ chỗ nấp'}, đánh úp ${this.name(v)}.`);
    }
    if (b.crack > 0) {
      v.shell -= b.crack * (v.frozen > 0 ? 2 : 1);
      this.flag(v, 'crack');
      if (wasArmour < 2 && this.armour(v) === 2) {
        this.fx.push({ k: 'crack', x: v.x, y: v.y });
        this.say(`crack${u.side}${u.sp}${v.sp}`, `${ATTACK_NAME[p.attack]} của ${this.name(u)} phá vỡ lớp vỏ của ${this.name(v)}.`, true);
      }
    }
    let depth = b.depth * mul;
    if (v.frozen > 0 && p.attack === 'crush') { depth *= 1.8; this.say(`shat${u.side}`, `${this.name(u)} đập vỡ vụn ${this.name(v)} đang đông cứng.`); }
    let dmg = p.wound * this.armies[u.side].hard * 0.5 + p.wound * 0.5;
    dmg *= depth * surprise * (charge ? 1.6 : 1) * (p.fury && u.blood < u.max * 0.45 ? 1.15 : 1);
    if (main) rec[0]++;
    this.joined[u.side][u.sp] ??= this.time();
    this.joined[v.side][v.sp] ??= this.time();
    if (depth <= 0.05) {
      if (main) {
        rec[1]++;
        this.fx.push({ k: 'block', x: v.x, y: v.y });
        if (b.why && rec[1] === 3) this.say(`blk${u.side}${u.sp}${v.sp}`, `${this.name(u)} đánh ${this.name(v)} vô ích: ${b.why}.`);
      }
    } else {
      this.lose(v, dmg, p.attack, u);
      rec[2] += dmg;
      v.hurtAt = this.tick;
      this.fx.push({ k: 'hit', x: v.x, y: v.y, v: dmg });
      if (b.why && depth >= 1.2 && rec[0] >= 2) this.say(`eff${u.side}${u.sp}${v.sp}`, `${this.name(u)} đánh trúng điểm yếu của ${this.name(v)}: ${b.why}.`);
      if (p.bleed > 0 && !q.undead && !v.risen) {
        v.bleed = Math.min(6, v.bleed + p.bleed * depth);
        v.bleedBy = u; v.bleedHow = p.attack;
      }
      if (q.fly && depth > 0.3 && (v.air || p.attack === 'crush' || p.attack === 'gore')) this.breakWing(v, u);
    }
    v.shown = Math.max(v.shown, 1);

    // Câu hỏi thứ ba: hậu quả là gì?
    switch (p.attack) {
      case 'slash':
        if (u.p.fly && depth > 0.3 && !v.blind && q.sense === 'sight') {
          v.eyeHits++;
          if (v.eyeHits >= (q.noAmbush ? 6 : 3)) {
            v.blind = true; this.flag(v, 'blind');
            this.say(`blind${u.side}${u.sp}${v.sp}`, `${this.name(u)} bổ từ trên trời xuống, cào mù mắt ${this.name(v)}.`);
          }
        }
        break;
      case 'gore':
        if (charge) {
          u.run = 0;
          this.fx.push({ k: 'charge', x: v.x, y: v.y });
          if (!q.steady && q.mass < p.mass * 1.5) {
            const d = this.dist(u, v) || 1;
            this.shift(v, v.x + ((v.x - u.x) / d) * 1.2, v.y + ((v.y - u.y) / d) * 1.2);
            if (!q.stunproof) v.stun = Math.max(v.stun, 0.6);
          }
        }
        break;
      case 'crush':
        if (depth > 0.2 && !q.legless && !v.air) {
          v.legHits++;
          const need = q.thinLegs ? 1 : q.tough ? 6 : 3;
          if (v.legHits >= need && v.legs < 2) {
            v.legs++; v.legHits = 0;
            this.say(`leg${u.side}${u.sp}${v.sp}`, `Đuôi chùy của ${this.name(u)} đánh gãy chân ${this.name(v)}.`);
          }
        }
        if (main) for (const w of this.units) if (w !== v && !w.dead && w.side !== u.side && !w.air && w.p.mass <= 2 && this.d2(w, v) < 1.7) this.hit(u, w, 0.7, false);
        break;
      case 'sting':
        if (depth > 0.05) this.poison(v, 1.3 * p.venom * Math.min(1, b.depth), u, 'poison');
        break;
      case 'fire':
        if (this.isWet(vi) || v.submerged) {
          this.steam(vi, 0.7);
          this.say(`wetfire${u.side}`, `Lửa của ${this.name(u)} tắt ngóm vì ${this.name(v)} đứng dưới nước.`);
        } else if (q.flammable > 0) {
          v.burn = Math.max(v.burn, 3.4 * Math.min(1.5, q.flammable)); v.burnBy = u;
          if (q.flammable >= 1.5 && !q.fearless) this.scare(v, 1.6);
        }
        if (!v.air) this.ignite(vi, u.side);
        if (this.tile[vi] === T.snow) { this.setTile(vi, T.mud, O.melt); this.env.melt++; }
        if (this.tile[vi] === T.ice) this.setTile(vi, T.shallow, O.thaw);
        if (main) for (const w of this.units) if (w !== v && !w.dead && w.side !== u.side && !w.under && w.air === v.air && this.d2(w, v) < 1.4) this.hit(u, w, 0.55, false);
        break;
      case 'acid':
        if (depth > 0.05) this.flag(v, 'crack');
        break;
      case 'shock':
        if (depth > 0.05 && !q.stunproof) v.stun = Math.max(v.stun, 0.55);
        if (main && this.isWet(vi) && !v.air) {
          let n = 0;
          for (const w of this.units)
            if (w !== v && w !== u && !w.dead && !w.air && !w.under && this.isWet(this.cell(w)) && this.d2(w, v) < 12) {
              if (w.side === u.side) {
                this.lose(w, dmg * 0.4, 'shock', u);
                this.say(`selfshock${u.side}`, `Điện truyền qua nước, ${this.name(u)} giật luôn cả quân mình.`);
              } else { this.hit(u, w, 0.6, false); n++; }
            }
          if (n >= 2) this.say(`chain${u.side}${u.sp}`, `Tia điện của ${this.name(u)} truyền qua nước, giật cả vùng.`, true);
        }
        break;
      case 'grip':
        if (main && !u.holding && !v.heldBy && b.depth > 0.3 && !v.air) {
          if (q.mass > p.mass * 2) this.say(`big${u.side}${u.sp}${v.sp}`, `${this.name(u)} không giữ nổi ${this.name(v)} vì nó quá to.`);
          else { u.holding = v; v.heldBy = u; u.hold = 2.6; }
        }
        break;
      case 'frost':
        if (depth > 0.05) {
          v.chill = Math.min(130, v.chill + 34 * b.depth * mul * (this.heatAt(vi) >= 7 ? 0.6 : 1));
          v.chillBy = u;
          v.burn = 0;
          if (v.chill >= 100 && v.frozen <= 0) {
            v.frozen = 2.8; v.chill = 55; this.flag(v, 'frozen');
            this.say(`froz${u.side}${u.sp}${v.sp}`, `Hơi băng của ${this.name(u)} làm ${this.name(v)} đông cứng tại chỗ.`);
          }
        }
        if (this.tile[vi] === T.shallow) { this.setTile(vi, T.ice, O.froze); this.env.froze++; }
        break;
    }
    // Phản đòn khi đánh giáp lá cà.
    if (main && p.reach < 1.6) {
      if (q.spike && p.attack !== 'crush' && p.hide !== 'stone') {
        this.lose(u, 4.5 * (p.hide === 'bone' ? 0.4 : 1), 'spike', v);
        this.say(`spk${u.side}${u.sp}${v.sp}`, `Gai lưng của ${this.name(v)} đâm ngược vào ${this.name(u)}.`);
      }
      if (q.toxic && (p.attack === 'bite' || p.attack === 'slash') && b.depth > 0.2) {
        this.poison(u, (p.attack === 'bite' ? 0.42 : 0.2) * q.toxic, v, 'poison');
        this.say(`tox${u.side}${u.sp}${v.sp}`, `${this.name(u)} ${p.attack === 'bite' ? 'cắn' : 'cào'} phải ${this.name(v)} và nhiễm độc từ máu nó.`);
      }
    }
  }

  /** v có đang biết tới u không. */
  private knows(v: Unit, u: Unit): boolean {
    return v.target === u || (!this.lurking(u) && this.sees(v, u));
  }

  private attack(u: Unit, v: Unit) {
    const p = u.p;
    let cd = p.cd;
    if (u.tired) cd *= 1.5;
    if (p.pack && this.mates(u, 4) >= 2) cd *= 0.85;
    if (p.fury && u.blood < u.max * 0.4) cd *= 0.62;
    if (u.chill > 40) cd *= 1.25;
    u.cd = cd;
    u.swing = 4;
    u.sta -= p.reach > 2 ? 6 : 1.2 + 0.2 * p.mass;
    u.face = v.x >= u.x ? 1 : -1;
    if (u.air && p.reach < 2) u.low = 0.9;
    if (p.reach > 2) this.fx.push({ k: p.attack, x: u.x, y: u.y, x2: v.x, y2: v.y });
    this.hit(u, v, 1, true);
    if (u.under) { u.under = false; u.digCd = 9; this.fx.push({ k: 'dig', x: u.x, y: u.y }); }
    u.shown = 2.5;
    u.wait = false;
  }

  // ───────────────────────── Từng con mỗi nhịp ─────────────────────────

  private body(u: Unit) {
    const p = u.p;
    const i = this.cell(u);
    const t = this.tile[i];
    const dec = (n: number) => (n > 0 ? Math.max(0, n - DT) : 0);
    u.stun = dec(u.stun); u.frozen = dec(u.frozen); u.panic = dec(u.panic); u.panicCd = dec(u.panicCd);
    u.flip = dec(u.flip); u.flipCd = dec(u.flipCd); u.cd = dec(u.cd); u.low = dec(u.low);
    u.digCd = dec(u.digCd); u.shown = dec(u.shown); u.roarCd = dec(u.roarCd); u.useless = dec(u.useless);
    if (u.swing > 0) u.swing--;
    if (u.panic > 0) this.flag(u, 'panic');
    if (u.flip > 0) this.flag(u, 'flip');
    if (u.heldBy) this.flag(u, 'held');
    if (u.tired) this.flag(u, 'tired');
    if (u.blind) this.flag(u, 'blind');

    // Máu chảy, độc, lửa.
    if (u.bleed > 0) {
      this.lose(u, u.bleed * DT, 'bleed', u.bleedBy);
      const cursed = this.deathAt(u.x) >= 6 && this.world(u.side).death < 5 && !u.p.undead;
      if (!cursed) u.bleed = Math.max(0, u.bleed - 0.28 * p.clot * DT);
      else this.say(`curse${u.side}`, `Tử khí ngấm vào vết thương của ${this.name(u)}, máu không chịu đông.`);
    }
    if (u.dose > 0) {
      this.lose(u, (u.dose * 2.4 * DT) / Math.max(0.6, massScale(p.mass)) * (0.7 + 0.3 * massScale(p.mass)), u.doseHow, u.doseBy);
      u.dose = Math.max(0, u.dose - 0.11 * DT);
    }
    if (u.burn > 0) {
      if ((this.isWet(i) && !u.air) || u.submerged) u.burn = 0;
      else {
        u.burn -= DT;
        this.lose(u, 5 * p.flammable * (0.6 + 0.4 * massScale(p.mass)) * DT, 'burn', u.burnBy);
      }
    }
    if (!u.air && !u.under) {
      if (this.fire[i] && p.flammable > 0) {
        u.burn = Math.max(u.burn, 1.2);
        const by = this.fireBy[i];
        if (by !== u.side || !u.burnBy) u.burnBy = by === 0 || by === 1 ? { side: by, sp: this.fireSpecies(by) } : null;
      }
      if (t === T.lava) this.lose(u, u.max * (p.fireproof ? 0.06 : 0.3) * DT, 'lava', null);
      if (t === T.toxic && this.world(u.side).death < 6) this.poison(u, 0.16 * DT * 3, null, 'poison');
      if (t === T.void) { this.lose(u, u.max * 0.8 * DT, 'void', null); }
    } else if (u.under && t === T.void) u.under = false;

    // Hơi thở.
    u.submerged = p.gill && t === T.deep && !u.air;
    u.sink = !u.air && t === T.deep && p.swim <= 0 && !p.floats && !p.gill;
    if (u.sink && !p.undead) {
      this.flag(u, 'wet');
      u.breath -= (p.mass >= 6 ? 14 : 9) * DT;
      this.say(`sink${u.side}${u.sp}`, `${this.name(u)} rơi xuống nước sâu và không biết bơi.`);
    }
    if (u.heldBy && !p.undead && u.heldBy.p.attack === 'grip') {
      const deep = t === T.deep && !p.gill;
      u.breath -= (deep ? 26 : 13) * DT;
      this.lose(u, u.heldBy.p.wound * 0.35 * DT, 'grip', u.heldBy);
    } else if (!p.air && !u.air && !this.isWet(i) && !p.undead) u.breath -= 2 * DT;
    else if (!p.air && u.air && !p.undead) u.breath -= 2 * DT;
    else if (!u.sink) u.breath = Math.min(100, u.breath + 22 * DT);
    if (u.breath <= 0) {
      u.breath = 0;
      const held = u.heldBy;
      this.lose(u, u.max * 0.16 * DT, held ? 'grip' : u.sink ? 'drown' : 'dry', held);
    }

    // Nóng lạnh. Quen khí hậu quê nhà bao nhiêu thì khổ ở xứ lạ bấy nhiêu.
    if (this.tick % 5 === 0 && !u.under) {
      const h = this.heatAt(i);
      const home = this.world(u.side).heat;
      const hot = h - (home + p.tolHigh);
      const cold = home - p.tolLow - h;
      if (hot > 0 && !p.undead) {
        u.heat = Math.min(100, u.heat + hot * 0.9);
        if (u.heat > 60) this.flag(u, 'alien');
      } else u.heat = Math.max(0, u.heat - 1.2);
      if (cold > 0 && !p.undead && !(p.frostproof && p.hide !== 'fur')) {
        if (u.chill < 95) u.chill = Math.min(95, u.chill + cold * 0.55);
        if (u.chill > 60) this.flag(u, 'alien');
      } else u.chill = Math.max(0, u.chill - 1.6);
      if (u.heat >= 60) {
        this.lose(u, u.max * 0.0032 * (u.heat / 60), 'heat', null);
        this.say(`hot${u.side}${u.sp}`, `${this.name(u)} say nóng trên đất lạ, sức cạn dần.`);
      }
      if (cold > 0 && u.chill >= 60) {
        this.lose(u, u.max * 0.0032 * (u.chill / 60), 'cold', null);
        this.say(`cold${u.side}${u.sp}`, `${this.name(u)} cóng trên đất lạ, cử động chậm hẳn.`);
      }
    }

    // Sức lực.
    if (u.air) u.sta -= (1.7 + 0.5 * p.mass) * (this.time() > CRUMBLE_AT ? 1.6 : 1) * (p.frail ? 1 : 1.15) * DT;
    else if (!u.moving) u.sta += (u.rest ? 9 : 5) * DT;
    else u.sta += 0.35 * DT;
    if (u.heat > 50) u.sta -= 1.2 * DT;
    u.sta = Math.max(0, Math.min(p.stamina, u.sta));
    if (!u.tired && u.sta <= 2) {
      u.tired = true;
      if (u.air && t !== T.void) {
        u.air = false;
        this.say(`land${u.side}${u.sp}`, `${this.name(u)} kiệt sức, phải đáp xuống đất.`);
      }
      if (p.mass >= 6) this.say(`tire${u.side}${u.sp}`, `${this.name(u)} thở dốc, thân hình nặng nề kéo nó chậm lại.`);
    } else if (u.tired && u.sta > p.stamina * 0.4) u.tired = false;
    if (p.fly && !u.wingBroken && !u.air && !u.tired && u.sta > p.stamina * 0.65 && !u.wait && !u.heldBy && u.stun <= 0) u.air = true;
    if (u.air && !u.wingBroken && t === T.void && u.tired) { u.air = false; }

    // Hồi phục.
    if (p.regen && u.burn <= 0 && !p.undead && u.blood < u.max && this.tick - (u.mark.crack ?? -999) > 60) {
      u.blood = Math.min(u.max, u.blood + p.regen * DT * massScale(p.mass));
      if (u.legs && this.tick % 120 === 0) u.legs--;
    }
    if (p.moss && (t === T.grass || t === T.forest) && u.burn <= 0) u.blood = Math.min(u.max, u.blood + 2 * DT * massScale(p.mass));
    if (this.time() >= DOOM_AT) {
      this.say('doom', 'Không khí cạn dần. Từ giờ, kẻ nào lì hơn kẻ đó sống.', true);
      this.lose(u, ((0.012 + (this.time() - DOOM_AT) * 0.0011) * u.max * DT) / Math.max(1, p.clot * 0.8), 'end', null);
    }
  }

  private fireSpecies(s: 0 | 1): number {
    const i = this.armies[s].phys.findIndex((p) => p.attack === 'fire');
    return i < 0 ? 0 : i;
  }

  private move(u: Unit) {
    const p = u.p;
    u.moving = false;
    if (u.frozen > 0 || u.stun > 0 || u.flip > 0) { u.run = 0; return; }
    const i = this.cell(u);
    const t = this.tile[i];

    if (u.holding) {
      const v = u.holding;
      u.hold -= DT;
      if (v.dead || u.hold <= 0 || this.d2(u, v) > 9) { u.holding = null; v.heldBy = null; u.cd = 1; }
      else {
        // Kéo con mồi xuống nước nếu mình bơi được.
        if ((p.swim > 0 || p.gill) && !v.p.steady && !v.p.gill) {
          const w = t === T.deep ? i : this.nearestTile(u, (k) => k === T.deep, 6);
          if (w >= 0) {
            const wx = (w % BW) + 0.5, wy = ((w / BW) | 0) + 0.5;
            const d = this.dist(u, { x: wx, y: wy }) || 1;
            const st = (0.9 * DT) / d;
            u.x += (wx - u.x) * st * (d > 0.2 ? 1 : 0); u.y += (wy - u.y) * st * (d > 0.2 ? 1 : 0);
            const e = this.dist(u, v) || 1;
            if (e > 0.6) { v.x += ((u.x - v.x) / e) * 1.1 * DT; v.y += ((u.y - v.y) / e) * 1.1 * DT; }
            u.hold += DT * 0.55;
            if (this.tile[this.cell(v)] === T.deep) this.say(`drag${u.side}${u.sp}${v.sp}`, `${this.name(u)} quấn chặt ${this.name(v)} rồi kéo xuống nước dìm chết.`, true);
          }
        }
        return;
      }
    }
    if (u.heldBy) {
      const h = u.heldBy;
      if (h.dead || h.holding !== u) u.heldBy = null;
      else { u.run = 0; return; }
    }

    // Thoát khỏi chỗ chết trước đã.
    if (!u.air && !u.under) {
      const bad = t === T.lava || t === T.void || u.sink || (this.fire[i] > 0 && p.flammable > 0) || (t === T.toxic && !p.undead && this.world(u.side).death < 6);
      if (bad) {
        const j = this.nearestTile(u, (k, c) => k !== T.lava && k !== T.void && k !== T.toxic && !this.fire[c] && tileCost(p, k, false) < 5 && !(u.sink && k === T.deep), 7);
        if (j >= 0) {
          const X = (j % BW) + 0.5, Y = ((j / BW) | 0) + 0.5;
          const d = this.dist(u, { x: X, y: Y }) || 1;
          const st = Math.min(d, this.speedAt(u) * (t === T.void ? 1.4 : 1) * DT);
          u.x += ((X - u.x) / d) * st; u.y += ((Y - u.y) / d) * st;
          u.moving = true; u.run = 0;
          return;
        }
      }
    }
    // Đất đang sụp: rút vào giữa.
    if (this.mx > 0 || this.my > 0) {
      const m = 2.2;
      if (u.x < this.mx + m || u.x > BW - this.mx - m || u.y < this.my + m || u.y > BH - this.my - m) {
        this.walk(u, Math.max(this.mx + 3.5, Math.min(BW - this.mx - 3.5, u.x)), Math.max(this.my + 3, Math.min(BH - this.my - 3, u.y)));
        return;
      }
    }
    if (u.panic > 0) { this.walk(u, u.side === 0 ? u.x - 5 : u.x + 5, u.y + ((u.id % 5) - 2)); return; }
    if (!p.air && !u.submerged && u.breath < 34) {
      const w = this.nearestTile(u, (k) => k === T.shallow || k === T.deep, 28);
      if (w >= 0) { this.walk(u, (w % BW) + 0.5, ((w / BW) | 0) + 0.5); return; }
    }
    if (u.rest) return;
    // Ăn xác.
    if (p.carrion && u.blood < u.max * 0.7 && !u.air) {
      let c: Corpse | null = null;
      let bd = 30;
      for (const k of this.corpses) { if (k.meat <= 0) continue; const d = this.d2(u, k); if (d < bd) { bd = d; c = k; } }
      if (c && (!u.target || this.d2(u, u.target) > 5)) {
        if (bd < 0.9) {
          const n = Math.min(c.meat, 16 * DT);
          c.meat -= n; u.blood = Math.min(u.max, u.blood + n); u.sta = Math.min(p.stamina, u.sta + 4 * DT);
          this.say(`eat${u.side}${u.sp}`, `${this.name(u)} ăn xác trên chiến trường để hồi máu.`);
        } else this.walk(u, c.x, c.y);
        return;
      }
    }

    const v = u.target;
    if (v && !v.dead) {
      const d = this.dist(u, v);
      const reach = this.reach(u, v);
      const can = this.canTouch(u, v);
      if (d <= reach && can) {
        if (u.cd <= 0 && (!u.under || d < 1.6)) this.attack(u, v);
        else if (p.reach > 2 && d < p.reach * 0.55 && v.p.reach < 2 && u.cd > 0.6 && p.speed > v.p.speed * 0.9 && !p.fearless && !u.air) {
          this.walk(u, u.x + (u.x - v.x), u.y + (u.y - v.y), 0.9);
        } else u.face = v.x >= u.x ? 1 : -1;
        return;
      }
      if (!can && d < 2.5 && !u.under) {
        // Không với tới được thì không đứng làm mồi: tản ra.
        this.walk(u, u.x + (u.side === 0 ? -1 : 1) * 2, u.y + ((u.id % 3) - 1) * 2, 0.7);
        return;
      }
      if (u.under && !DIGGABLE.has(this.tile[Math.floor(v.y) * BW + Math.floor(v.x)] ?? T.void) && d < 3) { u.under = false; u.digCd = 6; }
      const gap = d > 0 ? Math.max(0, d - reach * 0.8) / d : 0;
      this.walk(u, u.x + (v.x - u.x) * gap, u.y + (v.y - u.y) * gap);
      if (u.under && u.pi >= u.path.length && this.tick % 20 === u.id % 20 && !this.lineClear(u, v.x, v.y)) { u.under = false; u.digCd = 6; }
      return;
    }
    if (u.under) { u.under = false; u.digCd = 4; }
    if (u.wait) {
      // Về chỗ nấp.
      const post = this.armies[u.side].posts[u.sp];
      const X = (u.side === 0 ? post.x : BW - 1 - post.x) + 0.5;
      if (this.d2(u, { x: X, y: post.y + 0.5 }) > 20) this.walk(u, X, post.y + 0.5, 0.7);
      return;
    }
    if (u.route > 0) {
      const top = this.armies[u.side].posts[u.sp].y < BH / 2;
      const wy = top ? 2 : BH - 3;
      const wx = u.route === 1 ? (u.side === 0 ? W - 2 : W + 2) : u.side === 0 ? BW - 9 : 9;
      if (this.d2(u, { x: wx, y: wy }) < 9 || this.time() > 45) u.route = u.route === 1 && this.time() < 45 ? 2 : 0;
      else { this.walk(u, wx, wy); return; }
    }
    // Không thấy ai: đi về phía tiếng động gần nhất.
    let near: Unit | null = null;
    let bd = 1e9;
    for (const k of this.units) if (!k.dead && k.side !== u.side) { const d = this.d2(u, k); if (d < bd) { bd = d; near = k; } }
    if (near) this.walk(u, Math.floor(near.x / 5) * 5 + 2.5, Math.floor(near.y / 5) * 5 + 2.5, 0.85);
  }

  private reach(u: Unit, v: Unit) {
    return u.p.reach + 0.12 * (massScale(u.p.mass) + massScale(v.p.mass)) + (u.p.reach < 2 ? 0.15 : 0);
  }

  private separate() {
    const us = this.units;
    for (let a = 0; a < us.length; a++) {
      const u = us[a];
      if (u.dead || u.under) continue;
      for (let b = a + 1; b < us.length; b++) {
        const v = us[b];
        if (v.dead || v.under || u.air !== v.air || u.holding === v || v.holding === u) continue;
        const dx = v.x - u.x;
        const dy = v.y - u.y;
        const R = 0.42 * (massScale(u.p.mass) + massScale(v.p.mass)) + 0.16;
        const d2 = dx * dx + dy * dy;
        if (d2 >= R * R) continue;
        const d = Math.sqrt(d2);
        const nx = d > 0.01 ? dx / d : (a + b) % 2 ? 1 : -1;
        const ny = d > 0.01 ? dy / d : 0.3;
        const push = (R - d) * 0.3;
        const m = u.p.mass + v.p.mass;
        this.shift(u, u.x - nx * push * (v.p.mass / m), u.y - ny * push * (v.p.mass / m));
        this.shift(v, v.x + nx * push * (u.p.mass / m), v.y + ny * push * (u.p.mass / m));
      }
    }
  }

  private die(u: Unit) {
    u.dead = true;
    u.deadAt = this.tick;
    u.blood = 0;
    if (u.target) { u.target.aim--; u.target = null; }
    if (u.holding) { u.holding.heldBy = null; u.holding = null; }
    if (u.heldBy) { u.heldBy.holding = null; u.heldBy = null; }
    const flags = MARKS.filter((m) => this.tick - (u.mark[m] ?? -999) < 45);
    if (this.armour(u) === 2 && !flags.includes('crack')) flags.push('crack');
    const by = u.by ? { side: u.by.side, sp: u.by.sp } : null;
    const ashes = u.burn > 0 || u.frozen > 0 || ['burn', 'fire', 'lava', 'void', 'ice'].includes(u.cause);
    if (u.p.rise && !u.risen && !ashes) {
      u.rising = 4;
      this.say(`rise${u.side}${u.sp}`, `${this.name(u)} đã chết, nhưng đất không giữ được nó. Nó đang đứng dậy.`, true);
    } else {
      this.deaths.push({
        t: this.time(), side: u.side, sp: u.sp, cause: u.cause, by, how: u.cause === 'bleed' ? u.bleedHow : u.p.attack, flags,
        origin: this.origin[this.cell(u)],
      });
      if (this.at(u.x, u.y) !== T.void)
        this.corpses.push({ x: u.x, y: u.y, side: u.side, sp: u.sp, meat: u.p.mass * 16, at: this.tick, face: u.face });
    }
    this.fx.push({ k: 'die', x: u.x, y: u.y, v: u.p.mass });
    if (u.p.toxic >= 1) { this.clouds.push({ x: u.x, y: u.y, t: 4, by: { side: u.side, sp: u.sp } }); this.fx.push({ k: 'cloud', x: u.x, y: u.y }); }
    // Thấy đồng loại chết hàng loạt thì hoảng.
    let alive = 0;
    for (const v of this.units) if (!v.dead && v.side === u.side && v.sp === u.sp) alive++;
    const had = this.armies[u.side].counts[u.sp];
    if (alive === 0 && !u.rising) this.say(`gone${u.side}${u.sp}`, `${this.name(u)} đã bị xóa sổ.`, true);
    if (alive > 0 && alive <= had * 0.4) {
      let n = 0;
      for (const v of this.units)
        if (!v.dead && v.side === u.side && v.sp === u.sp && (v.id + u.id) % 2 === 0 && this.d2(u, v) < 25 && this.scare(v, 2.6)) n++;
      if (n) this.say(`rout${u.side}${u.sp}`, `Bầy ${this.name(u)} chết quá nhiều, những con còn lại hoảng loạn.`);
    }
  }

  private record() {
    const f: [number, number] = [0, 0];
    for (const u of this.units) if (!u.dead) f[u.side] += (u.p.upkeep * (0.35 + 0.65 * Math.max(0, u.blood / u.max))) / this.total[u.side];
    this.force.push(f);
  }

  step() {
    if (this.over) return;
    this.tick++;
    this.fx.length = 0;
    this.dirty.length = 0;
    if (this.tick === 1) this.say('start', 'Hai thế giới va vào nhau. Không còn đường lui.', true);
    if (this.tick % 5 === 0) this.stepEnv();
    const n = this.units.length;
    for (const u of this.units) { u.px = u.x; u.py = u.y; }
    for (let k = 0; k < n; k++) {
      const u = this.units[this.tick % 2 ? k : n - 1 - k];
      if (u.dead) {
        if (u.rising > 0) {
          u.rising -= DT;
          if (u.rising <= 0) {
            u.dead = false; u.risen = true; u.blood = u.max * 0.4; u.bleed = 0; u.dose = 0; u.burn = 0; u.chill = 0; u.breath = 100; u.sta = u.p.stamina * 0.6;
            u.stun = 0.5; u.panic = 0; u.flip = 0; u.air = false; u.under = false; u.by = null; u.wait = false;
            this.fx.push({ k: 'rise', x: u.x, y: u.y });
          }
        }
        continue;
      }
      if ((this.tick + u.id) % 5 === 0 || (u.target && u.target.dead)) this.think(u);
      this.move(u);
    }
    for (const u of this.units) if (!u.dead) this.body(u);
    this.separate();
    for (const u of this.units) if (!u.dead && u.blood <= 0) this.die(u);
    if (this.tick % TPS === 0) this.record();

    const left = [0, 0];
    for (const u of this.units) if (!u.dead || u.rising > 0) left[u.side]++;
    if (!left[0] || !left[1] || this.time() >= HARD_END) {
      this.over = true;
      this.record();
      const f = this.force[this.force.length - 1];
      if (left[0] && left[1]) this.winner = f[0] === f[1] ? -1 : f[0] > f[1] ? 0 : 1;
      else this.winner = left[0] ? 0 : left[1] ? 1 : -1;
    }
  }

  alive(side: 0 | 1, sp?: number): number {
    let n = 0;
    for (const u of this.units) if ((!u.dead || u.rising > 0) && u.side === side && (sp === undefined || u.sp === sp)) n++;
    return n;
  }
}
