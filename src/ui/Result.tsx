import { useEffect, useMemo } from 'preact/hooks';
import { play } from '../audio';
import { TEAM } from '../gfx/palette';
import type { Battle } from '../sim/battle';
import { tellStory } from '../sim/story';
import { Beast, Rich, fmt } from './common';

export function Result({ b, winner, me, names, foeReady, ready, onAgain, onReplay, onHome }: {
  b: Battle; winner: number; me: 0 | 1; names: [string, string]; foeReady: boolean; ready: boolean;
  onAgain: () => void; onReplay: () => void; onHome: () => void;
}) {
  const st = useMemo(() => tellStory(b), [b]);
  const sps: [typeof b.armies[0]['species'], typeof b.armies[0]['species']] = [b.armies[0].species, b.armies[1].species];
  const won = winner === me;
  const draw = winner !== 0 && winner !== 1;
  useEffect(() => { play(draw || won ? 'win' : 'lose'); }, []);
  const foe = names[1 - me];
  return (
    <main class={`result ${draw ? 'draw' : won ? 'won' : 'lost'}`}>
      <header class="r-top">
        <h1>{draw ? 'Hòa' : won ? 'Bạn thắng' : 'Bạn thua'}</h1>
        <p class="r-head"><Rich text={st.headline} names={sps} /></p>
        {b.winner !== winner && <p class="con">Hai máy tính ra kết quả khác nhau. Kết quả của phòng được giữ. Hãy tải lại trang trên cả hai máy trước ván sau.</p>}
      </header>

      {st.reasons.length > 0 && (
        <section>
          <h2>Vì sao</h2>
          <ul class="r-why">{st.reasons.map((r) => <li><Rich text={r} names={sps} /></li>)}</ul>
        </section>
      )}

      {st.turns.length > 0 && (
        <section>
          <h2>Bước ngoặt</h2>
          <ol class="r-turns">
            {st.turns.map((t) => (
              <li>
                <time class="num">{fmt(t.t * 1000)}</time>
                <div>
                  <p><Rich text={t.text} names={sps} /></p>
                  {t.why && <p class="r-because"><Rich text={t.why} names={sps} /></p>}
                  <small style={{ color: TEAM[t.side] }}>Lợi thế nghiêng về {names[t.side]}</small>
                </div>
              </li>
            ))}
          </ol>
        </section>
      )}

      <section>
        <h2>Từng loài</h2>
        <div class="scroll-x">
          <table class="r-table">
            <thead><tr><th>Loài</th><th>Còn sống</th><th>Hạ được</th><th>Đòn đánh</th><th>Đòn vô hại</th></tr></thead>
            <tbody>
              {st.lines.map((l) => (
                <tr>
                  <td><span class="r-sp"><Beast sp={sps[l.side][l.sp]} zoom={1} flip={l.side === 1} pose={l.left ? 'walk' : 'dead'} /><b style={{ color: TEAM[l.side] }}>{sps[l.side][l.sp].name}</b></span></td>
                  <td class="num">{l.left}/{l.had}</td><td class="num">{l.kills}</td><td class="num">{l.blows}</td>
                  <td class="num">{l.blows ? `${Math.round((l.useless / l.blows) * 100)}%` : '0%'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <div class="act-bar row">
        <button class="btn main big" disabled={ready} onClick={onAgain}>{ready ? `Đang chờ ${foe}` : 'Tạo thế giới mới'}</button>
        <button class="btn" onClick={onReplay}>Xem lại trận</button>
        <button class="btn" onClick={onHome}>Về trang chủ</button>
        {foeReady && !ready && <p class="note">{foe} muốn chơi ván nữa.</p>}
      </div>
    </main>
  );
}
