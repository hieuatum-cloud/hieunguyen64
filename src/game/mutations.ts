import type { Phys } from './phys';
import type { Parts } from './parts';
import type { World } from './terrain';

export interface Mutation {
  id: string;
  name: string;
  pro: string;
  con: string;
  /** Vì sao môi trường này sinh ra đột biến này. */
  why: string;
  /** Độ hợp với thế giới: 0 là không xuất hiện. */
  fit: (w: World) => number;
  ok?: (p: Parts, has: string[]) => boolean;
  apply: (p: Phys, parts: Parts) => void;
}

const above = (v: number, from: number) => (v >= from ? 1 + (v - from) * 0.5 : 0);
const below = (v: number, from: number) => (v <= from ? 1 + (from - v) * 0.5 : 0);
const melee = (p: Parts) => ['w_fang', 'w_claw', 'w_horn', 'w_mace', 'w_sting', 'w_grip'].includes(p.weapon);
const ranged = (p: Parts) => ['w_fire', 'w_acid', 'w_volt', 'w_frost'].includes(p.weapon);
const soft = (p: Parts) => ['b_fur', 'b_slime', 'b_scale'].includes(p.body);

export const MUTATIONS: Mutation[] = [
  // Nóng
  {
    id: 'm_fireskin', name: 'Da chịu lửa', why: 'Sống cạnh dung nham quá lâu',
    pro: 'Không bắt cháy, bị phun lửa chỉ sém nhẹ.', con: 'Dễ bị lạnh cóng hơn.',
    fit: (w) => above(w.heat, 6), apply: (p) => { p.fireproof = true; p.flammable = 0; p.tolHigh += 2.5; p.tolLow -= 0.8; },
  },
  {
    id: 'm_hotblood', name: 'Máu nóng', why: 'Cái nóng làm tim đập dồn',
    pro: 'Di chuyển và ra đòn nhanh hơn.', con: 'Mau kiệt sức.',
    fit: (w) => above(w.heat, 6), apply: (p) => { p.speed *= 1.18; p.cd *= 0.85; p.stamina *= 0.82; },
  },
  {
    id: 'm_sail', name: 'Buồm tản nhiệt', why: 'Phải thải nhiệt để sống sót',
    pro: 'Chịu được cái nóng khủng khiếp, dai sức hơn.', con: 'Buồm vướng víu nên chậm hơn chút ít.',
    fit: (w) => above(w.heat, 7), apply: (p) => { p.tolHigh += 4; p.stamina *= 1.2; p.speed *= 0.96; },
  },
  // Lạnh
  {
    id: 'm_fat', name: 'Lớp mỡ dày', why: 'Tích mỡ qua mùa đông dài',
    pro: 'Chịu lạnh giỏi, nhiều máu hơn, nổi trên mặt nước.', con: 'Chậm chạp hơn.',
    fit: (w) => below(w.heat, 4), apply: (p) => { p.tolLow += 4; p.blood *= 1.17; p.speed *= 0.9; p.floats = true; },
  },
  {
    id: 'm_antifreeze', name: 'Máu chống đông', why: 'Kẻ nào đông máu thì đã chết',
    pro: 'Hơi băng không làm chậm hay đông cứng.', con: 'Vết bỏng nặng hơn.',
    fit: (w) => below(w.heat, 3), ok: (p) => p.body !== 'b_fur',
    apply: (p) => { p.frostproof = true; p.tolLow += 1.5; p.flammable *= 1.4; },
  },
  {
    id: 'm_white', name: 'Màu tuyết', why: 'Tuyết trắng nuốt mọi hình bóng',
    pro: 'Tàng hình trên tuyết và băng, đánh úp cú đầu.', con: 'Lộ rõ trên đất tối màu.',
    fit: (w) => below(w.heat, 3), ok: (p) => p.special !== 's_camo',
    apply: (p) => { p.camo = 'snow'; },
  },
  // Nước
  {
    id: 'm_fins', name: 'Vây bơi', why: 'Nước ngập mọi lối đi',
    pro: 'Bơi rất nhanh, bùn không cản.', con: 'Đi trên cạn chậm hơn.',
    fit: (w) => above(w.water, 5), ok: (p) => p.special !== 's_wing',
    apply: (p) => { p.swim = Math.max(p.swim + 0.6, 2.8); p.mud = Math.max(p.mud, 0.9); p.speed *= 0.88; },
  },
  {
    id: 'm_lungs', name: 'Phổi kép', why: 'Nửa đời dưới nước, nửa đời trên cạn',
    pro: 'Thở được cả dưới nước lẫn trên cạn, không bao giờ chết đuối.', con: 'Lồng ngực mỏng, ít máu hơn.',
    fit: (w) => above(w.water, 5), apply: (p) => { p.air = true; p.gill = true; p.swim = Math.max(p.swim, 2); p.blood *= 0.93; },
  },
  {
    id: 'm_ooze', name: 'Da rịn nhầy', why: 'Ẩm ướt quanh năm',
    pro: 'Khó cháy, xúc tu không siết được.', con: 'Dẫn điện mạnh hơn.',
    fit: (w) => above(w.water, 6), ok: (p) => p.body !== 'b_slime' && p.body !== 'b_stone',
    apply: (p) => { p.slick = true; p.flammable *= 0.4; },
  },
  {
    id: 'm_camel', name: 'Bướu trữ nước', why: 'Cả tháng mới gặp một vũng nước',
    pro: 'Rất dai sức, chịu nóng.', con: 'Vác thêm bướu nên chậm đi chút ít.',
    fit: (w) => below(w.water, 3), apply: (p) => { p.stamina *= 1.6; p.tolHigh += 2; p.speed *= 0.96; },
  },
  {
    id: 'm_callus', name: 'Da chai sừng', why: 'Gió cát mài da thành sừng',
    pro: 'Vuốt và nanh khó xuyên hơn một bậc.', con: 'Da cứng làm cử động chậm.',
    fit: (w) => below(w.water, 3), ok: soft, apply: (p) => { p.callus = true; p.cd *= 1.08; },
  },
  {
    id: 'm_widefoot', name: 'Bàn chân xòe', why: 'Cát và bùn nuốt những bàn chân nhỏ',
    pro: 'Không lún bùn, chắc chân trên băng.', con: 'Chạy trên đất cứng chậm hơn.',
    fit: (w) => 0.4 + below(w.water, 2) + above(w.water, 6), ok: (p) => p.legs !== 'l_slither' && p.legs !== 'l_web' && p.body !== 'b_bug',
    apply: (p) => { p.mud = Math.max(p.mud, 0.92); p.slip = Math.max(p.slip, 0.92); p.speed *= 0.95; },
  },
  // Sống
  {
    id: 'm_litter', name: 'Sinh sản ồ ạt', why: 'Thức ăn thừa mứa',
    pro: 'Bầy đông hơn hẳn.', con: 'Mỗi con yếu ớt hơn.',
    fit: (w) => above(w.life, 5), apply: (p) => { p.countMul *= 1.3; p.blood *= 0.86; },
  },
  {
    id: 'm_pack', name: 'Bản năng bầy đàn', why: 'Đông thì sống, lẻ thì chết',
    pro: 'Có đồng loại bên cạnh thì đánh nhanh hơn và không biết sợ.', con: 'Bị lẻ bầy là hoảng loạn.',
    fit: (w) => 0.3 + above(w.life, 5), apply: (p) => { p.pack = true; },
  },
  {
    id: 'm_giant', name: 'Khổng lồ hóa', why: 'Ăn mãi không hết, lớn mãi không ngừng',
    pro: 'To gấp rưỡi, nhiều máu, đòn nặng hơn.', con: 'Bầy ít đi, chậm hơn, dễ lún bùn.',
    fit: (w) => above(w.life, 6), ok: (p) => p.special !== 's_wing',
    apply: (p, parts) => { p.mass *= 1.6; p.blood *= 1.5; p.wound *= 1.22; p.bleed *= 1.2; p.countMul *= 0.72; p.speed *= 0.92; if (parts.body !== 'b_bug') p.mud *= 0.9; p.floats = false; },
  },
  {
    id: 'm_moss', name: 'Rêu cộng sinh', why: 'Rừng mọc cả lên lưng chúng',
    pro: 'Đứng trên cỏ hoặc trong rừng thì vết thương tự lành.', con: 'Rêu khô rất dễ cháy.',
    fit: (w) => above(w.life, 6), apply: (p) => { p.moss = true; p.flammable *= 1.3; },
  },
  // Đói khổ
  {
    id: 'm_carrion', name: 'Ăn xác', why: 'Không còn gì khác để ăn',
    pro: 'Ăn xác chết để hồi máu và hồi sức.', con: 'Đang ăn thì dễ bị đánh.',
    fit: (w) => below(w.life, 4) * 0.8 + above(w.death, 5) * 0.5, apply: (p) => { p.carrion = true; },
  },
  {
    id: 'm_fury', name: 'Liều chết', why: 'Không còn gì để mất',
    pro: 'Không biết sợ. Càng gần chết đánh càng điên cuồng.', con: 'Không bao giờ dừng lại nghỉ lấy sức.',
    fit: (w) => below(w.life, 4), apply: (p) => { p.fury = true; p.fearless = true; },
  },
  {
    id: 'm_lean', name: 'Gầy guộc', why: 'Đói triền miên',
    pro: 'Nhanh nhẹn, ăn ít nên bầy đông hơn.', con: 'Ít máu.',
    fit: (w) => below(w.life, 4), apply: (p) => { p.speed *= 1.18; p.countMul *= 1.16; p.blood *= 0.86; },
  },
  {
    id: 'm_tough', name: 'Tôi luyện', why: 'Thế giới này đã thử giết chúng hàng nghìn lần',
    pro: 'Nhiều máu hơn, vết thương mau khép miệng.', con: 'Rất ít con sống sót tới lúc trưởng thành.',
    fit: (w) => (w.life <= 3 && (w.heat >= 7 || w.heat <= 2 || w.death >= 6) ? 1.6 : 0),
    apply: (p) => { p.blood *= 1.25; p.clot *= 2; p.countMul *= 0.92; },
  },
  // Tử khí
  {
    id: 'm_undead', name: 'Xác sống', why: 'Chúng chết từ lâu, chỉ là chưa chịu nằm xuống',
    pro: 'Không chảy máu, không trúng độc, không ngạt, không sợ.', con: 'Chậm chạp, bắt lửa như củi khô.',
    fit: (w) => above(w.death, 6), ok: (_p, h) => !h.includes('m_rise') && !h.includes('m_moss'),
    apply: (p) => { p.undead = true; p.fearless = true; p.speed *= 0.88; p.flammable = Math.max(p.flammable * 1.5, 1.4); p.fireproof = false; p.regen = 0; p.tolLow += 2; },
  },
  {
    id: 'm_rise', name: 'Đội mồ', why: 'Đất ở đây không giữ được người chết',
    pro: 'Chết rồi còn đứng dậy một lần nữa.', con: 'Bị thiêu cháy hoặc đông cứng thì chết hẳn.',
    fit: (w) => above(w.death, 5), ok: (_p, h) => !h.includes('m_undead'), apply: (p) => { p.rise = true; },
  },
  {
    id: 'm_darkeye', name: 'Mắt âm', why: 'Nhìn vào bóng tối đủ lâu',
    pro: 'Nhìn xuyên sương mù, rừng cây và ngụy trang.', con: 'Tầm nhìn ngắn lại.',
    fit: (w) => above(w.death, 4) * 0.8, apply: (p) => { p.seeAll = true; p.range *= 0.88; },
  },
  {
    id: 'm_poisonblood', name: 'Máu độc', why: 'Uống nước đầm độc mà lớn lên',
    pro: 'Kẻ nào cắn vào cũng nhiễm độc.', con: 'Máu loãng, chảy nhanh hơn.',
    fit: (w) => above(w.death, 5), ok: (p) => p.special !== 's_toxic', apply: (p) => { p.toxic = Math.max(p.toxic, 0.6); p.clot *= 0.8; },
  },
  // Chung
  {
    id: 'm_pierce', name: 'Vũ khí khoan giáp', why: 'Con mồi ở đây đều có vỏ',
    pro: 'Đòn đánh xuyên vỏ cứng thêm một bậc.', con: 'Mỗi đòn tốn sức và chậm hơn.',
    fit: (w) => 0.45 + (w.life <= 4 ? 0.4 : 0), ok: (p) => melee(p) && p.weapon !== 'w_mace' && p.weapon !== 'w_grip',
    apply: (p) => { p.pierce = true; p.cd *= 1.14; },
  },
  {
    id: 'm_densebone', name: 'Xương đặc', why: 'Va đập từ khi mới sinh',
    pro: 'Chân và cánh rất khó gãy.', con: 'Nặng nề, chậm đi một chút.',
    fit: () => 0.45, ok: (p) => p.legs !== 'l_slither' || p.special === 's_wing',
    apply: (p) => { p.tough = true; p.frail = false; p.thinLegs = false; p.speed *= 0.94; },
  },
  {
    id: 'm_glands', name: 'Tuyến đậm đặc', why: 'Chất độc và lửa tích tụ trong cổ họng',
    pro: 'Đánh xa hơn và nặng hơn.', con: 'Mỗi lần phun mất nhiều sức.',
    fit: () => 0.55, ok: (p) => ranged(p) || p.weapon === 'w_sting',
    apply: (p) => { p.wound *= 1.18; p.venom *= 1.3; if (p.reach > 2) p.reach += 0.8; p.stamina *= 0.84; },
  },
  {
    id: 'm_skull', name: 'Sọ dày', why: 'Chỉ kẻ cứng đầu mới sống',
    pro: 'Không bị choáng, tiếng gầm vô tác dụng, nhiều máu hơn một chút.', con: 'Giác quan kém nhạy.',
    fit: () => 0.4, apply: (p) => { p.stunproof = true; p.blood *= 1.06; p.range *= 0.9; },
  },
];

export const MUT: Record<string, Mutation> = Object.fromEntries(MUTATIONS.map((m) => [m.id, m]));
