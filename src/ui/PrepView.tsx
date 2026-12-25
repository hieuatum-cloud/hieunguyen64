import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { play } from '../audio';
import type { Build } from '../game/build';
import { Species, derive, headcount } from '../game/phys';
import { H, T, TILE_NAME, W } from '../game/terrain';
import { BH, BW, INSTINCTS, Post, canPost, nearestPost } from '../sim/move';
import { matchup } from '../sim/rules';
import { CELL, Ground } from '../gfx/tiles';
import { sprite } from '../gfx/sprite';
import { TEAM } from '../gfx/palette';
import { Beast, Herd, Sheet, SpeciesFacts, Stats, facing } from './common';

const VERDICT = { strong: 'Rất hiệu quả', ok: 'Hiệu quả', weak: 'Khó khăn', none: 'Vô hại' };

export function PrepView({ mine, foe, side, posts, setPosts, ready, foeReady, foeName, onReady }: {
  mine: Build; foe: Build; side: 0 | 1; posts: Post[]; setPosts: (p: Post[]) => void; ready: boolean; foeReady: boolean; foeName: string; onReady: () => void;
}) {
  const [sel, setSel] = useState(0);
  const [facts, setFacts] = useState<Species | null>(null);
  const [msg, setMsg] = useState('');
  const ref = useRef<HTMLCanvasElement>(null);
  const phys = useMemo(() => mine.species.map(derive), [mine]);
  const foePhys = useMemo(() => foe.species.map(derive), [foe]);
  const counts = useMemo(() => headcount(mine.world, mine.species), [mine]);

  const ground = useMemo(() => {
    const grid = new Uint8Array(BW * BH);
    const L = facing((side === 0 ? mine : foe).world, 0);
    const R = facing((side === 0 ? foe : mine).world, 1);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { grid[y * BW + x] = L[y * W + x]; grid[y * BW + W + x] = R[y * W + x]; }
    return new Ground(grid, BW, BH);
  }, [mine, foe, side]);

  useEffect(() => {
    const c = ref.current!;
    c.width = BW * CELL; c.height = BH * CELL;
    const g = c.getContext('2d')!;
    g.imageSmoothingEnabled = false;
    g.drawImage(ground.canvas, 0, 0);
    // Đất địch chìm trong bóng tối, và vùng không được đặt quân thì mờ đi.
    g.fillStyle = 'rgba(8,5,8,0.45)';
    g.fillRect(side === 0 ? (W - 3) * CELL : 0, 0, (W + 3) * CELL, BH * CELL);
    g.fillStyle = '#e6dabd';
    for (let y = 0; y < BH * CELL; y += 12) g.fillRect(W * CELL - 1, y, 2, 6);
    posts.forEach((p, i) => {
      const sp = mine.species[i];
      const X = ((side === 0 ? p.x : BW - 1 - p.x) + 0.5) * CELL;
      const Y = (p.y + 0.5) * CELL;
      const r = (1.4 + Math.sqrt(counts[i]) * 0.55 * Math.sqrt(phys[i].mass / 3)) * CELL;
      g.strokeStyle = i === sel ? '#ffe9b0' : TEAM[side];
      g.lineWidth = i === sel ? 3 : 2;
      g.setLineDash(i === sel ? [] : [6, 5]);
      g.fillStyle = 'rgba(0,0,0,0.3)';
      g.beginPath(); g.ellipse(X, Y, r, r * 0.7, 0, 0, 7); g.fill(); g.stroke();
      g.setLineDash([]);
      const s = sprite(sp, 0);
      g.save(); g.translate(Math.round(X), Math.round(Y) + 8); g.scale(side === 0 ? 1.5 : -1.5, 1.5); g.drawImage(s.img, -s.ax, -s.ay); g.restore();
    });
  }, [ground, posts, sel, side, mine, counts, phys]);

  const place = (e: MouseEvent) => {
    if (ready) return;
    const c = ref.current!;
    const r = c.getBoundingClientRect();
    const X = Math.floor(((e.clientX - r.left) / r.width) * BW);
    const Y = Math.floor(((e.clientY - r.top) / r.height) * BH);
    const x = side === 0 ? X : BW - 1 - X;
    if (x >= W) { setMsg('Đó là đất địch. Hãy đặt quân bên nửa của bạn.'); return; }
    // Chạm trúng một bầy khác thì chọn bầy đó.
    const hit = posts.findIndex((p, i) => i !== sel && (p.x - x) ** 2 + (p.y - Y) ** 2 < 5);
    if (hit >= 0) { setSel(hit); play('tap'); return; }
    const p = phys[sel];
    const ok = canPost(p, mine.world, x, Y);
    const at = ok ? { x, y: Y } : nearestPost(p, mine.world, x, Y);
    const t = mine.world.grid[at.y * W + at.x];
    setMsg(ok ? `${mine.species[sel].name} xuất phát từ: ${TILE_NAME[t].toLowerCase()}.` : `${mine.species[sel].name} không đứng được ở đó, đã dời sang ô gần nhất.`);
    setPosts(posts.map((q, i) => (i === sel ? { ...q, ...at } : q)));
    play('tap');
  };

  const sp = mine.species[sel];
  const here = mine.world.grid[posts[sel].y * W + posts[sel].x];
  const hides = here === T.forest ? 'Rừng che mắt địch, rất hợp để mai phục.' : here === T.deep && phys[sel].gill ? 'Lặn dưới nước nên khó bị thấy.' : phys[sel].camo === 'all' ? 'Ngụy trang nên khó bị thấy.' : phys[sel].dig ? 'Sẽ tự chui xuống đất để áp sát.' : '';

  return (
    <main class="prep">
      <section class="p-map">
        <canvas ref={ref} class="px world-canvas" onClick={place} role="img" aria-label="Chiến trường. Chạm để đặt quân." />
        <p class="p-msg" aria-live="polite">{msg || 'Chọn một loài, rồi chạm vào nửa bản đồ của bạn để đặt chỗ xuất phát.'}</p>
      </section>

      <section class="p-mine">
        <h2>Quân của bạn</h2>
        <Herd species={mine.species} world={mine.world} side={side} picked={sel} onPick={(i) => { setSel(i); play('tap'); }} />
        <h3>Bản năng của {sp.name}</h3>
        <div class="minds">
          {INSTINCTS.map((k) => (
            <button class={`mind${posts[sel].mind === k.id ? ' is-on' : ''}`} aria-pressed={posts[sel].mind === k.id} disabled={ready}
              onClick={() => { setPosts(posts.map((q, i) => (i === sel ? { ...q, mind: k.id } : q))); play('tap'); }}>
              <b>{k.name}</b><span>{k.text}</span>
            </button>
          ))}
        </div>
        {hides && <p class="note">{hides}</p>}
        <div class="act-bar">
          <button class="btn main big" disabled={ready} onClick={() => { play('ready'); onReady(); }}>{ready ? `Đang chờ ${foeName}` : 'Khai chiến'}</button>
          {foeReady && !ready && <p class="note">{foeName} đã sẵn sàng.</p>}
        </div>
      </section>

      <section class="p-foe">
        <h2>Thế giới của {foeName}</h2>
        <Stats world={foe.world} />
        <p class="lead">{sp.name} gặp từng loài của địch:</p>
        <ul class="matches">
          {foe.species.map((f, i) => {
            const a = matchup(phys[sel], foePhys[i]);
            const d = matchup(foePhys[i], phys[sel]);
            const n = headcount(foe.world, foe.species)[i];
            return (
              <li class="match">
                <button class="m-who" onClick={() => setFacts(f)}>
                  <Beast sp={f} zoom={1.5} flip={side === 0} />
                  <span><b>{f.name}</b><small>{n} con. Chạm để xem kỹ</small></span>
                </button>
                <p><span class={`v v-${a.v}`}>Ta đánh: {VERDICT[a.v]}</span> {a.text}</p>
                <p><span class={`v d-${d.v}`}>Địch đánh: {VERDICT[d.v]}</span> {d.text}</p>
              </li>
            );
          })}
        </ul>
      </section>
      {facts && <Sheet title={facts.name} onClose={() => setFacts(null)}><SpeciesFacts sp={facts} /></Sheet>}
    </main>
  );
}
