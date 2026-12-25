import type { Phys } from '../game/phys';
import { H, T, W, World } from '../game/terrain';

export const BW = W * 2;
export const BH = H;
export const NO = 1e9;

/** Cái giá để bước qua một ô. NO là không đi được. */
export function tileCost(p: Phys, t: number, flying: boolean): number {
  if (t === T.void) return NO;
  if (flying) return 1;
  switch (t) {
    case T.cliff: return p.climb ? 1.4 : NO;
    case T.deep: return p.swim > 0 ? Math.max(0.6, p.speed / p.swim) : p.floats ? 3 : NO;
    case T.lava: return p.fireproof ? 6 : NO;
    case T.shallow: return p.swim > 0 ? 0.9 : 1.4;
    case T.mud: return 1 / p.mud;
    case T.ice: return 1 / p.slip;
    case T.toxic: return p.undead ? 1.2 : 3;
    case T.forest: return p.mass >= 6 ? 1.5 : 1.15;
    case T.snow: return p.mud >= 0.9 ? 1 : 1.15;
    default: return 1;
  }
}

export const DIGGABLE = new Set<number>([T.soil, T.sand, T.snow, T.grass, T.forest, T.mud, T.dead, T.ash]);

export type Instinct = 'hunt' | 'ambush' | 'guard' | 'flank';
export const INSTINCTS: { id: Instinct; name: string; text: string }[] = [
  { id: 'hunt', name: 'Săn theo bầy', text: 'Chạy nhanh hơn, cả bầy dồn vào con mồi yếu nhất trong tầm.' },
  { id: 'ambush', name: 'Mai phục', text: 'Nằm im trong rừng, dưới nước hoặc dưới đất tới khi địch lại gần.' },
  { id: 'guard', name: 'Giữ đất', text: 'Ở lại đất nhà, chỉ đánh kẻ nào bước vào.' },
  { id: 'flank', name: 'Đánh vòng', text: 'Vòng theo rìa bản đồ để đánh vào sau lưng địch.' },
];

export interface Post {
  x: number;
  y: number;
  mind: Instinct;
}

/** Xa nhất được đặt quân về phía chiến tuyến. */
export const MAX_X = W - 4;

export function canPost(p: Phys, w: World, x: number, y: number): boolean {
  if (x < 0 || y < 0 || y >= H || x > MAX_X) return false;
  const t = w.grid[y * W + x];
  if (p.gill && !p.air && t !== T.shallow && t !== T.deep && t !== T.lava && t !== T.cliff) return true;
  return tileCost(p, t, false) < 5;
}

/** Ô hợp lệ gần nhất, tính từ vị trí mong muốn. */
export function nearestPost(p: Phys, w: World, x: number, y: number): { x: number; y: number } {
  let best = { x: 2, y: H >> 1 };
  let bd = NO;
  for (let Y = 0; Y < H; Y++)
    for (let X = 0; X <= MAX_X; X++) {
      if (!canPost(p, w, X, Y)) continue;
      const d = (X - x) * (X - x) + (Y - y) * (Y - y);
      if (d < bd) { bd = d; best = { x: X, y: Y }; }
    }
  return best;
}

export function defaultPosts(ps: Phys[], w: World): Post[] {
  return ps.map((p, i) => {
    const y = Math.round(((i + 1) * H) / (ps.length + 1));
    let want = { x: 19, y };
    if (p.gill) {
      // Loài có mang nên bắt đầu dưới nước nếu có nước.
      let bd = NO;
      for (let Y = 0; Y < H; Y++)
        for (let X = 0; X <= MAX_X; X++) {
          const t = w.grid[Y * W + X];
          if (t !== T.deep && t !== T.shallow) continue;
          const d = (X - 20) * (X - 20) + (Y - y) * (Y - y);
          if (d < bd) { bd = d; want = { x: X, y: Y }; }
        }
    }
    return { ...nearestPost(p, w, want.x, want.y), mind: 'hunt' as Instinct };
  });
}

export function cleanPosts(raw: unknown, ps: Phys[], w: World): Post[] {
  const def = defaultPosts(ps, w);
  if (!Array.isArray(raw)) return def;
  return ps.map((p, i) => {
    const r = raw[i] as Partial<Post> | undefined;
    if (!r || typeof r.x !== 'number' || typeof r.y !== 'number') return def[i];
    const x = Math.floor(r.x);
    const y = Math.floor(r.y);
    const mind = INSTINCTS.some((k) => k.id === r.mind) ? (r.mind as Instinct) : 'hunt';
    return { ...(canPost(p, w, x, y) ? { x, y } : nearestPost(p, w, x, y)), mind };
  });
}
