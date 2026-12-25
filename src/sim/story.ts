import type { Attack } from '../game/parts';
import { HIDE_NAME } from '../game/parts';
import { Battle, Cause, Death, Mark, O } from './battle';
import { ATTACK_NAME, strike } from './rules';

export interface Turn { t: number; side: 0 | 1; text: string; why: string; swing: number }
export interface Story {
  winner: 0 | 1 | -1;
  /** Câu trả lời ngắn nhất cho "vì sao". */
  headline: string;
  reasons: string[];
  turns: Turn[];
  lines: { side: 0 | 1; sp: number; had: number; left: number; kills: number; blows: number; useless: number }[];
}

const ref = (side: number, sp: number) => `⟦${side}:${sp}⟧`;

function killText(c: Cause, how: Attack, by: string): string {
  switch (c) {
    case 'bleed': return `mất máu vì vết ${how === 'gore' ? 'đâm' : how === 'slash' ? 'cào' : 'cắn'} của ${by}`;
    case 'poison': return by ? `trúng độc của ${by}` : 'ngấm độc từ đầm lầy';
    case 'cloud': return `hít phải khói độc của ${by}`;
    case 'burn': return by ? `cháy trong lửa của ${by}` : 'cháy trong đám cháy rừng';
    case 'fire': return `bị ${by} thiêu sống`;
    case 'drown': return 'chết đuối';
    case 'dry': return 'ngạt vì ở trên cạn quá lâu';
    case 'lava': return 'rơi vào dung nham';
    case 'heat': return 'gục vì quá nóng';
    case 'cold': return 'chết cóng';
    case 'void': return 'rơi khỏi rìa thế giới';
    case 'spike': return `tự đâm vào gai của ${by}`;
    case 'fall': return 'rơi từ trên trời xuống';
    case 'end': return 'kiệt quệ khi không khí cạn dần';
    case 'grip': return `bị ${by} siết nghẹt thở`;
    case 'crush': return `bị ${by} đập nát`;
    case 'gore': return `bị ${by} húc thủng`;
    case 'bite': return `bị ${by} cắn chết`;
    case 'slash': return `bị ${by} xé xác`;
    case 'sting': return `bị ${by} chích chết`;
    case 'acid': return `bị axit của ${by} ăn mòn`;
    case 'shock': return `bị ${by} giật chết`;
    case 'frost': return `bị ${by} làm đông cứng`;
    default: return 'gục ngã';
  }
}

const FLAG_WHY: Partial<Record<Mark, string>> = {
  flip: 'bị lật ngửa nên bụng mềm phơi ra',
  held: 'bị quấn chặt không cựa được',
  frozen: 'đang đông cứng',
  mud: 'đang lún trong bùn',
  wing: 'đã gãy cánh, không bay được nữa',
  ambush: 'bị đánh úp trước khi kịp nhìn thấy',
  blind: 'đã bị cào mù mắt',
  fog: 'không nhìn thấy gì trong sương mù',
  crack: 'lớp vỏ đã vỡ',
  wet: 'rơi xuống nước mà không biết bơi',
  alien: 'kiệt quệ vì khí hậu xứ lạ',
  panic: 'đang hoảng loạn bỏ chạy',
  tired: 'đã kiệt sức',
};
const ORDER: Mark[] = ['flip', 'held', 'frozen', 'wet', 'mud', 'wing', 'ambush', 'blind', 'fog', 'crack', 'alien', 'panic', 'tired'];

const ORIGIN_WHY: Record<number, string> = {
  [O.melt]: 'vũng bùn này vốn là tuyết, bị hơi nóng làm tan',
  [O.thaw]: 'chỗ đó từng là mặt băng trước khi tan chảy',
  [O.flood]: 'nước lũ đã tràn tới đây',
  [O.lava]: 'dung nham đã tràn tới đây',
  [O.dried]: 'chỗ đó từng là hồ nước trước khi bốc hơi',
};

/** Trạng thái chỉ được coi là lý do khi nó thật sự liên quan tới cách chết. */
function fits(c: Cause, f: Mark): boolean {
  if (c === 'frost' && f === 'frozen') return false;
  if (c === 'grip' && f === 'held') return false;
  if (c === 'drown') return f === 'held' || f === 'panic';
  if (['heat', 'cold', 'end', 'dry'].includes(c)) return false;
  if (['lava', 'void', 'fall'].includes(c)) return f === 'held' || f === 'panic' || f === 'tired' || f === 'wing';
  if (['poison', 'cloud', 'burn'].includes(c)) return f === 'held' || f === 'ambush' || f === 'mud' || f === 'fog' || f === 'panic';
  return true;
}

