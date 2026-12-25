import type { Attack, Hide } from '../game/parts';
import type { Phys } from '../game/phys';

export const ATTACK_NAME: Record<Attack, string> = {
  bite: 'Nanh', slash: 'Vuốt', gore: 'Sừng', crush: 'Đuôi chùy', sting: 'Đuôi độc',
  fire: 'Lửa', acid: 'Axit', shock: 'Tia điện', grip: 'Xúc tu', frost: 'Hơi băng',
};

/** Câu hỏi thứ hai của mọi đòn đánh: có xuyên được không?
 *  0 là bị chặn đứng, 1 là xuyên trọn, trên 1 là đánh trúng điểm yếu. */
const DEPTH: Record<Attack, Record<Hide, number>> = {
  bite: { bare: 1, fur: 1, scale: 0.5, bone: 0, stone: 0, slime: 1, chitin: 0.9 },
  slash: { bare: 1, fur: 0.6, scale: 0.3, bone: 0, stone: 0, slime: 1.25, chitin: 0.7 },
  gore: { bare: 1, fur: 1, scale: 0.9, bone: 0.45, stone: 0, slime: 0.9, chitin: 1 },
  crush: { bare: 1, fur: 1, scale: 1, bone: 0.3, stone: 0.15, slime: 0.25, chitin: 1.4 },
  sting: { bare: 1, fur: 1, scale: 0.6, bone: 0, stone: 0, slime: 1, chitin: 0.7 },
  fire: { bare: 1, fur: 1.3, scale: 0.6, bone: 0.6, stone: 0.35, slime: 0.4, chitin: 1.25 },
  acid: { bare: 1, fur: 0.9, scale: 0.8, bone: 0.5, stone: 0.3, slime: 0.7, chitin: 0.2 },
  shock: { bare: 1, fur: 0.8, scale: 0.9, bone: 0.7, stone: 0, slime: 1.5, chitin: 1 },
  grip: { bare: 1, fur: 1, scale: 0.9, bone: 0.35, stone: 0, slime: 0, chitin: 1 },
  frost: { bare: 1, fur: 0, scale: 1.4, bone: 0.7, stone: 0.4, slime: 1.3, chitin: 1 },
};

/** Đòn nào làm nứt vỏ, mỗi cú nứt bao nhiêu. */
const CRACK: Partial<Record<Attack, number>> = { crush: 1, acid: 0.7, frost: 0.2 };

const WHY: Partial<Record<`${Attack}:${Hide}`, string>> = {
  'bite:bone': 'nanh chỉ trượt trên giáp xương',
  'bite:stone': 'nanh mẻ trên vỏ đá',
  'bite:scale': 'vảy cản bớt cú cắn',
  'slash:scale': 'vuốt chỉ làm trầy lớp vảy',
  'slash:bone': 'vuốt không cào thủng giáp xương',
  'slash:stone': 'vuốt cào lên đá tóe lửa rồi thôi',
  'slash:slime': 'vuốt rạch toạc lớp da nhầy',
  'gore:stone': 'sừng không có đà nên bật khỏi vỏ đá',
  'gore:bone': 'sừng lách được vào kẽ giáp xương',
  'crush:slime': 'da nhầy nuốt gần hết lực đập',
  'crush:chitin': 'một cú chùy nghiền nát vỏ côn trùng',
  'crush:bone': 'đuôi chùy đập nứt giáp xương',
  'crush:stone': 'đuôi chùy đập nứt vỏ đá',
  'sting:bone': 'ngòi độc gãy trên giáp xương',
  'sting:stone': 'ngòi độc không chích thủng vỏ đá',
  'fire:fur': 'lông dày bén lửa như đuốc',
  'fire:chitin': 'lửa quét qua, vỏ côn trùng nổ lách tách',
  'fire:slime': 'da nhầy ướt nên lửa tắt gần hết',
  'fire:stone': 'vỏ đá trơ trước lửa',
  'acid:chitin': 'vỏ côn trùng trơ với axit',
  'acid:stone': 'axit ăn mòn dần vỏ đá',
  'acid:bone': 'axit ăn mòn giáp xương',
  'shock:stone': 'vỏ đá cách điện hoàn toàn',
  'shock:slime': 'da nhầy ướt dẫn điện khắp người',
  'grip:slime': 'xúc tu trượt khỏi lớp da nhầy',
  'grip:stone': 'xúc tu không siết nổi vỏ đá',
  'grip:bone': 'giáp xương chống lại vòng siết',
  'frost:fur': 'lông dày giữ ấm, hơi băng không thấm',
  'frost:scale': 'máu lạnh gặp hơi băng thì đông cứng',
  'frost:slime': 'da nhầy hóa thành băng',
};

