import { describe, expect, test } from 'vitest';
import { readFileSync } from 'node:fs';
import { randomBuild } from '../scripts/random';
import { ERAS, MAX_SPECIES, act, autoFinish, replay, startBuild } from '../src/game/build';
import { hash } from '../src/game/rng';
import { Battle, HARD_END, makeArmy } from '../src/sim/battle';
import { tellStory } from '../src/sim/story';

const fight = (seed: number) => {
  const b = new Battle([makeArmy(randomBuild(seed, 1), null), makeArmy(randomBuild(seed, 2), null)], seed);
  while (!b.over) b.step();
  return b;
};
const print = (b: Battle) => JSON.stringify([b.tick, b.winner, b.deaths, b.log, b.units.map((u) => [u.x, u.y, u.blood]), hash(...b.tile)]);

describe('xây thế giới', () => {
  test('phát lại chuỗi lựa chọn luôn ra đúng thế giới đó', () => {
    for (let s = 1; s < 12; s++) for (const who of [1, 2]) {
      const a = randomBuild(s, who);
      const b = replay(s, who, JSON.parse(JSON.stringify(a.log)));
      expect(b.species).toEqual(a.species);
      expect([...b.world.grid]).toEqual([...a.world.grid]);
      expect(b.step).toBe('done');
    }
  });
  test('đủ 12 thời kỳ, không quá 4 loài, mỗi lượt có 3 thẻ khác nhau', () => {
    for (let s = 20; s < 40; s++) {
      let b = startBuild(s);
      let cards = 0;
      let first = true;
      while (b.step !== 'done') {
        if (b.step === 'card') { expect(new Set(b.cards).size).toBe(3); cards++; b = act(b, { t: 'card', i: cards % 3 }); }
        else if (b.step === 'mut') { expect(b.muts.length).toBeGreaterThan(0); b = act(b, { t: 'mut', i: 0 }); }
        else if (b.step === 'design') { expect(first || b.species.length > 0).toBe(true); first = false; b = act(b, { t: 'design', name: 'x', color: 1, parts: { body: 'b_fur', head: 'h_eye', legs: 'l_run', weapon: 'w_fang', special: 's_regen' } }); }
        else b = act(b, { t: 'reshape', s: 0, parts: b.species[0].parts });
        expect(b.species.length).toBeLessThanOrEqual(MAX_SPECIES);
      }
      expect(cards).toBe(ERAS);
    }
  });
  test('hai người được chia cùng thẻ nhưng đất đai khác nhau', () => {
    const d = { t: 'design', name: 'x', color: 1, parts: { body: 'b_fur', head: 'h_eye', legs: 'l_run', weapon: 'w_fang', special: 's_regen' } } as const;
    const a = act(startBuild(5, 1), d);
    const b = act(startBuild(5, 2), d);
    expect(a.cards).toEqual(b.cards);
    expect([...a.world.grid]).not.toEqual([...b.world.grid]);
  });
  test('dữ liệu rác hoặc gian lận không làm hỏng game', () => {
    for (const junk of [null, 'x', [{}], [{ t: 'card', i: 99 }], [{ t: 'design', parts: { body: 'b_stone', head: 'h_eye', legs: 'l_run', weapon: 'w_fang', special: 's_wing' } }], [{ t: 'mut', i: -1 }, null, 3]]) {
      const b = autoFinish(replay(3, 1, junk));
      expect(b.step).toBe('done');
      expect(b.species.length).toBeGreaterThan(0);
      expect(() => makeArmy(b, [{ x: 1e9, y: -4, mind: 'hack' }])).not.toThrow();
    }
  });
});

describe('trận chiến', () => {
  test('cùng dữ liệu thì mọi máy ra cùng kết quả', () => {
    for (const s of [3, 8, 21, 77]) expect(print(fight(s))).toBe(print(fight(s)));
  });
  test('không dùng phép tính có thể khác nhau giữa các trình duyệt', () => {
    for (const f of ['battle', 'rules', 'move']) {
      const src = readFileSync(`src/sim/${f}.ts`, 'utf8').replace(/\/\/.*$/gm, '');
      expect(src).not.toMatch(/Math\.(random|sin|cos|tan|pow|exp|log|hypot|atan)|Date\.|performance/);
    }
  });
  test('trận nào cũng kết thúc và giải thích được', () => {
    for (let s = 100; s < 124; s++) {
      const b = fight(s);
      expect(b.time()).toBeLessThanOrEqual(HARD_END + 1);
      const st = tellStory(b);
      expect(st.headline.length).toBeGreaterThan(10);
      if (b.winner !== -1) expect(st.reasons.length).toBeGreaterThan(0);
      for (const t of [st.headline, ...st.reasons, ...st.turns.map((x) => x.text + x.why), ...b.log.map((l) => l.text)]) expect(t).not.toMatch(/undefined|NaN|null/);
    }
  }, 40_000);
});
