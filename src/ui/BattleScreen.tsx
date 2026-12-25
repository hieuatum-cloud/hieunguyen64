import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { BattleView, INTRO } from '../gfx/battleView';
import { TEAM } from '../gfx/palette';
import { Battle, TPS } from '../sim/battle';
import type { Session } from '../net/session';
import { Beast, Rich, fmt } from './common';

/** Phát trận đấu theo đồng hồ chung của phòng. Không có session thì là xem lại. */
export function BattleScreen({ b, session, names, me, onEnd, onOver }: {
  b: Battle; session: Session | null; names: [string, string]; me: 0 | 1; onEnd: () => void; onOver?: (w: number) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const cv = useRef<HTMLCanvasElement>(null);
  const speed = useRef(1);
  const [spd, setSpd] = useState(1);
  const [, hud] = useState(0);
  const [lag, setLag] = useState(false);
  const viewRef = useRef<BattleView | null>(null);
  const [wide, setWide] = useState(false);
  const logRef = useRef<HTMLOListElement>(null);
  const cb = useRef({ onEnd, onOver });
  cb.current = { onEnd, onOver };

  useEffect(() => {
    const view = new BattleView(cv.current!, b);
    viewRef.current = view;
    const fit = () => { const r = box.current?.getBoundingClientRect(); if (!r?.width) return; const d = Math.min(2, devicePixelRatio || 1); view.resize(r.width * d, r.height * d); };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(box.current!);
    let clock = session ? session.elapsed() / 1000 : b.tick ? b.tick / TPS + INTRO : 0;
    let last = performance.now();
    let raf = 0;
    let overAt = 0;
    let told = false;
    let hudAt = 0;
    let slow = false;
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const live = session?.snap?.phase === 'battle';
      const stop = live && !!session!.paused();
      if (!stop) {
        if (live) {
          const diff = session!.elapsed() / 1000 - clock;
          if (diff > 2.5) clock += diff;
          else clock += dt * (diff > 0.25 ? 1.25 : diff < -0.25 ? 0.6 : 1);
        } else {
          clock += dt * speed.current;
          // Máy kia đã xem xong trước: đuổi kịp thời điểm kết thúc của phòng, không xem tiếp với tốc độ thường.
          const end = session?.snap?.phase === 'done' ? session.snap.elapsed / 1000 : 0;
          if (end - clock > 2.5) clock = end;
        }
      }
      const t = clock - INTRO;
      const want = Math.floor(Math.max(0, t) * TPS);
      const t0 = performance.now();
      // Tụt lại quá xa thì dồn sức tính trước, vẽ sau.
      const far = want - b.tick > 60;
      let n = 0;
      while (!b.over && b.tick < want && performance.now() - t0 < (far ? 90 : 14)) {
        b.step();
        view.onTick(want - b.tick > 8);
        n++;
      }
      const behind = !b.over && want - b.tick > 20;
      if (behind !== slow) { slow = behind; setLag(behind); }
      if (far && !b.over && want - b.tick > 60 && b.tick % 3) return;
      const vt = t < 0 ? t : Math.min(t, b.tick / TPS + 0.1);
      view.draw(b.over ? t : vt, n || !stop ? Math.max(0, Math.min(1, t * TPS - b.tick)) : 1, dt, stop);
      if (now - hudAt > 220) { hudAt = now; hud((x) => x + 1); }
      if (b.over && !told) { told = true; overAt = now; cb.current.onOver?.(b.winner); }
      if (told && now - overAt > 2600) { cancelAnimationFrame(raf); cb.current.onEnd(); }
    };
    raf = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); };
  }, [b, session]);

  const F = b.force[b.force.length - 1];
  const sum = F[0] + F[1] || 1;
  const lines = b.log;
  useEffect(() => { const l = logRef.current; if (l) l.scrollTop = l.scrollHeight; }, [lines.length]);
  const sps: [typeof b.armies[0]['species'], typeof b.armies[0]['species']] = [b.armies[0].species, b.armies[1].species];

  const side = (s: 0 | 1) => (
    <div class={`b-side s${s}`}>
      <h2 style={{ color: TEAM[s] }}>{names[s]}{s === me && <small> (bạn)</small>}</h2>
      <ul>
        {b.armies[s].species.map((sp, i) => {
          const n = b.alive(s, i);
          return (
            <li class={n ? '' : 'gone'}>
              <Beast sp={sp} zoom={1} flip={s === 1} pose={n ? 'walk' : 'dead'} />
              <span><b>{sp.name}</b><small>{n}/{b.armies[s].counts[i]}</small></span>
            </li>
          );
        })}
      </ul>
    </div>
  );

  return (
    <main class="battle">
      <div class="b-head">
        {side(0)}
        <div class="b-mid">
          <span class="num b-time">{fmt(b.time() * 1000)}</span>
          <div class="scale" role="img" aria-label={`Cán cân lực lượng: ${Math.round((F[0] / sum) * 100)} phần trăm nghiêng về ${names[0]}`}>
            <i style={{ width: `${(F[0] / sum) * 100}%`, background: TEAM[0] }} /><i style={{ width: `${(F[1] / sum) * 100}%`, background: TEAM[1] }} />
          </div>
          {!session && (
            <div class="row speeds">
              {[1, 2, 4].map((x) => <button class={`btn quiet${spd === x ? ' is-on' : ''}`} onClick={() => { speed.current = x; setSpd(x); }}>{x}x</button>)}
              <button class="btn quiet" onClick={onEnd}>Kết quả</button>
            </div>
          )}
        </div>
        {side(1)}
      </div>
      <div class="b-field" ref={box}>
        <canvas ref={cv} class="px" role="img" aria-label="Trận chiến" />
        <button class="btn cam" aria-pressed={wide} onClick={() => { const v = viewRef.current; if (v) { v.follow = wide; setWide(!wide); } }}>{wide ? 'Bám trận đánh' : 'Toàn cảnh'}</button>
        {lag && <p class="b-lag">Đang tua tới hiện tại</p>}
      </div>
      <ol class="b-log" ref={logRef} aria-live="off">
        {lines.map((l) => <li class={l.big ? 'big' : ''}><time>{fmt(l.t * 1000)}</time><span><Rich text={l.text} names={sps} /></span></li>)}
      </ol>
      <p class="rotate">Xoay ngang điện thoại để thấy toàn bộ chiến trường.</p>
    </main>
  );
}

/** Trận mở màn chạy sau trang chủ. Không có âm thanh. */
export function Backdrop({ make }: { make: () => Battle }) {
  const cv = useRef<HTMLCanvasElement>(null);
  const b = useMemo(make, []);
  useEffect(() => {
    const view = new BattleView(cv.current!, b);
    const fit = () => view.resize(innerWidth, innerHeight);
    view.follow = false;
    view.cover = true;
    fit();
    addEventListener('resize', fit);
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let t = calm ? 12 : -1.5;
    let last = performance.now();
    let raf = 0;
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (!document.hidden) {
        t += dt * 0.8;
        while (!b.over && b.tick < t * TPS) { b.step(); view.onTick(true); }
        view.draw(t, 1, dt, false);
      }
      if (!calm) raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(raf); removeEventListener('resize', fit); };
  }, []);
  return <canvas ref={cv} class="px backdrop" aria-hidden="true" />;
}