function group(ds: Death[]): { n: number; d: Death; flag: Mark | null; origin: number }[] {
  const m = new Map<string, Death[]>();
  for (const d of ds) {
    const k = `${d.sp}|${d.cause === 'burn' ? 'fire' : d.cause}|${d.by ? d.by.sp : 'x'}`;
    m.set(k, [...(m.get(k) ?? []), d]);
  }
  return [...m.values()].map((xs) => {
    let flag: Mark | null = null;
    for (const f of ORDER) if (fits(xs[0].cause, f) && xs.filter((x) => x.flags.includes(f)).length >= Math.max(1, xs.length * 0.4)) { flag = f; break; }
    const os = xs.map((x) => x.origin).filter((o) => ORIGIN_WHY[o]);
    const origin = os.length >= xs.length * 0.4 ? os[0] : 0;
    return { n: xs.length, d: xs[0], flag, origin };
  }).sort((a, b) => b.n - a.n);
}

const cap = (s: string) => s.replace(/^./, (c) => c.toUpperCase());
const low = (s: string) => s.replace(/^./, (c) => c.toLowerCase());

/** Vì sao vũ khí của a làm gì được, hoặc không làm gì được, lớp da của d. Luôn có câu trả lời. */
function clash(b: Battle, as: 0 | 1, ai: number, di: number): { bites: boolean; why: string } {
  const a = b.armies[as].phys[ai];
  const d = b.armies[1 - as].phys[di];
  const k = strike(a, d, 0, a.attack === 'gore' && !a.legless);
  const h = HIDE_NAME[d.hide];
  const w = low(ATTACK_NAME[a.attack]);
  if (k.why) return { bites: k.depth > 0.6 || k.crack >= 0.7, why: k.why };
  if (k.depth <= 0.35) return { bites: false, why: `${h} cản gần hết ${w}` };
  return { bites: true, why: `${h} không cản được ${w}` };
}

