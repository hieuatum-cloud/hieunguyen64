import type { ComponentChildren } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { Species } from '../game/phys';
import { headcount } from '../game/phys';
import { PART, SLOTS, SLOT_NAME } from '../game/parts';
import { MUT } from '../game/mutations';
import { H, STAT_NAME, StatKey, W, World } from '../game/terrain';
import { Ground, shimmer } from '../gfx/tiles';
import { Pose, sprite } from '../gfx/sprite';
import { TEAM } from '../gfx/palette';

/** Thay ký hiệu ⟦bên:loài⟧ bằng tên loài có màu của bên đó. */
export function Rich({ text, names }: { text: string; names: [Species[], Species[]] }) {
  const parts = text.split(/(⟦\d:\d+⟧)/);
  return (
    <>
      {parts.map((p) => {
        const m = /⟦(\d):(\d+)⟧/.exec(p);
        if (!m) return p;
        const s = +m[1] as 0 | 1;
        return <b class="sp-name" style={{ color: TEAM[s] }}>{names[s][+m[2]]?.name ?? '?'}</b>;
      })}
    </>
  );
}

export function useTick(ms: number) {
  const [, set] = useState(0);
  useEffect(() => {
    const t = setInterval(() => set((x) => x + 1), ms);
    return () => clearInterval(t);
  }, [ms]);
}

export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export function Beast({ sp, zoom = 2, walk = false, pose = 'walk', flip = false, label }: {
  sp: Species; zoom?: number; walk?: boolean; pose?: Pose; flip?: boolean; label?: string;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const key = JSON.stringify([sp.parts, sp.muts, sp.color]);
  useEffect(() => {
    let f = 0;
    // Khung cố định theo khung hình lớn nhất để con vật không giật khi bước.
    const ss = [0, 1, 2, 3].map((i) => sprite(sp, i, pose));
    const ax = Math.max(...ss.map((s) => s.ax));
    const ay = Math.max(...ss.map((s) => s.ay));
    const w = ax + Math.max(...ss.map((s) => s.w - s.ax));
    const h = ay + Math.max(...ss.map((s) => s.h - s.ay));
    const draw = () => {
      const c = ref.current;
      if (!c) return;
      if (c.width !== w || c.height !== h) { c.width = w; c.height = h; c.style.width = `${w * zoom}px`; }
      const g = c.getContext('2d')!;
      g.clearRect(0, 0, w, h);
      const s = ss[f % 4];
      g.save();
      if (flip) { g.translate(w, 0); g.scale(-1, 1); }
      g.drawImage(s.img, ax - s.ax, ay - s.ay);
      g.restore();
    };
    draw();
    if (!walk || calm()) return;
    const t = setInterval(() => { f++; draw(); }, 190);
    return () => clearInterval(t);
  }, [key, zoom, walk, pose, flip]);
  return <canvas ref={ref} class="px beast" role="img" aria-label={label ?? sp.name} />;
}

/** Lật ngang thế giới cho người chơi bên phải, để chiến tuyến nằm đúng phía. */
export function facing(w: World, side: 0 | 1): Uint8Array {
  if (side === 0) return w.grid;
  const g = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) g[y * W + x] = w.grid[y * W + (W - 1 - x)];
  return g;
}

export function WorldCanvas({ world, side, live = false, px = 16 }: { world: World; side: 0 | 1; live?: boolean; px?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const grid = useMemo(() => facing(world, side), [world, side]);
  useEffect(() => {
    const c = ref.current!;
    const gr = new Ground(grid, W, H, px);
    c.width = gr.canvas.width; c.height = gr.canvas.height;
    const g = c.getContext('2d')!;
    const t0 = performance.now();
    const draw = () => {
      g.drawImage(gr.canvas, 0, 0);
      if (live) shimmer(g, grid, W, H, (performance.now() - t0) / 1000);
    };
    draw();
    if (!live || calm()) return;
    const t = setInterval(draw, 330);
    return () => clearInterval(t);
  }, [grid, px, live]);
  return <canvas ref={ref} class="px world-canvas" role="img" aria-label="Bản đồ thế giới" />;
}

const STATS: StatKey[] = ['heat', 'water', 'life', 'death'];

export function Stats({ world, next }: { world: World; next?: World | null }) {
  return (
    <dl class="stats">
      {STATS.map((k) => {
        const v = world[k];
        const n = next ? next[k] : v;
        const d = n - v;
        return (
          <div class={`stat stat-${k}`}>
            <dt>{STAT_NAME[k]}</dt>
            <dd>
              <span class="num">{n}</span>
              {d !== 0 && <span class="delta">{d > 0 ? `+${d}` : `−${-d}`}</span>}
            </dd>
            <div class="pips" aria-hidden="true">
              {Array.from({ length: 10 }, (_, i) => (
                <i class={i < Math.min(v, n) ? 'on' : i < Math.max(v, n) ? (d > 0 ? 'up' : 'down') : ''} />
              ))}
            </div>
          </div>
        );
      })}
    </dl>
  );
}

export const fmt = (ms: number) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ComponentChildren }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { ref.current?.showModal(); }, []);
  return (
    <dialog ref={ref} class="sheet" onClose={onClose} onClick={(e) => e.target === ref.current && ref.current?.close()}>
      <div class="sheet-in">
        <header>
          <h2>{title}</h2>
          <button class="btn quiet" onClick={() => ref.current?.close()}>Đóng</button>
        </header>
        {children}
      </div>
    </dialog>
  );
}

/** Mọi điều cần biết về một loài: bộ phận, đột biến, cái lợi và cái hại. */
export function SpeciesFacts({ sp }: { sp: Species }) {
  return (
    <div class="facts">
      {SLOTS.map((s) => {
        const p = PART[sp.parts[s]];
        return (
          <div class="fact">
            <h4><small>{SLOT_NAME[s]}</small> {p.name}</h4>
            <p class="pro">{p.pro}</p>
            <p class="con">{p.con}</p>
          </div>
        );
      })}
      {sp.muts.map((m) => (
        <div class="fact">
          <h4><small>Đột biến</small> {MUT[m].name}</h4>
          <p class="pro">{MUT[m].pro}</p>
          <p class="con">{MUT[m].con}</p>
        </div>
      ))}
    </div>
  );
}

export function Herd({ species, world, side, onPick, picked }: {
  species: Species[]; world: World; side: 0 | 1; onPick?: (i: number) => void; picked?: number;
}) {
  const counts = headcount(world, species);
  return (
    <ul class="herd">
      {species.map((s, i) => (
        <li>
          <button class={`herd-item${picked === i ? ' is-on' : ''}`} onClick={() => onPick?.(i)} aria-pressed={picked === undefined ? undefined : picked === i}>
            <span class="herd-pic"><Beast sp={s} zoom={1.5} flip={side === 1} /></span>
            <span class="herd-txt">
              <b>{s.name}</b>
              <small>{counts[i]} con{s.muts.length ? `, ${s.muts.length} đột biến` : ''}</small>
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}
