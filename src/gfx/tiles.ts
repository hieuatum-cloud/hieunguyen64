import { T } from '../game/terrain';

export const CELL = 16;

type RGB = [number, number, number];
const rgb = (h: string): RGB => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const ramp = (...xs: string[]) => xs.map(rgb);

const R: Record<number, RGB[]> = {
  [T.soil]: ramp('#2e251f', '#3a2f27', '#463a2f', '#55483a'),
  [T.rock]: ramp('#2d2c30', '#3c3b40', '#4d4b50', '#625f62'),
  [T.sand]: ramp('#5f4c31', '#76603c', '#8c744a', '#a38a5b'),
  [T.snow]: ramp('#66767f', '#82929a', '#9aa9ae', '#b9c3c1'),
  [T.ice]: ramp('#3f6478', '#5b8496', '#7ba4b2', '#b2d0d4'),
  [T.shallow]: ramp('#1c4149', '#25525a', '#2f646b', '#4c868a'),
  [T.deep]: ramp('#0b1a24', '#0f2430', '#14303d', '#1f4654'),
  [T.lava]: ramp('#8a1f0c', '#c43a10', '#ef7a1e', '#ffd25e'),
  [T.grass]: ramp('#28331c', '#334123', '#41512a', '#586a36'),
  [T.forest]: ramp('#141d13', '#1d2a19', '#2a3b21', '#3e542c'),
  [T.mud]: ramp('#231a14', '#30241b', '#3d2f22', '#54432f'),
  [T.cliff]: ramp('#1b1a1e', '#2a282d', '#47444a', '#6f6b6e'),
  [T.dead]: ramp('#262227', '#322c33', '#3f373f', '#574c55'),
  [T.toxic]: ramp('#1c2a18', '#2c451d', '#456a20', '#8bb030'),
  [T.ash]: ramp('#1b191b', '#262325', '#332f30', '#484243'),
  [T.void]: ramp('#050405', '#050405', '#08060a', '#100a14'),
};

const hash = (x: number, y: number, s: number) => {
  let n = Math.imul(x + s * 131, 374761393) + Math.imul(y + s * 57, 668265263);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
};
const smooth = (x: number, y: number, s: number, size: number) => {
  const X = Math.floor(x / size), Y = Math.floor(y / size);
  let u = x / size - X, v = y / size - Y;
  u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
  const a = hash(X, Y, s), b = hash(X + 1, Y, s), c = hash(X, Y + 1, s), d = hash(X + 1, Y + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
};

/** Phần nặng chỉ tính một lần cho mỗi cỡ bản đồ: mỗi điểm ảnh thuộc về ô nào, và độ nhiễu của nó. */
interface Field { map: Uint16Array; n: Uint8Array; r: Uint8Array }
const fields = new Map<string, Field>();
function fieldOf(w: number, h: number): Field {
  const key = `${w}x${h}`;
  const old = fields.get(key);
  if (old) return old;
  const W = w * CELL, H = h * CELL;
  const f: Field = { map: new Uint16Array(W * H), n: new Uint8Array(W * H), r: new Uint8Array(W * H) };
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      const jx = (smooth(x, y, 3, 7) - 0.5) * 13 + (hash(x, y, 9) - 0.5) * 2;
      const jy = (smooth(x, y, 4, 7) - 0.5) * 13 + (hash(x, y, 8) - 0.5) * 2;
      const cx = Math.max(0, Math.min(w - 1, Math.floor((x + jx) / CELL)));
      const cy = Math.max(0, Math.min(h - 1, Math.floor((y + jy) / CELL)));
      f.map[i] = cy * w + cx;
      f.n[i] = (smooth(x, y, 20, 11) * 0.65 + hash(x >> 1, y >> 1, 21) * 0.35) * 255;
      f.r[i] = hash(x, y, 31) * 255;
    }
  fields.set(key, f);
  return f;
}

/** Vẽ mặt đất từ lưới ô. Ranh giới giữa các ô được làm lệch để không lộ hình vuông. */
export class Ground {
  readonly canvas: HTMLCanvasElement;
  private g: CanvasRenderingContext2D;
  private f: Field;
  /** px: số điểm ảnh mỗi ô khi vẽ ra. Bản thu nhỏ dùng 4, bản đầy đủ dùng 16. */
  constructor(public grid: ArrayLike<number>, readonly w: number, readonly h: number, readonly px = CELL) {
    this.canvas = document.createElement('canvas');
    this.canvas.width = w * px;
    this.canvas.height = h * px;
    this.g = this.canvas.getContext('2d')!;
    this.f = fieldOf(w, h);
    this.paint(0, 0, w, h);
  }

