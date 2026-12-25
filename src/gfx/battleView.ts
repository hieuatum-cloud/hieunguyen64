import { play } from '../audio';
import { T } from '../game/terrain';
import { Battle, Unit } from '../sim/battle';
import { BH, BW } from '../sim/move';
import { CELL, Ground, shimmer } from './tiles';
import { Pose, Sprite, sprite } from './sprite';
import { TEAM } from './palette';

interface Bit { x: number; y: number; vx: number; vy: number; g: number; life: number; max: number; c: string; s: number }
interface Beam { k: string; x: number; y: number; x2: number; y2: number; life: number }
interface Ring { x: number; y: number; r: number; life: number; c: string }

export const INTRO = 4;

/** Vẽ trận đấu. Chỉ đọc trạng thái mô phỏng, không bao giờ thay đổi nó. */
export class BattleView {
  private g: CanvasRenderingContext2D;
  private ground: Ground;
  private bits: Bit[] = [];
  private beams: Beam[] = [];
  private rings: Ring[] = [];
  private fogC = document.createElement('canvas');
  private fogG: CanvasRenderingContext2D;
  /** Ô đã đổi nhưng chưa vẽ lại. */
  private stale = new Set<number>();
  private tint = new Map<string, HTMLCanvasElement>();
  private camX = BW / 2;
  private camY = BH / 2;
  private zoom = 0;
  /** Bám theo trận đánh, hoặc đứng yên nhìn toàn cảnh. */
  follow = true;
  /** Phủ kín khung hình, dùng cho cảnh nền trang chủ. */
  cover = false;
  private shake = 0;
  private crashed = false;

  constructor(readonly canvas: HTMLCanvasElement, readonly b: Battle) {
    this.g = canvas.getContext('2d')!;
    this.ground = new Ground(b.tile, BW, BH);
    this.fogC.width = BW; this.fogC.height = BH;
    this.fogG = this.fogC.getContext('2d')!;
  }

  /** Kích thước khung vẽ thật, tính bằng điểm ảnh màn hình. */
  resize(w: number, h: number) {
    const k = Math.min(1, 1600 / w);
    this.canvas.width = Math.max(200, Math.round(w * k));
    this.canvas.height = Math.max(120, Math.round(h * k));
  }

  /** Khung hình ôm vừa những con đang sống, không phóng quá gần. */
  private aim(dt: number, snap: boolean) {
    const cw = this.canvas.width, ch = this.canvas.height;
    const fit = this.cover ? Math.max(cw / BW, ch / BH) : Math.min(cw / BW, ch / BH);
    let z = fit, x = BW / 2, y = BH / 2;
    if (this.follow) {
      let x0 = 99, x1 = 0, y0 = 99, y1 = 0, sx = 0, sy = 0, n = 0;
      for (const u of this.b.units) {
        if (u.dead) continue;
        const w = u.target ? 3 : 1;
        sx += u.x * w; sy += u.y * w; n += w;
        x0 = Math.min(x0, u.x); x1 = Math.max(x1, u.x); y0 = Math.min(y0, u.y); y1 = Math.max(y1, u.y);
      }
      if (n) {
        // Màn hình dọc không ôm hết được bản đồ, nên ưu tiên nơi đông quân.
        z = Math.max(fit, Math.min(Math.min(cw / Math.max(26, x1 - x0 + 9), ch / Math.max(13, y1 - y0 + 7)), fit * 2.1));
        if (cw / ch < 1.5) z = Math.max(z, Math.min(ch / BH, cw / 24));
        const mid = cw / z < x1 - x0 + 4;
        x = mid ? sx / n : (x0 + x1) / 2;
        y = (y0 + y1) / 2 - 0.6;
      }
    }
    const k = snap ? 1 : Math.min(1, dt * 1.1);
    this.zoom += (z / CELL - this.zoom) * k;
    this.camX += (x - this.camX) * k;
    this.camY += (y - this.camY) * k;
    const hw = cw / this.zoom / CELL / 2, hh = ch / this.zoom / CELL / 2;
    this.camX = hw * 2 >= BW ? BW / 2 : Math.max(hw, Math.min(BW - hw, this.camX));
    this.camY = hh * 2 >= BH ? BH / 2 : Math.max(hh, Math.min(BH - hh, this.camY));
  }

