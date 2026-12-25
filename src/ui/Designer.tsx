import { useMemo, useState } from 'preact/hooks';
import { play } from '../audio';
import { HIDES } from '../gfx/palette';
import { ALL_PARTS, PART, Parts, SLOTS, SLOT_NAME, Slot, conflict } from '../game/parts';
import { randomDesign } from '../game/build';
import { Rng } from '../game/rng';
import { Species, headcount } from '../game/phys';
import type { World } from '../game/terrain';
import { Beast } from './common';

/** Bàn lắp ghép sinh vật. */
export function Designer({ world, others, start, fixedName, side, submit, onDone }: {
  world: World;
  /** Các loài khác đang chia thức ăn với loài này. */
  others: Species[];
  start?: Species;
  fixedName?: boolean;
  side: 0 | 1;
  submit: string;
  onDone: (d: { name: string; color: number; parts: Parts }) => void;
}) {
  const [d, setD] = useState(() => start ? { name: start.name, color: start.color, parts: start.parts } : randomDesign(new Rng((Math.random() * 1e9) | 0)));
  const [slot, setSlot] = useState<Slot>('body');
  const sp: Species = { ...d, muts: start?.muts ?? [] };
  const bad = conflict(d.parts);
  const count = useMemo(() => headcount(world, [...others, sp]).at(-1)!, [JSON.stringify(d.parts), others, world]);

  return (
    <div class="designer">
      <div class="d-stage">
        <div class="d-pic"><Beast sp={sp} zoom={4} walk flip={side === 1} label="Sinh vật đang tạo" /></div>
        <p class="d-count"><span class="num">{count}</span> con trong bầy</p>
        <p class="d-hint">Càng nhiều bộ phận tốn thức ăn thì bầy càng ít con.</p>
      </div>
      <div class="d-work">
        <div class="tabs" role="tablist">
          {SLOTS.map((s) => (
            <button role="tab" aria-selected={slot === s} class={slot === s ? 'is-on' : ''} onClick={() => { setSlot(s); play('tap'); }}>
              <small>{SLOT_NAME[s]}</small>
              <span>{PART[d.parts[s]].name.replace(/^Thân /, '')}</span>
            </button>
          ))}
        </div>
        <ul class="parts">
          {ALL_PARTS[slot].map((p) => {
            const parts = { ...d.parts, [slot]: p.id };
            const why = conflict(parts);
            return (
              <li>
                <button class={`part${d.parts[slot] === p.id ? ' is-on' : ''}`} aria-pressed={d.parts[slot] === p.id}
                  onClick={() => { setD({ ...d, parts }); play('tap'); }}>
                  <b>{p.name}</b>
                  <span class="pro">{p.pro}</span>
                  <span class="con">{p.con}</span>
                  {why && <span class="con">{why}</span>}
                </button>
              </li>
            );
          })}
        </ul>
      </div>
      <div class="d-foot">
        {!fixedName && (
          <label class="field">
            <span>Tên loài</span>
            <input value={d.name} maxLength={18} onInput={(e) => setD({ ...d, name: e.currentTarget.value })} />
          </label>
        )}
        {!fixedName && (
          <fieldset class="swatches">
            <legend>Màu</legend>
            {HIDES.map((h, i) => (
              <button type="button" class={d.color === i ? 'is-on' : ''} style={{ background: h.r[3] }} aria-label={h.name} title={h.name} aria-pressed={d.color === i}
                onClick={() => setD({ ...d, color: i })} />
            ))}
          </fieldset>
        )}
        <div class="row">
          <button class="btn" onClick={() => { const r = randomDesign(new Rng((Math.random() * 1e9) | 0)); setD(fixedName ? { ...d, parts: r.parts } : r); play('tap'); }}>Ngẫu nhiên</button>
          <button class="btn main" disabled={!!bad} onClick={() => { play('create'); onDone(d); }}>{submit}</button>
        </div>
        {bad && <p class="con" role="alert">{bad}</p>}
      </div>
    </div>
  );
}
