import type { Species } from '../game/phys';
import { PART } from '../game/parts';
import type { BodyPart } from '../game/parts';
import { BONE, DEAD, HIDES, Ramp, SNOWY, STONE } from './palette';

const SZ = 72;
const OUT = '#0a0809';
const toRgb = (h: string): [number, number, number] => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];

/** Bảng vẽ điểm ảnh. Hình khối tự đổ bóng theo ánh sáng từ trên trái. */
class Pix {
  c: (string | null)[] = new Array(SZ * SZ).fill(null);
  constructor(public ox: number, public oy: number, public k: number) {}
  put(x: number, y: number, col: string | null) {
    const X = Math.round(this.ox + x);
    const Y = Math.round(this.oy + y);
    if (X >= 0 && Y >= 0 && X < SZ && Y < SZ) this.c[Y * SZ + X] = col;
  }
  get(x: number, y: number) {
    const X = Math.round(this.ox + x);
    const Y = Math.round(this.oy + y);
    return X >= 0 && Y >= 0 && X < SZ && Y < SZ ? this.c[Y * SZ + X] : null;
  }
  /** Khối tròn có bóng. tex đổi bậc sáng để tạo chất liệu. */
  ball(cx: number, cy: number, rx: number, ry: number, r: Ramp, tex?: (x: number, y: number, t: number) => number) {
    const k = this.k;
    cx *= k; cy *= k; rx *= k; ry *= k;
    for (let y = -Math.ceil(ry); y <= Math.ceil(ry); y++)
      for (let x = -Math.ceil(rx); x <= Math.ceil(rx); x++) {
        const u = x / (rx + 0.35);
        const v = y / (ry + 0.35);
        if (u * u + v * v > 1) continue;
        const l = -u * 0.45 - v * 0.95;
        let t = l > 0.62 ? 4 : l > 0.2 ? 3 : l > -0.35 ? 2 : l > -0.72 ? 1 : 0;
        if (tex) t = Math.max(0, Math.min(4, tex(x, y, t)));
        this.put(cx + x, cy + y, r[t]);
      }
  }
  /** Đoạn thẳng thon dần từ w0 tới w1. */
  limb(x0: number, y0: number, x1: number, y1: number, w0: number, w1: number, r: Ramp, tone = 2) {
    const k = this.k;
    x0 *= k; y0 *= k; x1 *= k; y1 *= k; w0 *= k; w1 *= k;
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) * 1.5));
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const w = Math.max(0.5, (w0 + (w1 - w0) * t) / 2);
      const x = x0 + (x1 - x0) * t;
      const y = y0 + (y1 - y0) * t;
      for (let a = -Math.floor(w); a <= Math.floor(w); a++)
        for (let b = -Math.floor(w); b <= Math.floor(w); b++)
          if (a * a + b * b <= w * w + 0.3) this.put(x + a, y + b, r[Math.max(0, Math.min(4, tone + (a < -w * 0.3 ? 1 : a > w * 0.4 ? -1 : 0)))]);
    }
  }
  curve(pts: [number, number][], w0: number, w1: number, r: Ramp, tone = 2) {
    const n = pts.length - 1;
    for (let i = 0; i < n; i++) {
      const a = i / n;
      const b = (i + 1) / n;
      this.limb(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], w0 + (w1 - w0) * a, w0 + (w1 - w0) * b, r, tone);
    }
  }
  tri(ax: number, ay: number, bx: number, by: number, cx: number, cy: number, f: (x: number, y: number) => string) {
    const k = this.k;
    [ax, ay, bx, by, cx, cy] = [ax * k, ay * k, bx * k, by * k, cx * k, cy * k];
    const x0 = Math.floor(Math.min(ax, bx, cx)), x1 = Math.ceil(Math.max(ax, bx, cx));
    const y0 = Math.floor(Math.min(ay, by, cy)), y1 = Math.ceil(Math.max(ay, by, cy));
    const e = (px: number, py: number, qx: number, qy: number, x: number, y: number) => (qx - px) * (y - py) - (qy - py) * (x - px);
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) {
        const p = e(ax, ay, bx, by, x, y), q = e(bx, by, cx, cy, x, y), s = e(cx, cy, ax, ay, x, y);
        if ((p >= 0 && q >= 0 && s >= 0) || (p <= 0 && q <= 0 && s <= 0)) this.put(x, y, f(x, y));
      }
  }
  dot(x: number, y: number, col: string) { this.put(x * this.k, y * this.k, col); }
  spot(x: number, y: number, s: number, col: string) {
    const r = Math.max(0, Math.round((s * this.k - 1) / 2));
    for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) if (Math.abs(a) + Math.abs(b) <= r || r < 1) this.put(x * this.k + a, y * this.k + b, col);
  }
  outline() {
    const o = this.c.slice();
    for (let y = 0; y < SZ; y++)
      for (let x = 0; x < SZ; x++) {
        const i = y * SZ + x;
        if (o[i]) continue;
        if ((x > 0 && o[i - 1]) || (x < SZ - 1 && o[i + 1]) || (y > 0 && o[i - SZ]) || (y < SZ - 1 && o[i + SZ])) this.c[i] = OUT;
      }
  }
  recolor(f: (c: string, x: number, y: number) => string) {
    for (let i = 0; i < this.c.length; i++) { const c = this.c[i]; if (c && c !== OUT) this.c[i] = f(c, i % SZ, (i / SZ) | 0); }
  }
}