  /** Gọi sau mỗi nhịp mô phỏng. quiet: đang tua nhanh, bỏ qua hiệu ứng. */
  onTick(quiet: boolean) {
    const b = this.b;
    for (const i of b.dirty) this.stale.add(i);
    if (quiet) return;
    for (const f of b.fx) {
      const X = f.x * CELL, Y = f.y * CELL;
      switch (f.k) {
        case 'hit': this.burst(X, Y - 8, 3 + Math.min(6, (f.v ?? 4) / 5), ['#8f1f1a', '#c23a28', '#5a1210'], 46); play('hit', 70); break;
        case 'block': this.burst(X, Y - 10, 2, ['#e8dcb8', '#8d8a86'], 60); play('block', 110); break;
        case 'crack': this.burst(X, Y - 10, 12, ['#9f9a96', '#525157', '#cbbd99'], 80); play('crack', 120); break;
        case 'die': this.burst(X, Y - 6, 8 + (f.v ?? 1) * 2, ['#5a1210', '#8f1f1a', '#2a0f12'], 50); play('die', 160); break;
        case 'rise': this.burst(X, Y, 14, ['#7f9a5a', '#4c5844', '#2e251f'], 60); play('rise', 300); break;
        case 'roar': for (const r of [6, 16, 26]) this.rings.push({ x: X, y: Y - 10, r, life: 0.7, c: '#e8dcb8' }); play('roar', 400); break;
        case 'dig': this.burst(X, Y, 10, ['#55483a', '#3a2f27', '#2e251f'], 55); play('dig', 150); break;
        case 'charge': this.burst(X, Y - 6, 8, ['#cbbd99', '#c23a28'], 90); this.shake = Math.max(this.shake, 2); play('charge', 150); break;
        case 'fall': this.burst(X, Y, 10, ['#a89f8f', '#55483a'], 60); play('charge', 150); break;
        case 'flip': this.burst(X, Y, 14, ['#54432f', '#3d2f22', '#cbbd99'], 70); play('crack', 120); break;
        case 'cloud': this.rings.push({ x: X, y: Y, r: 6, life: 0.9, c: '#a2cf3c' }); play('acid', 200); break;
        case 'fire': case 'acid': case 'shock': case 'frost':
          this.beams.push({ k: f.k, x: X, y: Y - 10, x2: (f.x2 ?? f.x) * CELL, y2: (f.y2 ?? f.y) * CELL - 8, life: 0.32 });
          play(f.k, 160);
          break;
      }
    }
  }