export function tellStory(b: Battle): Story {
  const F = b.force;
  const adv = F.map(([x, y]) => x - y);
  const turns: Turn[] = [];
  // Tìm những quãng mà cán cân lệch mạnh nhất.
  const win = Math.max(8, Math.min(16, Math.round(F.length / 9)));
  const cand: { a: number; z: number; d: number }[] = [];
  for (let a = 0; a + 1 < F.length; a += 2) {
    const z = Math.min(F.length - 1, a + win);
    cand.push({ a, z, d: adv[z] - adv[a] });
  }
  cand.sort((p, q) => Math.abs(q.d) - Math.abs(p.d));
  const used: { a: number; z: number }[] = [];
  const told = new Set<string>();
  for (const c of cand) {
    if (turns.length >= 5 || Math.abs(c.d) < 0.05) break;
    if (used.some((u) => c.a < u.z && c.z > u.a)) continue;
    const loser = (c.d > 0 ? 1 : 0) as 0 | 1;
    const ds = b.deaths.filter((d) => d.side === loser && d.t >= c.a - 1 && d.t <= c.z + 1);
    const g = group(ds)[0];
    if (!g) continue;
    used.push(c);
    const by = g.d.by ? ref(g.d.by.side, g.d.by.sp) : '';
    const own = g.d.by && g.d.by.side === loser;
    const text = `${g.n} con ${ref(loser, g.d.sp)} ${killText(g.d.cause, g.d.how, by)}${own ? ', tức là chính quân nhà' : ''}.`;
    // Gom mọi lý do có thể, rồi chọn lý do mạnh nhất chưa được nói tới.
    const cands: string[] = [];
    if (g.flag) {
      let w = FLAG_WHY[g.flag]!;
      if (g.origin && (g.flag === 'mud' || g.flag === 'wet')) w += `; ${ORIGIN_WHY[g.origin]}`;
      cands.push(w);
    }
    if (g.origin && (g.d.cause === 'drown' || g.d.cause === 'lava')) cands.push(ORIGIN_WHY[g.origin]);
    const heat = [b.world(0).heat, b.world(1).heat];
    if (g.d.cause === 'cold') cands.push(heat[loser] - heat[1 - loser] >= 3 ? `quê chúng có nhiệt ${heat[loser]}, còn bên kia chỉ ${heat[1 - loser]}` : 'chúng ở quá lâu trên băng tuyết');
    if (g.d.cause === 'heat') cands.push(heat[1 - loser] - heat[loser] >= 3 ? `quê chúng có nhiệt ${heat[loser]}, còn bên kia tới ${heat[1 - loser]}` : 'chúng ở quá lâu cạnh lửa và dung nham');
    if (g.d.cause === 'lava') cands.push('chúng bị dồn vào mép dung nham trong lúc giao tranh');
    if (g.d.cause === 'end') cands.push('không bên nào dứt điểm được bên nào, nên trận kéo tới lúc không khí cạn');
    if (g.d.cause === 'void') cands.push('đất dưới chân sụp nhanh hơn chúng chạy');
    if (g.d.cause === 'dry') cands.push('chúng chỉ thở được dưới nước');
    if (g.d.cause === 'burn' && !g.d.by) cands.push('lửa lan theo cỏ cây tới chỗ chúng đứng');
    const venom = g.d.by && (g.d.cause === 'cloud' || (g.d.cause === 'poison' && b.armies[g.d.by.side].phys[g.d.by.sp].attack !== 'sting'));
    if (venom) cands.push(g.d.cause === 'cloud' ? 'giết nó ở cự ly gần thì phải hít khói độc của nó' : 'cắn vào nó là nuốt phải máu độc');
    if (g.d.by && !own && !venom) {
      const back = b.hits[loser][g.d.sp][g.d.by.sp];
      const c2 = clash(b, loser, g.d.sp, g.d.by.sp);
      const c1 = clash(b, (1 - loser) as 0 | 1, g.d.by.sp, g.d.sp);
      if (back[0] >= 6 && back[1] / back[0] > 0.5 && !c2.bites) cands.push(`chúng đánh trả vô ích, vì ${c2.why}`);
      if (c1.bites) cands.push(c1.why);
      const r = b.armies[1 - loser].phys[g.d.by.sp];
      if (r.fly && !b.armies[loser].phys[g.d.sp].fly && b.armies[loser].phys[g.d.sp].reach < 2) cands.push(`${by} đánh từ trên trời nên chúng khó với tới`);
      else if (r.reach > 2 && b.armies[loser].phys[g.d.sp].reach < 2) cands.push(`${by} đánh từ xa, chúng chưa kịp áp sát`);
    }
    const alive = (sd: number) => b.armies[sd].counts.reduce((p, q) => p + q, 0) - b.deaths.filter((d) => d.side === sd && d.t < c.a).length;
    const [na, nz] = [alive(loser), alive(1 - loser)];
    if (nz > na * 1.3 && na > 0) cands.push(`lúc đó bên này chỉ còn ${na} con đấu với ${nz}`);
    const why = cands.find((x) => !told.has(x)) ?? cands[0];
    if (why) told.add(why);
    turns.push({ t: Math.max(1, Math.round(g.d.t)), side: (1 - loser) as 0 | 1, text, why: why ? `${cap(why)}.` : '', swing: Math.abs(c.d) });
  }
  turns.sort((p, q) => p.t - q.t);

  // Tổng kết từng loài.
  const lines: Story['lines'] = [];
  for (const s of [0, 1] as const)
    b.armies[s].species.forEach((_, sp) => {
      const h = b.hits[s][sp];
      lines.push({
        side: s, sp, had: b.armies[s].counts[sp], left: b.alive(s, sp),
        kills: b.deaths.filter((d) => d.by && d.by.side === s && d.by.sp === sp && d.side !== s).length,
        blows: h.reduce((a, x) => a + x[0], 0), useless: h.reduce((a, x) => a + x[1], 0),
      });
    });

  const reasons: string[] = [];
  let headline = 'Cả hai thế giới cùng diệt vong trong một khoảnh khắc.';
  if (b.winner !== -1) {
    const w = b.winner;
    const l = (1 - w) as 0 | 1;
    const lost = b.deaths.filter((d) => d.side === l);
    const g = group(lost);
    const top = g[0];
    const cut = lost.length || 1;
    // Đòn nào của bên thua đánh vào đâu cũng vô ích?
    let worst: { sp: number; d: number; n: number } | null = null as { sp: number; d: number; n: number } | null;
    b.hits[l].forEach((row, sp) => row.forEach((x, d) => {
      if (x[0] >= 12 && x[1] / x[0] > 0.5 && (!worst || x[1] > worst.n)) worst = { sp, d, n: x[1] };
    }));
    const killers = lines.filter((x) => x.side === w && x.kills > 0).sort((p, q) => q.kills - p.kills);
    const k = killers[0];
    const prey = k ? b.hits[w][k.sp].map((x, d) => ({ d, dmg: x[2] })).sort((p, q) => q.dmg - p.dmg)[0].d : 0;

    // Câu kết luận phải trả lời "vì sao", không chỉ "ai giết ai".
    if (worst && k && worst.d === k.sp) {
      const c = clash(b, w, k.sp, worst.sp);
      headline = `${ref(l, worst.sp)} không làm gì được ${ref(w, k.sp)} vì ${clash(b, l, worst.sp, k.sp).why}${c.bites ? `. Chiều ngược lại thì khác: ${c.why}` : ''}.`;
    } else if (top) {
      const by = top.d.by ? ref(top.d.by.side, top.d.by.sp) : '';
      const toxic = top.d.cause === 'cloud' || (top.d.cause === 'poison' && top.d.by && b.armies[top.d.by.side].phys[top.d.by.sp].attack !== 'sting');
      const c = top.d.by && top.d.by.side === w && !toxic ? clash(b, w, top.d.by.sp, top.d.sp) : null;
      headline = `${ref(l, top.d.sp)} ${killText(top.d.cause, top.d.how, by)}${top.flag ? ` khi ${FLAG_WHY[top.flag]}` : c?.bites ? `: ${c.why}` : ''}.`;
    }
    if (worst) {
      reasons.push(`${worst.n} đòn của ${ref(l, worst.sp)} đánh vào ${ref(w, worst.d)} hoàn toàn vô hại: ${clash(b, l, worst.sp, worst.d).why}.`);
    }
    if (k) {
      const c = clash(b, w, k.sp, prey);
      reasons.push(`${ref(w, k.sp)} hạ ${k.kills} trong ${cut} con của bên thua${c.bites && !headline.includes(c.why) ? `, nhiều nhất là ${ref(l, prey)}: ${c.why}` : ''}.`);
      if (k.had >= 3 && k.left / k.had >= 0.7) reasons.push(`${ref(w, k.sp)} gần như không hề hấn gì, còn ${k.left} trên ${k.had} con.`);
    }
    // Vào trận lệch nhau thì bị đánh lẻ từng nhóm.
    if (b.armies[l].species.length > 1) {
      const js = b.armies[l].species.map((_, sp) => ({ sp, t: b.joined[l][sp] ?? b.time() })).sort((p, q) => p.t - q.t);
      const late = js[js.length - 1];
      if (late.t - js[0].t >= 25) reasons.push(`${ref(l, late.sp)} vào trận sau ${ref(l, js[0].sp)} tới ${Math.round(late.t - js[0].t)} giây, nên bên thua bị đánh lẻ từng nhóm.`);
    }
    // Lý do 3: môi trường.
    const cnt = (f: Mark) => lost.filter((d) => d.flags.includes(f)).length;
    const envs: [number, string][] = [
      [cnt('mud'), 'chết khi đang lún trong bùn'],
      [cnt('fog'), 'chết khi sương mù che mất kẻ địch'],
      [cnt('alien'), 'chết khi đã kiệt quệ vì khí hậu xứ lạ'],
      [cnt('ambush'), 'chết ngay sau khi bị đánh úp'],
      [cnt('flip'), 'chết khi bị lật ngửa'],
      [cnt('tired'), 'chết khi đã kiệt sức'],
      [lost.filter((d) => d.cause === 'burn' && !d.by).length, 'chết trong đám cháy rừng'],
      [lost.filter((d) => d.cause === 'drown').length, 'chết đuối'],
      [lost.filter((d) => d.by && d.by.side === l).length, 'chết vì chính quân nhà'],
    ];
    envs.sort((p, q) => q[0] - p[0]);
    if (envs[0][0] >= Math.max(2, cut * 0.2)) reasons.push(`${envs[0][0]} trong ${cut} con của bên thua ${envs[0][1]}.`);
    const wn = b.armies[w].counts.reduce((p, q) => p + q, 0);
    const ln = b.armies[l].counts.reduce((p, q) => p + q, 0);
    if (wn >= ln * 1.5) reasons.push(`Bên thắng đông hơn hẳn: ${wn} con đấu với ${ln} con.`);
    else if (ln >= wn * 1.5) reasons.push(`Bên thua đông hơn (${ln} đấu với ${wn}), nhưng số lượng không bù được cách đánh.`);
  }
  return { winner: b.winner, headline, reasons, turns, lines };
}