const h2 = (x: number, y: number) => {
  let n = Math.imul((x | 0) + 57 * (y | 0) + 1013, 0x5bd1e995);
  n ^= n >>> 13;
  return ((Math.imul(n, 0x5bd1e995) >>> 8) & 255) / 255;
};

export type Pose = 'walk' | 'hit' | 'dead';

export interface Sprite { img: HTMLCanvasElement; w: number; h: number; ax: number; ay: number }

function paint(sp: Species, frame: number, pose: Pose): Pix {
  const b = PART[sp.parts.body] as BodyPart;
  const { head, legs, weapon, special } = sp.parts;
  const has = (m: string) => sp.muts.includes(m);
  const base = b.mass <= 1.5 ? 0.62 : b.mass >= 7 ? 1.4 : b.mass >= 5.5 ? 1.25 : 1;
  const k = base * (has('m_giant') ? 1.2 : 1);
  const p = new Pix(SZ / 2 - 2, SZ - 6, k);
  let main = HIDES[sp.color].r;
  if (has('m_undead')) main = DEAD;
  if (has('m_white')) main = SNOWY;
  const bodyR = b.hide === 'stone' ? STONE : main;
  const swing = [0, 1, 0, -1][frame % 4];
  const bob = frame % 2 ? -0.5 : 0;
  const fat = has('m_fat') ? 1.12 : has('m_lean') ? 0.86 : 1;

  const dim = { b_fur: [8.6, 5], b_stone: [9, 6.6], b_scale: [9.6, 4.2], b_slime: [8, 6.2], b_bone: [9, 5.4], b_bug: [8.6, 4.6] }[b.id] as [number, number];
  const rx = dim[0];
  const ry = dim[1] * fat;
  const legH = { l_run: 7, l_pillar: 5, l_web: 4.2, l_climb: 5.5, l_slither: 0, l_dig: 4.4 }[legs] ?? 5;
  const by = -legH - ry * 0.8 + bob;
  const lunge = pose === 'hit' ? 2 : 0;
  const hx = rx + 1.8 + lunge;
  const hy = by - ry * 0.45 - (legs === 'l_slither' ? 2.5 : 1);

  // Chân phía sau.
  const leg = (x: number, ph: number, far: boolean) => {
    const s = swing * ph;
    const tone = far ? 1 : 2;
    const top = by + ry * 0.35;
    if (legs === 'l_run') {
      p.limb(x, top, x - 1.4 + s, -legH * 0.45, 3.2, 2, main, tone);
      p.limb(x - 1.4 + s, -legH * 0.45, x + 0.6 + s * 2.2, -0.6, 1.8, 1.4, main, tone);
      p.limb(x + 0.6 + s * 2.2, -0.3, x + 2 + s * 2.2, -0.3, 1.2, 1, BONE, tone);
    } else if (legs === 'l_pillar') {
      p.limb(x, top, x + s * 0.6, -0.8, 4, 4.2, bodyR, tone);
      p.limb(x - 1.4 + s * 0.6, -0.2, x + 1.6 + s * 0.6, -0.2, 1.2, 1.2, BONE, tone);
    } else if (legs === 'l_web') {
      p.limb(x, top, x + s, -1, 2.4, 1.6, main, tone);
      p.tri(x + s - 0.6, -1.4, x + s + 3.2, 0, x + s - 1.2, 0, () => main[tone + 1]);
    } else if (legs === 'l_dig') {
      p.limb(x, top, x + 1 + s, -1.6, 3, 2.6, main, tone);
      for (const d of [0, 1.4, 2.8]) p.limb(x + 1 + s + d * 0.5, -1.4, x + 2.4 + s + d, 0, 1, 0.8, BONE, far ? 1 : 3);
    }
  };
  if (legs === 'l_climb') {
    for (let i = 0; i < 4; i++) {
      const x = -rx * 0.6 + i * rx * 0.42;
      const o = (i - 1.5) * 2.6;
      const s = (i % 2 ? 1 : -1) * swing * 1.2;
      p.limb(x, by, x + o * 0.8 + s, by - 3.4, 1.3, 1, main, 1);
      p.limb(x + o * 0.8 + s, by - 3.4, x + o * 1.7 + s * 1.5, 0, 1, 0.7, main, 1);
    }
  } else if (legs !== 'l_slither') { leg(-rx * 0.42, -1, true); leg(rx * 0.62, 1, true); }

  // Cánh xa.
  const flap = [0, -1, 0, 1][frame % 4];
  const wing = (far: boolean) => {
    const x = far ? 1 : -1;
    const y = by - ry * 0.7;
    const up = flap * 5;
    const tone = far ? 1 : 2;
    const tipX = x - 9;
    const tipY = y - 11 + up;
    const f = (X: number, Y: number) => main[Math.max(0, tone - (h2(X >> 1, Y >> 1) > 0.7 ? 1 : 0))];
    p.tri(x + 4, y, tipX, tipY, x - 3, y + 1, f);
    p.tri(tipX, tipY, x - 13, y - 3 + up * 0.6, x - 3, y + 1, f);
    p.limb(x + 4, y, tipX, tipY, 1.4, 0.8, BONE, far ? 1 : 3);
    p.limb(tipX, tipY, x - 13, y - 3 + up * 0.6, 0.8, 0.6, BONE, far ? 1 : 2);
  };
  if (special === 's_wing') wing(true);

  // Đuôi và vũ khí phía sau.
  const tx = -rx * 0.85;
  const kick = pose === 'hit' ? 1 : 0;
  if (weapon === 'w_mace') {
    const ex = tx - 7 + kick * 13, ey = by - 2 - kick * 10 + swing * 0.6;
    p.curve([[tx, by], [tx - 4 + kick * 3, by - 1 - kick * 6], [ex, ey]], 3, 2, main);
    p.ball(ex - 1, ey, 3.2, 3.2, STONE);
    for (const [a, c] of [[-4, 0], [-1, -4], [-1, 4], [2.4, -2.6], [-3.6, -3]] as const) p.limb(ex - 1 + a * 0.7, ey + c * 0.7, ex - 1 + a * 1.15, ey + c * 1.15, 1, 0.6, BONE, 4);
  } else if (weapon === 'w_sting') {
    const ex = tx + 6 + kick * 9, ey = by - ry - 9 + kick * 4;
    p.curve([[tx, by], [tx - 5, by - 5], [tx - 4 + kick * 2, by - ry - 8], [ex, ey]], 3, 1.8, main);
    p.ball(ex, ey, 2, 2, ['#1f2b0e', '#3d5a16', '#6a9a22', '#a2cf3c', '#dff28a']);
    p.limb(ex + 1, ey + 1, ex + 3.4, ey + 3.4, 1, 0.5, BONE, 4);
  } else if (legs === 'l_slither') {
    p.curve([[tx + 2, -2], [tx - 4, -1.6 + swing * 0.5], [tx - 8, -2.4 - swing * 0.6], [tx - 11.5, -1.4 + swing * 0.6]], 5, 1, main);
  } else if (b.hide === 'scale' || b.hide === 'fur') {
    p.curve([[tx, by - 1], [tx - 4, by - 2 + swing * 0.5], [tx - 7, by + 1 - swing]], b.hide === 'fur' ? 3.4 : 2.6, 0.9, main);
  }

  // Thân.
  const fire = has('m_fireskin');
  const tex = (x: number, y: number, t: number): number => {
    switch (b.hide) {
      case 'fur': return t + (h2(x, (y + x) >> 1) > 0.72 ? -1 : h2(x + 9, y) > 0.86 ? 1 : 0);
      case 'scale': return t + ((x + (y % 4 < 2 ? 0 : 2)) % 4 === 0 || y % 2 === 0 && h2(x, y) > 0.8 ? -1 : 0);
      case 'stone': return t + (Math.abs((x * 3 + y * 5) % 17) < 1 || Math.abs((x * 5 - y * 3) % 19) < 1 ? -2 : h2(x >> 1, y >> 1) > 0.8 ? 1 : 0);
      case 'slime': return t + (h2(x >> 1, y >> 1) > 0.86 ? 1 : 0);
      case 'bone': return t;
      case 'chitin': return t;
      default: return t;
    }
  };
  if (legs === 'l_slither') p.ball(-rx * 0.2, -2.6, rx * 1.05, 2.8, main, tex);
  if (b.hide === 'chitin') {
    p.ball(-rx * 0.45, by + 0.4, rx * 0.62, ry, bodyR, tex);
    p.ball(rx * 0.32, by - 0.2, rx * 0.42, ry * 0.8, bodyR, tex);
    p.limb(-rx * 0.6, by - ry * 0.6, -rx * 0.2, by - ry * 0.75, 1, 1, main, 4);
  } else if (b.hide === 'slime') {
    p.ball(0, by, rx, ry, main, tex);
    for (const d of [-5, 1, 5]) p.limb(d, by + ry * 0.6, d + swing * 0.3, by + ry * 0.6 + 2.4 + (d === 1 ? 1.4 : 0), 1.8, 1, main, 1);
    p.limb(-rx * 0.45, by - ry * 0.6, -rx * 0.05, by - ry * 0.72, 1.2, 1, main, 4);
    p.spot(rx * 0.3, by + ry * 0.1, 2, main[1]);
    p.spot(-rx * 0.35, by + ry * 0.25, 2.6, main[1]);
  } else {
    p.ball(0, by, rx, ry, bodyR, tex);
    if (b.hide === 'fur') for (let i = -7; i <= 6; i += 2) p.limb(i, by - ry * 0.75 + Math.abs(i) * 0.16, i - 1.6, by - ry * 1.2 + Math.abs(i) * 0.2, 1.2, 0.6, main, i % 4 ? 3 : 2);
    if (b.hide === 'bone') for (let i = -2; i <= 2; i++) {
      p.curve([[i * 3.3, by - ry * 0.96 + Math.abs(i) * 0.6], [i * 3.3 + 1.3, by - 0.6], [i * 3.1, by + ry * 0.7 - Math.abs(i) * 0.5]], 2, 1.2, BONE, 3);
    }
    if (b.hide === 'stone') { p.ball(-3, by - ry * 0.55, 3.6, 2.4, STONE, tex); p.ball(3.4, by - ry * 0.5, 3, 2.2, STONE, tex); p.limb(-rx * 0.7, by + ry * 0.8, rx * 0.7, by + ry * 0.8, 1.6, 1.6, main, 2); }
  }
  // Bụng sáng hơn một chút cho dễ nhìn khối.
  if (special === 's_camo') p.recolor((c, x, y) => { const i = main.indexOf(c); return i > 0 && h2(x >> 2, y >> 2) > 0.62 ? HIDES[(sp.color + 1) % 8].r[i] : c; });
  if (has('m_moss')) for (let i = 0; i < 9; i++) p.spot(-rx * 0.8 + i * rx * 0.2, by - ry * (0.98 - Math.abs(i - 4) * 0.08), 1.4, i % 2 ? '#6f8f3a' : '#4c6b2b');
  if (fire) for (let i = 0; i < 6; i++) p.dot(-rx * 0.7 + i * rx * 0.28, by + (i % 2) * 1.6 - 0.6, '#ff8b3d');
  if (has('m_camel')) { p.ball(-2, by - ry * 1.02, 3.4, 2.8, bodyR, tex); }
  if (has('m_sail')) { const c = ['#5a2318', '#8f3a22']; for (let i = -6; i <= 4; i++) { const hh = 8 - Math.abs(i + 1) * 1.1; p.limb(i, by - ry * 0.8, i - 1, by - ry * 0.8 - hh, 1, 0.8, main, i % 2 ? 3 : 1); p.dot(i, by - ry * 0.8 - hh, c[1]); } }

  // Đặc biệt trên thân.
  if (special === 's_spike') for (let i = -3; i <= 3; i++) p.limb(i * 2.4, by - ry * 0.85 + Math.abs(i) * 0.5, i * 2.7 - 1.4, by - ry - 4.4 + Math.abs(i) * 0.9, 1.6, 0.5, BONE, 3);
  if (special === 's_toxic') for (const [x, y] of [[-5, -0.5], [-1.4, -0.9], [2.6, -0.6]] as const) p.ball(x, by + y * ry, 2, 1.8, ['#2b0f33', '#57206a', '#8a35a0', '#bf62cc', '#eeb0f0']);
  if (special === 's_regen') { const g = '#7ef0a4'; p.limb(-6, by - 1, -3, by + 1.4, 0.8, 0.8, [g, g, g, g, g]); p.limb(-3, by + 1.4, 0.4, by - 0.8, 0.8, 0.8, [g, g, g, g, g]); p.limb(0.4, by - 0.8, 4, by + 1.6, 0.8, 0.8, [g, g, g, g, g]); }
  if (special === 's_gill') {
    p.tri(-4, by - ry * 0.7, 2, by - ry * 0.7, -4.6, by - ry - 5, (X) => main[X % 2 ? 3 : 2]);
    for (const d of [0, 1.7, 3.4]) p.limb(rx * 0.3 + d, by - 1.6, rx * 0.2 + d, by + 1.8, 0.8, 0.8, ['#c74a4a', '#c74a4a', '#c74a4a', '#c74a4a', '#c74a4a']);
  }
  if (weapon === 'w_volt') for (const [x, hh] of [[-4.6, 5], [-1, 7], [2.8, 5]] as const) {
    p.tri(x - 1.4, by - ry * 0.8, x + 1.4, by - ry * 0.8, x - 0.6, by - ry * 0.8 - hh, (X) => (X % 2 ? '#fff3a0' : '#e4b92e'));
  }

  // Chân gần.
  if (legs === 'l_climb') {
    for (let i = 0; i < 4; i++) {
      const x = -rx * 0.55 + i * rx * 0.42;
      const o = (i - 1.5) * 3;
      const s = (i % 2 ? -1 : 1) * swing * 1.2;
      p.limb(x, by + 1, x + o * 0.8 + s, by - 2.6, 1.5, 1.1, main, 3);
      p.limb(x + o * 0.8 + s, by - 2.6, x + o * 1.8 + s * 1.5, 0, 1.1, 0.8, main, 2);
    }
  } else if (legs !== 'l_slither') { leg(-rx * 0.66, 1, false); leg(rx * 0.42, -1, false); }
  if (weapon === 'w_claw') {
    const x = rx * 0.7 + kick * 4, y = by + 1 - kick * 3;
    p.limb(rx * 0.4, by + 1, x + 2, y + 0.6, 2.4, 2, main, 3);
    for (const d of [-1.6, 0, 1.6]) p.curve([[x + 2, y + d * 0.6], [x + 4.6, y + d - 0.4], [x + 6, y + d + 1.6]], 1.2, 0.6, BONE, 4);
  }

  // Cổ và đầu.
  const mouth = weapon === 'w_fire' ? '#ff9a3c' : weapon === 'w_frost' ? '#a8ecff' : weapon === 'w_acid' ? '#b8f04a' : '#5a1414';
  const open = pose === 'hit' || special === 's_roar';
  p.limb(rx * 0.55, by - ry * 0.2, hx - 1, hy + 1, 4.4, 3.8, main, 2);
  if (special === 's_roar') for (let i = 0; i < 7; i++) { const a = -1.9 + i * 0.52; p.limb(hx - 2, hy, hx - 2.4 - Math.cos(a) * 5.6, hy + Math.sin(a) * 5.4, 2, 0.8, main, i % 2 ? 1 : 3); }
  const eye = (x: number, y: number, s: number, col = '#ffd45e') => { p.spot(x, y, s, col); p.dot(x + 0.3, y, '#120a08'); };
  if (head === 'h_skull') {
    p.ball(hx, hy, 4, 3.6, BONE);
    p.limb(hx + 1, hy + 2.8, hx + 4, hy + 2.8, 1.8, 1.4, BONE, 3);
    p.spot(hx + 1.4, hy - 0.2, 2.4, '#160d0c');
    p.dot(hx + 1.6, hy - 0.1, '#ff5a3c');
    for (const d of [1.6, 2.8, 4]) p.dot(hx + d, hy + 2.6, '#3b3328');
  } else if (head === 'h_nose') {
    p.ball(hx - 0.6, hy, 3.4, 3, main);
    p.limb(hx + 1, hy + 0.8, hx + 6, hy + 1.6, 3.2, 2.2, main, 2);
    p.spot(hx + 6.6, hy + 1, 1.8, '#1a0f10');
    eye(hx + 0.6, hy - 1.2, 1.2);
    p.tri(hx - 3, hy - 1.6, hx - 1, hy - 2.4, hx - 3, hy - 5, () => main[1]);
  } else if (head === 'h_echo') {
    p.tri(hx - 2.6, hy - 1, hx + 0.6, hy - 2, hx - 5, hy - 9, () => main[1]);
    p.ball(hx, hy, 3.6, 3.2, main);
    p.tri(hx - 1.6, hy - 1.4, hx + 2, hy - 2, hx + 0.6, hy - 9.4, (X) => (X % 3 ? main[3] : '#8a4a4a'));
    p.dot(hx + 1.8, hy - 0.4, '#d9c9a0');
  } else if (head === 'h_tremor') {
    p.ball(hx, hy, 3.4, 3, main);
    p.curve([[hx + 1, hy - 2], [hx + 4, hy - 7], [hx + 8, hy - 7 + swing]], 1, 0.7, main, 4);
    p.curve([[hx, hy - 2.4], [hx + 1.4, hy - 8], [hx + 5, hy - 10 - swing]], 1, 0.7, main, 3);
    p.dot(hx + 8, hy - 7 + swing, '#ffd45e'); p.dot(hx + 5, hy - 10 - swing, '#ffd45e');
  } else if (head === 'h_many') {
    p.ball(hx, hy, 4.2, 3.8, main);
    for (const [x, y, s] of [[1.8, -1.6, 1.8], [-0.6, -2, 1.2], [3, 0.4, 1.2], [0.6, 0.4, 1.8], [-1.8, 0, 1]] as const) p.spot(hx + x, hy + y, s, '#ff6a4d');
    p.dot(hx + 1.9, hy - 1.6, '#1a0808'); p.dot(hx + 0.7, hy + 0.4, '#1a0808');
  } else {
    p.ball(hx, hy, 3.8, 3.4, main);
    eye(hx + 1.4, hy - 0.8, 3);
    p.limb(hx - 0.6, hy - 2.8, hx + 3, hy - 2.2, 1, 1, main, 0);
  }
  // Miệng.
  const my = hy + (head === 'h_nose' ? 2.6 : 2.2);
  const mx = hx + (head === 'h_nose' ? 4 : 2.2);
  if (open || ['w_fang', 'w_fire', 'w_acid', 'w_frost'].includes(weapon)) {
    p.limb(mx - 1, my + 0.4, mx + 2, my + 0.4 + (open ? 0.8 : 0), open ? 2.6 : 1.4, 1, [mouth, mouth, mouth, mouth, mouth]);
    if (open) p.limb(mx - 1.4, my + 2.4, mx + 1.6, my + 3, 1.4, 1, head === 'h_skull' ? BONE : main, 1);
  }
  if (weapon === 'w_fang') { p.limb(mx + 1.8, my - 0.2, mx + 1.8, my + 2.8, 1.2, 0.6, BONE, 4); p.limb(mx - 0.6, my, mx - 0.6, my + 2, 1, 0.6, BONE, 3); }
  if (weapon === 'w_horn') { p.curve([[hx + 0.6, hy - 2.6], [hx + 4, hy - 5], [hx + 8.4, hy - 6.4]], 2.4, 0.7, BONE, 3); p.curve([[hx - 1, hy - 2.8], [hx + 1.4, hy - 6], [hx + 4.8, hy - 8.4]], 2, 0.6, BONE, 2); }
  if (weapon === 'w_grip') for (let i = 0; i < 3; i++) p.curve([[hx + 1, hy + 1.6 + i * 0.6], [hx + 4 + i + kick * 2, hy + 4 - i * 2 + swing * 0.6], [hx + 7 + i * 0.6 + kick * 3, hy + 5 - i * 3.4 - swing * 0.6]], 1.8, 0.9, main, 3 - (i % 2));
  if (weapon === 'w_acid') { p.dot(mx + 1, my + 2, '#d8ff70'); p.dot(mx + 1, my + 3.6 + (frame % 2), '#8fc42e'); }
  if (weapon === 'w_frost') for (const [x, y] of [[3, 0], [4.4, 1.6], [3.4, 2.6]] as const) p.dot(mx + x, my + y - (frame % 2) * 0.6, '#d9f8ff');
  if (weapon === 'w_fire') for (const [x, y, c] of [[2.8, 0, '#ffd25e'], [4, -0.8, '#ff8a2e'], [3.4, 1.2, '#e2481e']] as const) p.dot(mx + x, my + y - (frame % 2) * 0.8, c);
  if (special === 's_wing') wing(false);
  if (has('m_undead')) for (const [x, y] of [[-3, 0], [2, 1.6], [-5.4, 1.4]] as const) p.spot(x, by + y, 1.8, '#0d0f0b');
  if (has('m_ooze')) for (const d of [-4, 2]) p.dot(d, by + ry + 1 + (frame % 2), main[4]);
  if (has('m_darkeye')) p.dot(hx + 1.4, hy - 0.8, '#c9a8ff');
  return p;
}

