/** Tự chạy nhiều trận ngẫu nhiên để tìm bộ phận, đột biến quá mạnh hoặc quá yếu.
 *  Dùng: npm run balance -- 400 */
import { cpus } from 'node:os';
import { execFile } from 'node:child_process';
import { randomBuild } from './random';
import { Rng, hash } from '../src/game/rng';
import { PART, SLOTS } from '../src/game/parts';
import { MUT } from '../src/game/mutations';
import { CARD } from '../src/game/cards';
import { Battle, makeArmy } from '../src/sim/battle';
import { INSTINCTS, defaultPosts } from '../src/sim/move';
import { derive } from '../src/game/phys';

interface Out { stat: [string, number[]][]; causes: [string, number][]; times: number[]; wins: number[] }

function run(from: number, to: number): Out {
  const stat = new Map<string, number[]>();
  const add = (k: string, win: number, w = 1) => {
    const s = stat.get(k) ?? [0, 0, 0];
    s[0] += win * w; s[1] += w; s[2]++;
    stat.set(k, s);
  };
  const causes = new Map<string, number>();
  const times: number[] = [];
  const wins = [0, 0, 0];
  for (let k = from; k < to; k++) {
    const seed = hash(k, 91);
    const bs = [randomBuild(seed, 1), randomBuild(seed, 2)];
    const armies = bs.map((b, i) => {
      const r = new Rng(hash(seed, i, 5));
      const posts = defaultPosts(b.species.map(derive), b.world).map((p) => ({ ...p, mind: r.pick(INSTINCTS).id }));
      return { a: makeArmy(b, posts), posts };
    });
    const bt = new Battle([armies[0].a, armies[1].a], seed);
    while (!bt.over) bt.step();
    times.push(bt.time());
    wins[bt.winner === -1 ? 2 : bt.winner]++;
    for (const d of bt.deaths) causes.set(d.cause, (causes.get(d.cause) ?? 0) + 1);
    for (const s of [0, 1] as const) {
      const w = bt.winner === -1 ? 0.5 : bt.winner === s ? 1 : 0;
      const b = bs[s];
      const share = 1 / b.species.length;
      b.species.forEach((sp, i) => {
        for (const sl of SLOTS) add(`${sl}:${sp.parts[sl]}`, w, share);
        for (const m of sp.muts) add(`mut:${m}`, w, share);
        add(`mind:${armies[s].posts[i].mind}`, w, share);
      });
      for (const c of b.taken) add(`card:${c}`, w);
      add(`species:${b.species.length}`, w);
      add(`life:${Math.floor(b.world.life / 3) * 3}`, w);
    }
  }
  return { stat: [...stat], causes: [...causes], times, wins };
}

const args = process.argv.filter((a) => /^\d+$/.test(a)).map(Number);
if (args.length === 2) {
  // Tiến trình con: chạy một khúc rồi trả kết quả.
  process.stdout.write('@@' + JSON.stringify(run(args[0], args[1])));
  process.exit(0);
}
const n = args[0] ?? 300;
const cores = Math.max(1, cpus().length);
const t0 = Date.now();
const outs = await Promise.all(
  Array.from({ length: cores }, (_, i) => new Promise<Out>((ok, bad) => {
    const from = Math.floor((n * i) / cores);
    const to = Math.floor((n * (i + 1)) / cores);
    execFile('npx', ['vite-node', 'scripts/balance.ts', String(from), String(to)], { maxBuffer: 1 << 26 }, (e, so) =>
      e ? bad(e) : ok(JSON.parse(so.slice(so.indexOf('@@') + 2))));
  })),
);
const stat = new Map<string, number[]>();
const causes = new Map<string, number>();
const times = outs.flatMap((o) => o.times);
const wins = [0, 0, 0];
for (const o of outs) {
  o.wins.forEach((v, i) => (wins[i] += v));
  for (const [k, v] of o.causes) causes.set(k, (causes.get(k) ?? 0) + v);
  for (const [k, v] of o.stat) { const s = stat.get(k) ?? [0, 0, 0]; v.forEach((x, i) => (s[i] += x)); stat.set(k, s); }
}
const nm = (k: string) => {
  const id = k.slice(k.indexOf(':') + 1);
  return PART[id]?.name ?? MUT[id]?.name ?? CARD[id]?.name ?? id;
};
times.sort((a, b) => a - b);
console.log(`${n} trận trong ${Date.now() - t0}ms. Thắng trái/phải/hòa: ${wins.join('/')}`);
console.log(`Thời lượng (giây): 10%=${times[(n * 0.1) | 0].toFixed(0)} 50%=${times[(n * 0.5) | 0].toFixed(0)} 90%=${times[(n * 0.9) | 0].toFixed(0)}`);
const tot = [...causes.values()].reduce((a, b) => a + b, 0);
console.log('Nguyên nhân chết:', [...causes].sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${((v / tot) * 100).toFixed(1)}%`).join(', '));
for (const g of ['body', 'head', 'legs', 'weapon', 'special', 'mut', 'mind', 'species', 'life', 'card']) {
  const rows = [...stat].filter(([k]) => k.startsWith(g + ':')).map(([k, v]) => ({ k, r: v[0] / v[1], n: v[2] })).sort((a, b) => b.r - a.r);
  console.log(`\n[${g}]`);
  console.log(rows.map((x) => `${(x.r * 100).toFixed(0).padStart(3)}% (${x.n}) ${nm(x.k)}`).join('\n'));
}