  private burst(x: number, y: number, n: number, cs: string[], v: number) {
    if (this.bits.length > 500) return;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.283;
      const s = v * (0.3 + Math.random() * 0.7);
      const life = 0.25 + Math.random() * 0.45;
      this.bits.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s * 0.7 - 24, g: 150, life, max: life, c: cs[(Math.random() * cs.length) | 0], s: Math.random() < 0.3 ? 2 : 1 });
    }
  }

  private tinted(s: Sprite, col: string, a: number, key: string): HTMLCanvasElement {
    let c = this.tint.get(key);
    if (!c) {
      c = document.createElement('canvas');
      c.width = s.w; c.height = s.h;
      const g = c.getContext('2d')!;
      g.drawImage(s.img, 0, 0);
      g.globalCompositeOperation = 'source-atop';
      g.globalAlpha = a;
      g.fillStyle = col;
      g.fillRect(0, 0, s.w, s.h);
      if (this.tint.size > 200) this.tint.clear();
      this.tint.set(key, c);
    }
    return c;
  }

  /** t: giây của trận (âm khi đang mở màn). alpha: vị trí giữa hai nhịp. */
  draw(t: number, alpha: number, dt: number, frozen: boolean) {
    const g = this.g;
    const b = this.b;
    if (this.stale.size) { this.ground.update([...this.stale]); this.stale.clear(); }
    if (frozen) dt = 0;
    const W2 = (BW / 2) * CELL;
    // Hai thế giới lao vào nhau.
    let gap = 0;
    if (t < 0) {
      const k = Math.min(1, (t + INTRO) / INTRO);
      gap = Math.round((1 - k * k * k) * W2 * 0.55);
      this.crashed = false;
    } else if (!this.crashed) {
      this.crashed = true;
      if (t < 1) { this.shake = 14; play('crash'); for (let y = 0; y < BH; y++) this.burst(W2, y * CELL, 6, ['#ffd25e', '#cbbd99', '#c43a10', '#55483a'], 160); }
    }
    this.shake = Math.max(0, this.shake - dt * 14);

    this.aim(dt, this.zoom === 0);
    const Z = this.zoom;
    const ox = this.camX * CELL - this.canvas.width / Z / 2 + (this.shake ? (Math.random() - 0.5) * this.shake : 0);
    const oy = this.camY * CELL - this.canvas.height / Z / 2 + (this.shake ? (Math.random() - 0.5) * this.shake : 0);

    g.setTransform(1, 0, 0, 1, 0, 0);
    g.imageSmoothingEnabled = false;
    g.fillStyle = '#050405';
    g.fillRect(0, 0, this.canvas.width, this.canvas.height);
    g.setTransform(Z, 0, 0, Z, Math.round(-ox * Z), Math.round(-oy * Z));

    const gc = this.ground.canvas;
    if (gap) {
      g.drawImage(gc, 0, 0, W2, gc.height, -gap, 0, W2, gc.height);
      g.drawImage(gc, W2, 0, W2, gc.height, W2 + gap, 0, W2, gc.height);
    } else {
      g.drawImage(gc, 0, 0);
      shimmer(g, b.tile, BW, BH, t, Math.max(0, Math.floor(ox / CELL)), Math.min(BW, Math.ceil((ox + this.canvas.width / Z) / CELL)));
    }

    // Xác chết.
    for (const c of b.corpses) {
      if (b.tile[Math.floor(c.y) * BW + Math.floor(c.x)] === T.void || c.meat <= 0) continue;
      const s = sprite(b.armies[c.side].species[c.sp], 0, 'dead');
      const age = (b.tick - c.at) / 10;
      g.globalAlpha = Math.max(0.25, 0.85 - age * 0.012);
      g.save();
      g.translate(Math.round(c.x * CELL), Math.round(c.y * CELL) + 4);
      g.scale(c.face, -0.62);
      g.drawImage(s.img, -s.ax, -s.ay + s.h * 0.35);
      g.restore();
    }
    g.globalAlpha = 1;

    for (const c of b.clouds) {
      g.fillStyle = 'rgba(140,180,50,0.22)';
      for (let i = 0; i < 7; i++) { const a = i * 0.9 + t * 0.6; g.beginPath(); g.arc(c.x * CELL + Math.cos(a) * 14, c.y * CELL + Math.sin(a * 1.3) * 10, 11, 0, 7); g.fill(); }
    }

    // Lửa trên mặt đất.
    const ff = Math.floor(t * 9);
    for (let i = 0; i < b.fire.length; i++) {
      if (!b.fire[i]) continue;
      const x = (i % BW) * CELL, y = Math.floor(i / BW) * CELL;
      for (let k = 0; k < 3; k++) {
        const h = ((i * 7 + k * 13 + ff * (k + 3)) % 9) + 5;
        const X = x + 2 + k * 5;
        g.fillStyle = '#a92a0e'; g.fillRect(X, y + 14 - h, 4, h);
        g.fillStyle = '#ef7a1e'; g.fillRect(X + 1, y + 15 - h * 0.7, 2, h * 0.7);
        g.fillStyle = '#ffd25e'; g.fillRect(X + 1, y + 14 - h * 0.3, 1, h * 0.3);
      }
    }

    // Sinh vật, con ở dưới che con ở trên.
    const us = b.units.filter((u) => !u.dead).sort((p, q) => (p.y + (p.air ? 3 : 0)) - (q.y + (q.air ? 3 : 0)));
    for (const u of us) this.unit(u, alpha, t, gap);

    // Tia và mảnh vụn.
    for (const e of this.beams) { this.beam(e); e.life -= dt; }
    this.beams = this.beams.filter((e) => e.life > 0);
    for (const r of this.rings) {
      g.globalAlpha = Math.max(0, r.life);
      g.strokeStyle = r.c; g.lineWidth = 2;
      g.beginPath(); g.ellipse(r.x, r.y, r.r + (1 - r.life) * 70, (r.r + (1 - r.life) * 70) * 0.6, 0, 0, 7); g.stroke();
      r.life -= dt * 1.4;
    }
    g.globalAlpha = 1;
    this.rings = this.rings.filter((r) => r.life > 0);
    for (const p of this.bits) {
      p.life -= dt; p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt;
      g.fillStyle = p.c;
      g.fillRect(Math.round(p.x), Math.round(p.y), p.s, p.s);
    }
    this.bits = this.bits.filter((p) => p.life > 0);

    if (!gap) this.fog();
  }

  private unit(u: Unit, a: number, t: number, gap: number) {
    const g = this.g;
    const b = this.b;
    const sp = b.armies[u.side].species[u.sp];
    const x = Math.round((u.px + (u.x - u.px) * a) * CELL) + (gap ? (u.side === 0 ? -gap : gap) : 0);
    const y = Math.round((u.py + (u.y - u.py) * a) * CELL);
    const m = Math.sqrt(u.p.mass / 3);
    if (u.under) {
      g.fillStyle = '#1f1712'; g.fillRect(x - 6, y - 2, 12, 5);
      g.fillStyle = '#6b563f'; g.fillRect(x - 5, y - 4 - (Math.floor(t * 6) % 2), 10, 3);
      g.fillStyle = TEAM[u.side]; g.fillRect(x - 1, y - 6, 2, 2);
      return;
    }
    const lift = u.air ? (u.low > 0 ? 6 : 16) : 0;
    // Vòng màu dưới chân cho biết thuộc bên nào.
    g.globalAlpha = u.air ? 0.45 : 0.75;
    g.strokeStyle = TEAM[u.side];
    g.lineWidth = 1.5;
    g.fillStyle = 'rgba(0,0,0,0.42)';
    g.beginPath(); g.ellipse(x, y + 1, 9 * m, 3.6 * m, 0, 0, 7); g.fill(); g.stroke();
    g.globalAlpha = 1;
    const pose: Pose = u.swing > 0 ? 'hit' : 'walk';
    const fr = u.frozen > 0 ? 0 : u.air ? Math.floor(t * 7 + u.id) % 4 : u.moving ? Math.floor(t * (3 + u.p.speed * 1.6) + u.id) % 4 : 0;
    const s = sprite(sp, fr, pose);
    let img: HTMLCanvasElement = s.img;
    const key = `${u.side}${u.sp}${fr}${pose}`;
    if (u.frozen > 0 || u.chill > 60) img = this.tinted(s, '#a8ecff', u.frozen > 0 ? 0.65 : 0.3, `f${u.frozen > 0 ? 1 : 0}${key}`);
    else if (b.tick - u.hurtAt < 2) img = this.tinted(s, '#ffffff', 0.55, `w${key}`);
    else if (u.dose > 0.6) img = this.tinted(s, '#8bc72c', 0.3, `p${key}`);
    const sink = !u.air && (u.submerged || u.sink || b.tile[Math.floor(u.y) * BW + Math.floor(u.x)] === T.deep) ? Math.round(s.h * 0.4) : 0;
    const cloak = u.shown <= 0 && u.burn <= 0 && !u.air && u.p.camo === 'all';
    g.save();
    g.translate(x, y - lift);
    if (cloak) g.globalAlpha = 0.45;
    g.scale(u.face, u.flip > 0 ? -1 : 1);
    const top = u.flip > 0 ? -s.ay + s.h * 0.8 : -s.ay + sink;
    g.drawImage(img, 0, 0, s.w, s.h - sink, -s.ax, top, s.w, s.h - sink);
    g.restore();
    const head = y - lift - s.ay + sink - 3;
    if (u.burn > 0) for (let i = 0; i < 3; i++) {
      const h = 4 + ((Math.floor(t * 12) * (i + 2) + u.id) % 5);
      g.fillStyle = i % 2 ? '#ffd25e' : '#ef7a1e';
      g.fillRect(x - 6 * m + i * 5 * m, y - lift - 5 * m - h, 2, h);
    }
    // Thanh máu nhỏ, chỉ hiện khi đã bị thương.
    if (u.blood < u.max * 0.985) {
      const w = Math.round(11 * m + 3);
      g.fillStyle = '#0a0809'; g.fillRect(x - (w >> 1) - 1, head - 1, w + 2, 4);
      g.fillStyle = TEAM[u.side]; g.fillRect(x - (w >> 1), head, Math.max(1, Math.round(w * (u.blood / u.max))), 2);
    }
    // Trạng thái.
    let k = '';
    if (u.flip > 0) k = '↯'; else if (u.panic > 0) k = '!'; else if (u.stun > 0.3) k = '*'; else if (u.tired) k = 'z';
    if (k) {
      g.font = '14px VT323, monospace'; g.textAlign = 'center';
      g.fillStyle = '#0a0809'; g.fillText(k, x + 1, head - 2);
      g.fillStyle = '#ffe9b0'; g.fillText(k, x, head - 3);
    }
  }

  private beam(e: Beam) {
    const g = this.g;
    const k = 1 - e.life / 0.32;
    const n = Math.ceil(Math.sqrt((e.x2 - e.x) ** 2 + (e.y2 - e.y) ** 2) / 4);
    const cs = { fire: ['#ffd25e', '#ef7a1e', '#a92a0e'], acid: ['#d8ff70', '#8fc42e', '#4c6b2b'], shock: ['#fff6c0', '#ffe05a', '#9fd8ff'], frost: ['#f1fcff', '#a8ecff', '#5b8496'] }[e.k]!;
    for (let i = 0; i <= n; i++) {
      const f = i / n;
      if (e.k !== 'shock' && (f > k * 2 || f < k * 2 - 1)) continue;
      const wob = e.k === 'shock' ? 9 : 2 + f * 7;
      const X = e.x + (e.x2 - e.x) * f + (Math.random() - 0.5) * wob;
      const Y = e.y + (e.y2 - e.y) * f + (Math.random() - 0.5) * wob;
      const s = e.k === 'shock' ? 2 : 2 + Math.floor(f * 3);
      g.fillStyle = cs[(Math.random() * 3) | 0];
      g.fillRect(Math.round(X), Math.round(Y), s, s);
    }
  }

  private fog() {
    const f = this.b.fog;
    let any = false;
    const img = this.fogG.createImageData(BW, BH);
    for (let i = 0; i < f.length; i++) {
      if (f[i] <= 0.15) continue;
      any = true;
      const o = i * 4;
      img.data[o] = 176; img.data[o + 1] = 182; img.data[o + 2] = 184;
      img.data[o + 3] = Math.min(128, f[i] * 48);
    }
    if (!any) return;
    this.fogG.putImageData(img, 0, 0);
    this.g.imageSmoothingEnabled = true;
    this.g.drawImage(this.fogC, 0, 0, BW * CELL, BH * CELL);
    this.g.imageSmoothingEnabled = false;
  }
}
