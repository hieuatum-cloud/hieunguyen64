import { useEffect, useMemo, useState } from 'preact/hooks';
import { play } from '../audio';
import { Action, Build, ERAS, MAX_SPECIES, act } from '../game/build';
import { CARD, CardKind } from '../game/cards';
import { MUT } from '../game/mutations';
import { STAT_NAME, StatKey } from '../game/terrain';
import { Beast, Herd, Sheet, SpeciesFacts, Stats, WorldCanvas } from './common';
import { Designer } from './Designer';

const KIND: Record<CardKind, string> = {
  fire: 'Lửa', cold: 'Giá rét', water: 'Nước', life: 'Sự sống', death: 'Tử khí', earth: 'Đất đá', flesh: 'Máu thịt',
};

export function BuildView({ b, side, ready, foeReady, foeName, onAct, onReady }: {
  b: Build; side: 0 | 1; ready: boolean; foeReady: boolean; foeName: string; onAct: (a: Action) => void; onReady: () => void;
}) {
  const [pick, setPick] = useState(-1);
  const [facts, setFacts] = useState(-1);
  const [shape, setShape] = useState(0);
  // Viễn cảnh của từng thẻ, tính bằng chính luật của game nên luôn đúng.
  const futures = useMemo(() => (b.step === 'card' ? b.cards.map((_, i) => act(b, { t: 'card', i }).world) : []), [b]);
  const future = b.step === 'card' && pick >= 0 ? futures[pick] : null;
  // Mỗi bước mới đều bắt đầu từ đầu trang, để thấy thế giới vừa đổi ra sao.
  useEffect(() => { scrollTo({ top: 0 }); }, [b.log.length]);
  const go = (a: Action) => { setPick(-1); onAct(a); };

  return (
    <main class="build">
      <section class="scene" aria-label="Thế giới của bạn">
        <div class={`frame${future ? ' is-vision' : ''}`}>
          <WorldCanvas world={future ?? b.world} side={side} live />
          <span class={`edge ${side ? 'left' : 'right'}`}>Chiến tuyến</span>
          {future && <span class="vision">Viễn cảnh</span>}
        </div>
        <Stats world={b.world} next={future} />
        {b.species.length > 0 && <Herd species={b.species} world={b.world} side={side} onPick={setFacts} />}
      </section>

      <section class="deed">
        {b.step === 'design' && (
          <>
            <h2>{b.species.length ? 'Một loài mới ra đời' : 'Tạo loài đầu tiên của bạn'}</h2>
            <p class="lead">{b.species.length ? 'Chọn thứ bù được điểm yếu của những loài đang có.' : 'Mỗi bộ phận đều có cái giá của nó. Không có sinh vật hoàn hảo.'}</p>
            <Designer key={b.log.length} world={b.world} others={b.species} side={side} submit="Thổi sự sống" onDone={(d) => go({ t: 'design', ...d })} />
          </>
        )}

        {b.step === 'card' && (
          <>
            <h2>Chọn một quyền năng</h2>
            <p class="lead">Chạm vào thẻ để thấy trước thế giới sẽ ra sao. Hai thẻ còn lại sẽ biến mất.</p>
            <ul class="cards">
              {b.cards.map((id, i) => {
                const c = CARD[id];
                return (
                  <li>
                    <button class={`card k-${c.kind}${pick === i ? ' is-on' : ''}`} aria-pressed={pick === i} onClick={() => { setPick(i); play('tap'); }}>
                      <span class="card-art"><WorldCanvas world={futures[i]} side={side} px={4} /></span>
                      <span class="card-body">
                        <small class="kind">{KIND[c.kind]}</small>
                        <b class="card-name">{c.name}</b>
                        <span class="flavor">{c.text}</span>
                        {c.note && <span class="note">{c.note}</span>}
                        <span class="chips">
                          {(Object.entries(c.stats) as [StatKey, number][]).map(([k, v]) => (
                            <span class={`chip stat-${k}`}>{STAT_NAME[k]} {v > 0 ? `+${v}` : `−${-v}`}</span>
                          ))}
                          {c.species && <span class="chip">Loài mới {b.species.length + 1}/{MAX_SPECIES}</span>}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
            <div class="act-bar">
              <button class="btn main big" disabled={pick < 0} onClick={() => { play('card'); go({ t: 'card', i: pick }); }}>
                {pick < 0 ? 'Chọn một thẻ' : `Giáng ${CARD[b.cards[pick]].name}`}
              </button>
            </div>
          </>
        )}

        {b.step === 'reshape' && (
          <>
            <h2>Nhào nặn lại một loài</h2>
            <div class="pick-row">
              {b.species.map((s, i) => <button class={`btn${shape === i ? ' is-on' : ''}`} aria-pressed={shape === i} onClick={() => setShape(i)}>{s.name}</button>)}
            </div>
            <Designer key={`r${shape}`} world={b.world} others={b.species.filter((_, i) => i !== shape)} start={b.species[shape]} fixedName side={side}
              submit="Nhào nặn" onDone={(d) => go({ t: 'reshape', s: shape, parts: d.parts })} />
          </>
        )}

        {b.step === 'mut' && (
          <>
            <h2>Chọn một đột biến{b.mutsLeft > 1 ? ` (còn ${b.mutsLeft} lần)` : ''}</h2>
            <p class="lead">Môi trường bạn tạo ra đang thay đổi chúng.</p>
            <ul class="cards muts">
              {b.muts.map((o, i) => {
                const m = MUT[o.m];
                const sp = b.species[o.s];
                return (
                  <li>
                    <button class={`card mut${pick === i ? ' is-on' : ''}`} aria-pressed={pick === i} onClick={() => { setPick(i); play('tap'); }}>
                      <span class="mut-art"><Beast sp={{ ...sp, muts: [...sp.muts, o.m] }} zoom={2.5} walk={pick === i} flip={side === 1} /></span>
                      <span class="card-body">
                        <small class="kind">{sp.name}</small>
                        <b class="card-name">{m.name}</b>
                        <span class="flavor">{m.why}.</span>
                        <span class="pro">{m.pro}</span>
                        <span class="con">{m.con}</span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
            <div class="act-bar">
              <button class="btn main big" disabled={pick < 0} onClick={() => { play('evolve'); go({ t: 'mut', i: pick }); }}>
                {pick < 0 ? 'Chọn một đột biến' : 'Để chúng tiến hóa'}
              </button>
            </div>
          </>
        )}

        {b.step === 'done' && (
          <div class="done">
            <h2>Thế giới đã hoàn thành</h2>
            <p class="lead">
              {ready
                ? `Đang chờ ${foeName} xây xong. Chưa ai được nhìn thấy thế giới của ai.`
                : `${ERAS} thời kỳ đã qua. Xem lại các loài lần cuối, rồi báo sẵn sàng.`}
            </p>
            {b.species.map((s) => (
              <details class="done-sp">
                <summary><Beast sp={s} zoom={2} walk flip={side === 1} /><b>{s.name}</b></summary>
                <SpeciesFacts sp={s} />
              </details>
            ))}
            <div class="act-bar">
              <button class="btn main big" disabled={ready} onClick={() => { play('ready'); onReady(); }}>{ready ? 'Đã sẵn sàng' : 'Sẵn sàng'}</button>
              {foeReady && !ready && <p class="note">{foeName} đã xong và đang chờ bạn.</p>}
            </div>
          </div>
        )}
      </section>

      {facts >= 0 && b.species[facts] && <Sheet title={b.species[facts].name} onClose={() => setFacts(-1)}><SpeciesFacts sp={b.species[facts]} /></Sheet>}
    </main>
  );
}