export interface Blow {
  depth: number;
  crack: number;
  why: string;
}

/** armour: 0 nguyên vẹn, 1 đã nứt, 2 đã vỡ. */
export function strike(a: Phys, d: Phys, armour: 0 | 1 | 2, charge = false, belly = false): Blow {
  const hide: Hide = belly || (armour === 2 && d.shell > 0) ? 'bare' : d.hide;
  let depth = DEPTH[a.attack][hide];
  let crack = d.shell > 0 && !belly ? (CRACK[a.attack] ?? 0) : 0;
  let why = WHY[`${a.attack}:${hide}`] ?? '';
  if (a.attack === 'gore' && charge) {
    if (hide === 'bone') { depth = 1; crack = 0.8; why = 'cú húc lấy đà đâm xuyên giáp xương'; }
    if (hide === 'stone') { depth = 0.35; crack = 1; why = 'cú húc lấy đà làm nứt vỏ đá'; }
  }
  if (armour === 1 && !belly) depth = Math.max(depth, Math.min(1, depth + 0.35));
  if (a.pierce && depth < 1 && a.attack !== 'crush') depth = Math.min(1, depth + 0.35);
  if (d.callus && (a.attack === 'bite' || a.attack === 'slash' || a.attack === 'sting')) depth *= 0.55;
  if (d.slick && a.attack === 'grip') { depth = 0; why = WHY['grip:slime']!; }
  if (d.frostproof && a.attack === 'frost') { depth = 0; if (hide !== 'fur') why = 'máu chống đông làm hơi băng vô hại'; }
  if (d.fireproof && a.attack === 'fire') { depth *= 0.3; why = 'da chịu lửa nên chỉ sém nhẹ'; }
  if (d.undead && a.attack === 'sting') { depth *= 0.4; why = 'xác sống không sợ nọc độc'; }
  if (belly) why = 'bụng mềm phơi ra, không còn gì che chắn';
  else if (armour === 2 && d.shell > 0) why = 'lớp vỏ đã vỡ, da thịt lộ ra';
  return { depth, crack, why };
}

export type Verdict = 'strong' | 'ok' | 'weak' | 'none';

/** Dùng cho bảng so sánh trước trận: một loài có làm gì được loài kia không. */
export function matchup(a: Phys, d: Phys): { v: Verdict; text: string } {
  const melee = a.reach < 2;
  if (d.fly && !a.fly && melee)
    return { v: 'weak', text: 'Chỉ với tới khi nó sà xuống đánh hoặc kiệt sức phải đáp.' };
  const s = strike(a, d, 0);
  const c = a.attack === 'gore' ? strike(a, d, 0, true) : s;
  const why = (s.why || '').replace(/^./, (x) => x.toUpperCase());
  if (s.depth <= 0.05 && c.crack >= 0.7)
    return { v: 'weak', text: 'Chỉ gây hại khi lấy đủ đà để húc nứt vỏ.' };
  if (s.depth <= 0.05) return { v: 'none', text: why ? `${why}.` : 'Đòn đánh vô hại.' };
  if (s.crack >= 0.7) return { v: 'ok', text: `${why}, vài đòn là vỡ.` };
  if (s.depth < 0.45) return { v: 'weak', text: why ? `${why}.` : 'Chỉ gây vết thương nông.' };
  if (s.depth > 1.1) return { v: 'strong', text: `${why}.` };
  return { v: 'ok', text: why ? `${why}.` : 'Đòn đánh xuyên được, gây thương tích thật.' };
}
