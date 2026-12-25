/** In diễn biến một trận ngẫu nhiên ra màn hình. Dùng: npx vite-node scripts/story.ts 7 */
import { randomBuild } from './random';
import { Battle, makeArmy } from '../src/sim/battle';
import { tellStory } from '../src/sim/story';
import { PART } from '../src/game/parts';
import { MUT } from '../src/game/mutations';

const seed = Number(process.argv.at(-1)) || 7;
const a = randomBuild(seed, 1);
const b = randomBuild(seed, 2);
const bt = new Battle([makeArmy(a, null), makeArmy(b, null)], seed);
const nm = (s: string) => s.replace(/⟦(\d):(\d)⟧/g, (_, x, y) => `${bt.armies[+x as 0 | 1].species[+y].name}(${x})`);
for (const s of [0, 1] as const) {
  const w = bt.world(s);
  console.log(`BÊN ${s}: nhiệt ${w.heat} nước ${w.water} sống ${w.life} tử khí ${w.death}`);
  bt.armies[s].species.forEach((x, i) => console.log(`  ${x.name} x${bt.armies[s].counts[i]}: ${Object.values(x.parts).map((p) => PART[p].name).join(', ')} | ${x.muts.map((m) => MUT[m].name).join(', ')}`));
}
while (!bt.over) bt.step();
for (const l of bt.log) console.log(`${l.t.toFixed(0).padStart(4)}s ${l.big ? '*' : ' '} ${nm(l.text)}`);
const st = tellStory(bt);
console.log(`\nTHẮNG: ${st.winner} sau ${bt.time().toFixed(0)}s — ${nm(st.headline)}`);
st.reasons.forEach((r) => console.log(' -', nm(r)));
st.turns.forEach((t) => console.log(`  ${t.t}s → ${t.side}: ${nm(t.text)} ${nm(t.why)}`));