  private tile(x: number, y: number): number {
    const X = x < 0 ? 0 : x >= this.w ? this.w - 1 : x;
    const Y = y < 0 ? 0 : y >= this.h ? this.h - 1 : y;
    return this.grid[Y * this.w + X];
  }
  /** Loại đất tại một điểm ảnh. Ranh giới đã được bẻ cong sẵn trong bảng map. */
  private at(x: number, y: number): number {
    const W = this.w * CELL;
    const X = x < 0 ? 0 : x >= W ? W - 1 : x;
    const Y = y < 0 ? 0 : y >= this.h * CELL ? this.h * CELL - 1 : y;
    return this.grid[this.f.map[Y * W + X]];
  }

  paint(cx: number, cy: number, cw: number, ch: number) {
    const px = this.px;
    const step = CELL / px;
    const W = cw * px, H = ch * px;
    const img = this.g.createImageData(W, H);
    const D = img.data;
    for (let j = 0; j < H; j++)
      for (let i = 0; i < W; i++) {
        const x = Math.floor((cx * px + i) * step);
        const y = Math.floor((cy * px + j) * step);
        const t = this.at(x, y);
        const pal = R[t];
        const q = y * this.w * CELL + x;
        const n = this.f.n[q] / 255;
        let k = n > 0.68 ? 2 : n > 0.34 ? 1 : 0;
        const r = this.f.r[q] / 255;
        switch (t) {
          case T.rock: if (r > 0.93) k = 3; else if (Math.abs(smooth(x, y, 41, 13) - 0.5) < 0.025) k = 0; break;
          case T.sand: k = ((y + Math.floor(smooth(x, y, 42, 16) * 14)) % 6 === 0) ? 3 : k; break;
          case T.snow: k = n > 0.5 ? 3 : n > 0.25 ? 2 : 1; if (r > 0.97) k = 0; break;
          case T.ice: k = Math.abs(smooth(x, y, 43, 12) - 0.5) < 0.03 ? 3 : n > 0.55 ? 2 : 1; break;
          case T.shallow: k = (y + Math.floor(smooth(x, y, 44, 12) * 10)) % 7 === 0 && r > 0.3 ? 2 : n > 0.5 ? 1 : 0; break;
          case T.deep: k = (y + Math.floor(smooth(x, y, 45, 18) * 14)) % 11 === 0 && r > 0.4 ? 3 : n > 0.55 ? 1 : 0; break;
          case T.lava: { const c = smooth(x, y, 46, 7); k = Math.abs(c - 0.5) < 0.07 ? 3 : c > 0.62 ? 0 : c > 0.5 ? 1 : 2; break; }
          case T.grass: if (r > 0.86) k = 3; else if (r < 0.12) k = 0; break;
          case T.mud: if (Math.abs(smooth(x, y, 47, 9) - 0.5) < 0.04) k = 3; break;
          case T.dead: if (Math.abs(smooth(x, y, 48, 9) - 0.45) < 0.03) k = 0; else if (r > 0.985) k = 3; break;
          case T.toxic: if (smooth(x, y, 49, 5) > 0.72) k = 3; break;
          case T.ash: if (r > 0.96) k = 3; break;
          case T.cliff: {
            // Đỉnh sáng, mặt dựng tối ở mép dưới.
            const below = this.at(x, y + 7);
            const above = this.at(x, y - 3);
            if (below !== T.cliff) k = (x + Math.floor(smooth(x, y, 50, 6) * 6)) % 5 === 0 ? 0 : 1;
            else if (above !== T.cliff) k = 3;
            else k = n > 0.5 ? 3 : 2;
            break;
          }
          case T.void: k = r > 0.998 ? 3 : 0; break;
        }
        let [cr, cg, cb] = pal[k];
        // Bóng của vách và rừng đổ xuống phía dưới.
        if (t !== T.cliff && t !== T.void && this.at(x, y - 5) === T.cliff) { cr *= 0.6; cg *= 0.6; cb *= 0.65; }
        // Bờ nước sáng nhẹ, mép dung nham rực lên.
        if (t === T.shallow || t === T.deep) {
          const u = this.at(x, y - 2);
          if (u !== T.shallow && u !== T.deep && u !== T.ice) { cr = cr * 0.4 + 60; cg = cg * 0.4 + 86; cb = cb * 0.4 + 84; }
        } else if (t !== T.lava && t !== T.cliff && t !== T.void && (this.at(x + 2, y) === T.lava || this.at(x - 2, y) === T.lava || this.at(x, y + 2) === T.lava || this.at(x, y - 2) === T.lava)) {
          cr = cr * 0.6 + 74; cg *= 0.62; cb *= 0.5;
        }
        const o = (j * W + i) * 4;
        D[o] = cr; D[o + 1] = cg; D[o + 2] = cb; D[o + 3] = 255;
      }
    this.g.putImageData(img, cx * px, cy * px);
    this.decor(cx, cy, cw, ch);
  }