const cache = new Map<string, Sprite>();

export function sprite(sp: Species, frame = 0, pose: Pose = 'walk'): Sprite {
  const key = `${sp.color}|${sp.parts.body}${sp.parts.head}${sp.parts.legs}${sp.parts.weapon}${sp.parts.special}|${sp.muts.join()}|${frame % 4}|${pose}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const p = paint(sp, frame, pose);
  if (pose === 'dead') p.recolor((c) => { const [r, g, b] = toRgb(c); const l = Math.round((r * 0.35 + g * 0.45 + b * 0.2) * 0.62); return `#${[l + 8, l, l].map((v) => Math.min(255, v).toString(16).padStart(2, '0')).join('')}`; });
  p.outline();
  let x0 = SZ, y0 = SZ, x1 = 0, y1 = 0;
  p.c.forEach((c, i) => { if (!c) return; const x = i % SZ, y = (i / SZ) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); });
  const w = x1 - x0 + 1;
  const h = y1 - y0 + 1;
  const img = document.createElement('canvas');
  img.width = w; img.height = h;
  const g = img.getContext('2d')!;
  const d = g.createImageData(w, h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const c = p.c[(y + y0) * SZ + x + x0];
      if (!c) continue;
      const [r, gg, b] = toRgb(c);
      const i = (y * w + x) * 4;
      d.data[i] = r; d.data[i + 1] = gg; d.data[i + 2] = b; d.data[i + 3] = 255;
    }
  g.putImageData(d, 0, 0);
  const out = { img, w, h, ax: p.ox - x0, ay: SZ - 6 - y0 };
  if (cache.size > 900) cache.clear();
  cache.set(key, out);
  return out;
}
