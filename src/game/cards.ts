import type { Rng } from './rng';
import {
  H, T, W, World, StatKey, blob, lake, op, ridge, river, scatter, smooth, volcano,
} from './terrain';

export type CardKind = 'fire' | 'cold' | 'water' | 'life' | 'death' | 'earth' | 'flesh';

export interface Card {
  id: string;
  name: string;
  kind: CardKind;
  text: string;
  stats: Partial<Record<StatKey, number>>;
  /** Ghi chú thêm về tác dụng đặc biệt. */
  note?: string;
  species?: boolean;
  redesign?: boolean;
  mutations?: number;
  when?: (w: World, species: number, era: number) => boolean;
  shape?: (w: World, r: Rng) => void;
}

const { land, replace } = op;
const cx = (r: Rng) => r.range(6, W - 9);
const cy = (r: Rng) => r.range(5, H - 6);

export const CARDS: Card[] = [
  // Lửa
  {
    id: 'c_volcano', name: 'Khai Sinh Núi Lửa', kind: 'fire', stats: { heat: 2, life: -1 },
    text: 'Mặt đất nứt toác, một ngọn núi lửa trồi lên giữa thế giới của ngươi.',
    note: 'Khi hai thế giới va nhau, dung nham tràn thêm sang đất địch.',
    shape: (w, r) => { volcano(w, r, cx(r), cy(r), 3.2); w.lavaFlow += 26; },
  },
  {
    id: 'c_sun2', name: 'Mặt Trời Thứ Hai', kind: 'fire', stats: { heat: 3, water: -2 },
    text: 'Hai mặt trời thiêu đốt bầu trời. Hồ cạn trơ đáy.',
    note: 'Nước nông bốc hơi, cỏ hóa cát. Kẻ sống sót cứng cáp hơn chút ít.',
    shape: (w, r) => {
      replace(w, r, (t) => t === T.shallow, T.sand, 0.7);
      replace(w, r, (t) => t === T.deep, T.shallow, 0.4);
      scatter(w, r, 5, 3.6, T.sand, land);
      w.hard += 0.08;
    },
  },
  {
    id: 'c_sandstorm', name: 'Bão Cát Trăm Năm', kind: 'fire', stats: { water: -2, heat: 1 },
    text: 'Cát vùi lấp mọi thứ từng có tên.',
    note: 'Kẻ sống sót cứng cáp hơn chút ít.',
    shape: (w, r) => { scatter(w, r, 7, 3.8, T.sand, land); smooth(w, T.sand, land); w.hard += 0.08; },
  },
  {
    id: 'c_firerain', name: 'Mưa Lửa', kind: 'fire', stats: { heat: 2, life: -2, death: 1 },
    text: 'Bầu trời rơi từng mảnh cháy đỏ. Chỉ kẻ lì lợm còn đứng.',
    note: 'Sinh vật sống sót cứng cáp hơn.',
    shape: (w, r) => {
      scatter(w, r, 6, 2.6, T.ash, land);
      scatter(w, r, 6, 1.1, T.lava, land);
      replace(w, r, (t) => t === T.forest, T.ash, 0.6);
      w.lavaFlow += 8; w.hard += 0.06;
    },
  },
  {
    id: 'c_geyser', name: 'Mạch Nước Sôi', kind: 'fire', stats: { heat: 1, water: 1, life: 1 },
    text: 'Suối nóng phun trào từ lòng đất, sự sống bám quanh.',
    shape: (w, r) => { for (let i = 0; i < 4; i++) { const x = cx(r), y = cy(r); blob(w, r, x, y, 2.8, T.mud, land); blob(w, r, x, y, 1.7, T.shallow); } },
  },
  // Lạnh
  {
    id: 'c_iceage', name: 'Kỷ Băng Hà', kind: 'cold', stats: { heat: -3, life: -1 },
    text: 'Một mùa đông không có điểm dừng.',
    note: 'Tuyết phủ, mặt hồ đóng băng.',
    shape: (w, r) => {
      scatter(w, r, 8, 4.2, T.snow, land); smooth(w, T.snow, land);
      replace(w, r, (t) => t === T.shallow, T.ice, 0.85);
      replace(w, r, (t) => t === T.lava, T.rock, 0.6);
    },
  },
  {
    id: 'c_night', name: 'Đêm Vô Tận', kind: 'cold', stats: { heat: -2, death: 1, life: -1 },
    text: 'Ngươi dập tắt mặt trời. Lũ còn lại học cách săn trong bóng tối.',
    shape: (w, r) => { scatter(w, r, 5, 3, T.snow, land); scatter(w, r, 3, 2.6, T.dead, land); },
  },
  {
    id: 'c_floe', name: 'Biển Băng Trôi', kind: 'cold', stats: { heat: -2, water: 2 },
    text: 'Từng tảng băng khổng lồ dạt vào từ cõi hư vô.',
    shape: (w, r) => {
      const y = r.next() < 0.5 ? 3 : H - 4;
      for (let i = 0; i < 5; i++) blob(w, r, 3 + i * 6, y, 3.4, T.deep);
      for (let i = 0; i < 6; i++) blob(w, r, r.range(2, W - 3), y + r.range(-2, 2), 1.8, T.ice);
    },
  },
  {
    id: 'c_northwind', name: 'Gió Bấc Gào', kind: 'cold', stats: { heat: -2 },
    text: 'Gió cắt da cắt thịt, quét sạch mọi hơi ấm.',
    shape: (w, r) => { scatter(w, r, 6, 3.4, T.snow, land); smooth(w, T.snow, land); },
  },
  {
    id: 'c_icewall', name: 'Tường Băng', kind: 'cold', stats: { heat: -1, water: 1 },
    text: 'Một bức tường xanh nhạt dựng lên, im lặng và tàn nhẫn.',
    shape: (w, r) => { ridge(w, r, r.range(14, 22) | 0, 3); scatter(w, r, 4, 3, T.snow, land); },
  },
  // Nước
  {
    id: 'c_deluge', name: 'Đại Hồng Thủy', kind: 'water', stats: { water: 3, life: -1 },
    text: 'Biển nuốt chửng bờ. Biển nuốt chửng tất cả.',
    note: 'Khi va chạm, nước tràn sang đất địch.',
    shape: (w, r) => {
      const y = r.next() < 0.5 ? 2 : H - 3;
      for (let i = 0; i < 7; i++) { blob(w, r, 1 + i * 4.6, y, 5, T.shallow); }
      for (let i = 0; i < 7; i++) { blob(w, r, 1 + i * 4.6, y, 3.6, T.deep); }
      w.flood += 34;
    },
  },
  {
    id: 'c_rain', name: 'Mưa Ngàn Năm', kind: 'water', stats: { water: 2, life: 1 },
    text: 'Mưa không ngớt, cho tới khi đá cũng mềm.',
    shape: (w, r) => {
      scatter(w, r, 5, 2.4, T.mud, land);
      for (let i = 0; i < 3; i++) lake(w, r, cx(r), cy(r), r.range(1.2, 2.2));
      w.flood += 8;
    },
  },
  {
    id: 'c_river', name: 'Dòng Sông Mẹ', kind: 'water', stats: { water: 1, life: 2 },
    text: 'Một dòng sông chảy xiết, hai bờ xanh lên từng ngày.',
    shape: (w, r) => { scatter(w, r, 4, 3, T.grass, land); river(w, r, true); w.flood += 6; },
  },
  {
    id: 'c_abyss', name: 'Vực Nước Đen', kind: 'water', stats: { water: 2, death: 1 },
    text: 'Không ai biết đáy ở đâu. Không ai trở lên để kể.',
    shape: (w, r) => { lake(w, r, r.range(9, W - 10), cy(r), 5); },
  },
  {
    id: 'c_bog', name: 'Đầm Lầy Nuốt Chửng', kind: 'water', stats: { water: 1, death: 1 },
    text: 'Bùn không vội. Bùn luôn thắng.',
    note: 'Con nào nặng sẽ bị lún.',
    shape: (w, r) => { scatter(w, r, 6, 3.6, T.mud, land); smooth(w, T.mud, land); scatter(w, r, 3, 1.4, T.shallow, land); },
  },
  // Sự sống
  {
    id: 'c_jungle', name: 'Rừng Nguyên Sinh', kind: 'life', stats: { life: 3 },
    text: 'Tán lá khép kín, mắt thú sáng lên trong bóng cây.',
    note: 'Rừng che mắt kẻ địch, nhưng cháy rất nhanh.',
    shape: (w, r) => { scatter(w, r, 6, 3.4, T.forest, land); smooth(w, T.forest, land); scatter(w, r, 3, 3, T.grass, (t) => t === T.soil); },
  },
  {
    id: 'c_steppe', name: 'Thảo Nguyên Bất Tận', kind: 'life', stats: { life: 2 },
    text: 'Cỏ cao tới ngực, gió chạy không vấp thứ gì.',
    shape: (w, r) => { scatter(w, r, 8, 4, T.grass, (t) => land(t) && t !== T.forest); smooth(w, T.grass, (t) => t === T.soil); w.food += 5; },
  },
  {
    id: 'c_spore', name: 'Rừng Bào Tử', kind: 'life', stats: { life: 2, death: 1 },
    text: 'Nấm khổng lồ mọc lên từ xác chết, thở ra khói tím.',
    shape: (w, r) => { scatter(w, r, 4, 3, T.forest, land); scatter(w, r, 3, 1.8, T.toxic, land); },
  },
  {
    id: 'c_harvest', name: 'Mùa Màng Bội Thu', kind: 'life', stats: { life: 1 },
    text: 'Hiếm hoi một lần, thế giới này no đủ.',
    note: 'Thêm nhiều thức ăn, mọi bầy đông hơn.',
    shape: (w, r) => { scatter(w, r, 4, 3, T.grass, land); w.food += 14; },
  },
  {
    id: 'c_loam', name: 'Đất Đen Màu Mỡ', kind: 'life', stats: { life: 2, death: -1 },
    text: 'Tro tàn của kẻ trước nuôi kẻ sau.',
    shape: (w, r) => { replace(w, r, (t) => t === T.ash || t === T.dead, T.grass, 0.8); scatter(w, r, 3, 3, T.grass, land); scatter(w, r, 2, 2.4, T.forest, land); },
  },
  // Tử khí
  {
    id: 'c_grave', name: 'Nghĩa Địa Thần Linh', kind: 'death', stats: { death: 3 },
    text: 'Những vị thần cũ nằm đây. Xương họ vẫn còn ấm.',
    shape: (w, r) => { scatter(w, r, 6, 3.4, T.dead, land); smooth(w, T.dead, land); },
  },
  {
    id: 'c_plague', name: 'Dịch Hạch', kind: 'death', stats: { death: 2, life: -2 },
    text: 'Kẻ yếu chết trước. Rồi tới kẻ khỏe. Kẻ còn lại không thể gọi tên.',
    note: 'Sinh vật sống sót cứng cáp hơn nhiều.',
    shape: (w, r) => { scatter(w, r, 4, 2.6, T.dead, land); w.hard += 0.12; },
  },
  {
    id: 'c_miasma', name: 'Đầm Độc', kind: 'death', stats: { death: 2, water: 1 },
    text: 'Bong bóng xanh vỡ ra trên mặt nước đặc quánh.',
    shape: (w, r) => { scatter(w, r, 5, 2.6, T.toxic, land); },
  },
  {
    id: 'c_eclipse', name: 'Nhật Thực', kind: 'death', stats: { death: 2, heat: -1 },
    text: 'Mặt trăng cắn vào mặt trời và không chịu nhả ra.',
    shape: (w, r) => { scatter(w, r, 4, 3, T.dead, land); },
  },
  {
    id: 'c_bloodmoon', name: 'Huyết Nguyệt', kind: 'death', stats: { death: 1 }, mutations: 2,
    text: 'Dưới ánh trăng đỏ, xương cốt tự bẻ gãy và nối lại.',
    note: 'Được chọn 2 đột biến trong thời kỳ này.',
  },
  // Đất đá
  {
    id: 'c_range', name: 'Dựng Dãy Núi', kind: 'earth', stats: { life: -1 },
    text: 'Ngươi bóp mặt đất như bóp một tờ giấy.',
    note: 'Núi chặn đường, chỉ chừa vài đèo hẹp.',
    shape: (w, r) => ridge(w, r, r.range(9, 20) | 0, 3),
  },
  {
    id: 'c_rampart', name: 'Vách Thành Tiền Tuyến', kind: 'earth', stats: { water: -1 },
    text: 'Một bức vách dựng sát chiến tuyến, như răng của mặt đất.',
    note: 'Địch phải dồn vào vài lối vào hẹp.',
    shape: (w, r) => ridge(w, r, W - 4, 2),
  },
  {
    id: 'c_quake', name: 'Động Đất', kind: 'earth', stats: { heat: 1, death: 1 },
    text: 'Mặt đất đổi ý.',
    shape: (w, r) => {
      scatter(w, r, 6, 2.4, T.rock, any);
      for (let i = 0; i < 4; i++) blob(w, r, cx(r), cy(r), 1.4, T.cliff);
      blob(w, r, cx(r), cy(r), 1.6, T.lava); w.lavaFlow += 6;
    },
  },
  {
    id: 'c_meteor', name: 'Thiên Thạch', kind: 'earth', stats: { heat: 1, life: -2 },
    text: 'Một chấm sáng. Rồi không còn gì cả.',
    note: 'Tuyệt chủng hàng loạt, kẻ sống sót cứng cáp hơn.',
    shape: (w, r) => {
      const x = cx(r), y = cy(r);
      blob(w, r, x, y, 6, T.ash); blob(w, r, x, y, 4, T.rock); blob(w, r, x, y, 1.5, T.lava); w.hard += 0.1;
    },
  },
  {
    id: 'c_plateau', name: 'Cao Nguyên Đá', kind: 'earth', stats: { water: -1, life: -1 },
    text: 'Đá, đá và đá. Không rễ cây nào cắm nổi.',
    note: 'Không ai đào hầm được dưới nền đá.',
    shape: (w, r) => { scatter(w, r, 7, 3.8, T.rock, land); smooth(w, T.rock, land); w.hard += 0.06; },
  },
  {
    id: 'c_maze', name: 'Mê Cung Đá', kind: 'earth', stats: { death: 1 },
    text: 'Kẻ xâm lược sẽ lạc. Kẻ ở nhà thì không.',
    shape: (w, r) => { for (let i = 0; i < 13; i++) blob(w, r, r.range(4, W - 4), r.range(2, H - 3), r.range(0.8, 1.7), T.cliff); },
  },
  // Sinh vật
  {
    id: 'c_breath', name: 'Hơi Thở Sáng Thế', kind: 'flesh', stats: {}, species: true,
    text: 'Ngươi thở vào nắm bùn. Nắm bùn thở lại.',
    note: 'Tạo thêm 1 loài mới.', when: (_w, n) => n < 4,
  },
  {
    id: 'c_seed', name: 'Mầm Sống Thứ Hai', kind: 'flesh', stats: { life: 1 }, species: true,
    text: 'Từ một vết nứt, thứ gì đó tò mò bò ra.',
    note: 'Tạo thêm 1 loài mới.', when: (_w, n) => n < 4,
  },
  {
    id: 'c_deepone', name: 'Kẻ Từ Vực Thẳm', kind: 'flesh', stats: { death: 1, water: 1 }, species: true,
    text: 'Nó đã ở đó từ trước khi có ngươi.',
    note: 'Tạo thêm 1 loài mới.', when: (_w, n) => n < 4,
  },
  {
    id: 'c_exile', name: 'Kẻ Lưu Vong', kind: 'flesh', stats: { life: -1 }, species: true, mutations: 2,
    text: 'Bị đuổi khỏi một thế giới khác, nó đến với đầy sẹo.',
    note: 'Tạo thêm 1 loài mới và chọn 2 đột biến.', when: (_w, n, era) => n < 4 && era >= 3,
  },
  {
    id: 'c_cull', name: 'Chọn Lọc Tàn Khốc', kind: 'flesh', stats: { life: -1 },
    text: 'Hai con bước vào hang. Một con bước ra.',
    note: 'Bầy ít đi, mỗi con cứng cáp hơn hẳn.',
    shape: (w) => { w.food -= 12; w.hard += 0.2; },
  },
  {
    id: 'c_warp', name: 'Kỷ Nguyên Đột Biến', kind: 'flesh', stats: { life: 1 }, mutations: 2,
    text: 'Không đứa con nào còn giống mẹ nó.',
    note: 'Được chọn 2 đột biến trong thời kỳ này.',
  },
  {
    id: 'c_migrate', name: 'Đại Di Cư', kind: 'flesh', stats: { life: -1 },
    text: 'Chúng đến từ chân trời, đen kín mặt đất.',
    note: 'Thêm nhiều thức ăn từ phương xa, bầy đông hơn.',
    shape: (w) => { w.food += 16; },
  },
  {
    id: 'c_reshape', name: 'Bàn Tay Nhào Nặn', kind: 'flesh', stats: {}, redesign: true,
    text: 'Ngươi không hài lòng. Ngươi làm lại.',
    note: 'Lắp ghép lại 1 loài đang có, giữ nguyên đột biến.', when: (_w, _n, era) => era >= 3,
  },
  {
    id: 'c_slumber', name: 'Giấc Ngủ Đông', kind: 'flesh', stats: { heat: -1, life: 1 },
    text: 'Cả thế giới nằm xuống, tích mỡ, chờ ngày đói.',
    note: 'Thêm thức ăn, sinh vật cứng cáp hơn chút ít.',
    shape: (w) => { w.food += 7; w.hard += 0.06; },
  },
];

function any() { return true; }

export const CARD: Record<string, Card> = Object.fromEntries(CARDS.map((c) => [c.id, c]));