  /** Cây cối và xương cốt, vẽ đè lên mặt đất. */
  private decor(cx: number, cy: number, cw: number, ch: number) {
    const s = this.px / CELL;
    const g = this.g;
    g.save();
    g.beginPath();
    g.rect(cx * this.px, cy * this.px, cw * this.px, ch * this.px);
    g.clip();
    for (let y = Math.max(0, cy - 1); y <= Math.min(this.h - 1, cy + ch + 1); y++)
      for (let x = Math.max(0, cx - 1); x <= Math.min(this.w - 1, cx + cw); x++) {
        const t = this.tile(x, y);
        const h = hash(x, y, 77);
        const X = (x * CELL + 3 + h * 8) * s;
        const Y = (y * CELL + 5 + hash(x, y, 78) * 8) * s;
        if (t === T.forest) this.tree(X, Y, (5.4 + h * 2.4) * s, h);
        else if (t === T.dead && h > 0.86) { g.fillStyle = '#8d816b'; g.fillRect(X, Y, 5 * s, s); g.fillRect(X, Y - s, s, 3 * s); g.fillRect(X + 4 * s, Y - s, s, 3 * s); }
        else if (t === T.ash && h > 0.88) { g.fillStyle = '#0f0d0e'; g.fillRect(X, Y - 5 * s, 2 * s, 7 * s); g.fillRect(X - 2 * s, Y - 4 * s, 2 * s, s); }
        else if (t === T.sand && h > 0.95) { g.fillStyle = '#cbbd99'; g.fillRect(X, Y, 4 * s, 3 * s); g.fillStyle = '#1b1512'; g.fillRect(X + s, Y + s, s, s); }
      }
    g.restore();
  }
  private tree(x: number, y: number, r: number, h: number) {
    const g = this.g;
    const col = h > 0.5 ? ['#0c130c', '#1b2917', '#2c3f22', '#456030'] : ['#0b1110', '#182420', '#26382e', '#3c5742'];
    const n = Math.ceil(r);
    for (let b = -n; b <= n; b++)
      for (let a = -n; a <= n; a++) {
        const d = (a * a + b * b) / (r * r) + (hash(Math.round(x) + a, Math.round(y) + b, 5) - 0.5) * 0.35;
        if (d > 1) continue;
        const l = -a * 0.4 - b * 0.9;
        g.fillStyle = d > 0.78 ? col[0] : l > r * 0.45 ? col[3] : l > -r * 0.1 ? col[2] : col[1];
        g.fillRect(Math.round(x) + a, Math.round(y) + b - Math.round(r * 0.5), 1, 1);
      }
  }

  /** Vẽ lại quanh những ô vừa đổi. */
  update(cells: number[]) {
    const seen = new Set<number>();
    for (const i of cells) {
      const x = i % this.w, y = Math.floor(i / this.w);
      const key = Math.floor(y / 3) * 1000 + Math.floor(x / 3);
      if (seen.has(key)) continue;
      seen.add(key);
      const x0 = Math.max(0, Math.floor(x / 3) * 3 - 1), y0 = Math.max(0, Math.floor(y / 3) * 3 - 1);
      this.paint(x0, y0, Math.min(5, this.w - x0), Math.min(5, this.h - y0));
    }
  }
}

/** Ánh lấp lánh của nước, dung nham và đầm độc. */
export function shimmer(g: CanvasRenderingContext2D, grid: ArrayLike<number>, w: number, h: number, time: number, x0 = 0, x1 = w) {
  const f = Math.floor(time * 3);
  for (let y = 0; y < h; y++)
    for (let x = x0; x < x1; x++) {
      const t = grid[y * w + x];
      if (t !== T.shallow && t !== T.deep && t !== T.lava && t !== T.toxic) continue;
      const a = hash(x, y, f >> 1);
      if (a > 0.24) continue;
      const X = x * CELL + Math.floor(hash(x, y, f + 7) * 13);
      const Y = y * CELL + Math.floor(hash(x, y, f + 9) * 14);
      g.fillStyle = t === T.lava ? '#ffe08a' : t === T.toxic ? '#c6ea5a' : t === T.deep ? '#2f6472' : '#7fb0ae';
      if (t === T.toxic) g.fillRect(X, Y, 2, 2);
      else g.fillRect(X, Y, t === T.lava ? 2 : 4, 1);
    }
}
