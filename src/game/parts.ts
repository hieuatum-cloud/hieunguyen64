export type Slot = 'body' | 'head' | 'legs' | 'weapon' | 'special';
export const SLOTS: Slot[] = ['body', 'head', 'legs', 'weapon', 'special'];
export const SLOT_NAME: Record<Slot, string> = {
  body: 'Thân',
  head: 'Đầu',
  legs: 'Chân',
  weapon: 'Vũ khí',
  special: 'Đặc biệt',
};

export type Hide = 'fur' | 'scale' | 'bone' | 'stone' | 'slime' | 'chitin' | 'bare';
export const HIDE_NAME: Record<Hide, string> = {
  fur: 'lông dày',
  scale: 'vảy',
  bone: 'giáp xương',
  stone: 'vỏ đá',
  slime: 'da nhầy',
  chitin: 'vỏ côn trùng',
  bare: 'thịt trần',
};

export type Attack =
  | 'bite'
  | 'slash'
  | 'gore'
  | 'crush'
  | 'sting'
  | 'fire'
  | 'acid'
  | 'shock'
  | 'grip'
  | 'frost';

export type Sense = 'sight' | 'smell' | 'tremor' | 'echo' | 'warmth';

export interface Part {
  id: string;
  slot: Slot;
  name: string;
  pro: string;
  con: string;
  /** Lượng thức ăn một con cần. Càng nhiều thì bầy càng ít con. */
  upkeep: number;
}

export interface BodyPart extends Part {
  slot: 'body';
  mass: number;
  hide: Hide;
  /** Bao nhiêu cú đập thì nứt vỏ. 0 nghĩa là không có vỏ cứng. */
  shell: number;
  speed: number;
  tolLow: number;
  tolHigh: number;
}
export interface HeadPart extends Part {
  slot: 'head';
  sense: Sense;
  range: number;
}
export interface LegPart extends Part {
  slot: 'legs';
  speed: number;
}
export interface WeaponPart extends Part {
  slot: 'weapon';
  attack: Attack;
  range: number;
  /** Giây giữa hai đòn. */
  cd: number;
  /** Lượng máu mất khi xuyên trọn vẹn, tính cho con cỡ vừa. */
  wound: number;
  /** Máu chảy mỗi giây sau vết thương. */
  bleed: number;
}

const body = (p: Omit<BodyPart, 'slot'>): BodyPart => ({ slot: 'body', ...p });
const head = (p: Omit<HeadPart, 'slot'>): HeadPart => ({ slot: 'head', ...p });
const legs = (p: Omit<LegPart, 'slot'>): LegPart => ({ slot: 'legs', ...p });
const weapon = (p: Omit<WeaponPart, 'slot'>): WeaponPart => ({ slot: 'weapon', ...p });
const special = (p: Omit<Part, 'slot'>): Part => ({ slot: 'special', ...p });

export const BODIES: BodyPart[] = [
  body({
    id: 'b_fur', name: 'Thân lông dày', mass: 3, hide: 'fur', shell: 0, speed: 1, tolLow: 4.5, tolHigh: 2, upkeep: 3,
    pro: 'Chịu lạnh, hơi băng không thấm. Lông đỡ bớt vuốt cào.',
    con: 'Bén lửa rất nhanh, dễ say nóng.',
  }),
  body({
    id: 'b_stone', name: 'Thân vỏ đá', mass: 8, hide: 'stone', shell: 3, speed: 0.72, tolLow: 2, tolHigh: 4, upkeep: 7.9,
    pro: 'Nanh, vuốt, nọc và điện đều không xuyên được.',
    con: 'Rất nặng: chậm, chìm, lún bùn và không thể bay.',
  }),
  body({
    id: 'b_scale', name: 'Thân vảy', mass: 4, hide: 'scale', shell: 0, speed: 1, tolLow: 1.5, tolHigh: 4, upkeep: 4,
    pro: 'Vuốt chỉ làm trầy, nanh cắn không sâu, chịu nóng tốt.',
    con: 'Máu lạnh: gặp giá rét thì đông cứng.',
  }),
  body({
    id: 'b_slime', name: 'Thân nhầy', mass: 3, hide: 'slime', shell: 0, speed: 0.95, tolLow: 2, tolHigh: 2, upkeep: 3,
    pro: 'Trơn nên không siết được, ướt nên khó cháy, đòn đập bị nuốt lực.',
    con: 'Dẫn điện mạnh, vuốt rạch rất sâu, gặp lạnh thì hóa băng.',
  }),
  body({
    id: 'b_bone', name: 'Thân giáp xương', mass: 6, hide: 'bone', shell: 2, speed: 0.86, tolLow: 3, tolHigh: 3, upkeep: 5.1,
    pro: 'Chặn nanh và vuốt, chịu được cả nóng lẫn lạnh.',
    con: 'Sừng tìm được kẽ hở, đòn đập làm giáp vỡ, hơi nặng.',
  }),
  body({
    id: 'b_bug', name: 'Thân côn trùng', mass: 1, hide: 'chitin', shell: 0, speed: 1.12, tolLow: 1.5, tolHigh: 3.5, upkeep: 0.95,
    pro: 'Nhỏ và ăn ít nên kéo cả đàn, không bao giờ lún bùn.',
    con: 'Một cú đập là nát, lửa quét một lượt chết cả cụm.',
  }),
];

export const HEADS: HeadPart[] = [
  head({
    id: 'h_eye', name: 'Mắt tinh', sense: 'sight', range: 17, upkeep: 0.8,
    pro: 'Nhìn rất xa, thấy cả kẻ đang bay.',
    con: 'Mù trong sương, không thấy kẻ nấp trong rừng.',
  }),
  head({
    id: 'h_nose', name: 'Mũi thính', sense: 'smell', range: 11, upkeep: 0.8,
    pro: 'Đánh hơi xuyên sương mù, rừng rậm và ngụy trang.',
    con: 'Không ngửi được kẻ dưới nước, kẻ trên trời hay xác sống.',
  }),
  head({
    id: 'h_tremor', name: 'Râu rung chấn', sense: 'tremor', range: 12.5, upkeep: 0.5,
    pro: 'Cảm nhận mọi bước chân, kể cả kẻ đào hầm.',
    con: 'Không hề biết có kẻ đang bay hoặc đang bơi.',
  }),
  head({
    id: 'h_echo', name: 'Tai vọng âm', sense: 'echo', range: 9, upkeep: 0.85,
    pro: 'Nghe ra mọi thứ trong sương, cả trên trời lẫn dưới nước.',
    con: 'Tầm ngắn, và tiếng gầm làm choáng gấp đôi.',
  }),
  head({
    id: 'h_many', name: 'Nhiều mắt', sense: 'sight', range: 12, upkeep: 1,
    pro: 'Nhìn mọi phía nên không thể bị đánh úp.',
    con: 'Mù trong sương, tầm nhìn vừa phải.',
  }),
  head({
    id: 'h_skull', name: 'Đầu sọ', sense: 'warmth', range: 10.5, upkeep: 0.55,
    pro: 'Không biết sợ, thấy hơi ấm qua sương và rừng.',
    con: 'Không thấy kẻ máu lạnh và xác sống cho tới khi chúng áp sát.',
  }),
];

export const LEGS: LegPart[] = [
  legs({
    id: 'l_run', name: 'Chân chạy', speed: 3, upkeep: 1,
    pro: 'Nhanh nhất trên đất cứng, lấy đà húc rất mạnh.',
    con: 'Sa lầy trong bùn, trượt trên băng, không biết bơi.',
  }),
  legs({
    id: 'l_pillar', name: 'Chân trụ', speed: 1.7, upkeep: 0.55,
    pro: 'Đứng vững: không thể bị lật, bị đẩy hay kéo đi.',
    con: 'Chậm nhất, dễ bị đánh từ xa.',
  }),
  legs({
    id: 'l_web', name: 'Chân màng', speed: 2.3, upkeep: 0.9,
    pro: 'Bơi giỏi, đi trên bùn như đất thường.',
    con: 'Chạy trên cạn không nhanh.',
  }),
  legs({
    id: 'l_climb', name: 'Chân nhện', speed: 2.3, upkeep: 1.1,
    pro: 'Leo qua vách núi, bám chắc trên băng.',
    con: 'Chân mảnh, trúng đòn đập là gãy ngay.',
  }),
  legs({
    id: 'l_slither', name: 'Trườn', speed: 1.85, upkeep: 0.8,
    pro: 'Không có chân để gãy, bơi được, không lún.',
    con: 'Trượt trên băng, không lấy được đà để húc.',
  }),
  legs({
    id: 'l_dig', name: 'Móng đào', speed: 2.1, upkeep: 1,
    pro: 'Chui xuống đất rồi trồi lên đánh úp.',
    con: 'Không đào được đá, băng và nước.',
  }),
];

export const WEAPONS: WeaponPart[] = [
  weapon({
    id: 'w_fang', name: 'Nanh', attack: 'bite', range: 1.1, cd: 1, wound: 9.8, bleed: 1.1, upkeep: 1.2,
    pro: 'Cắn sâu, máu chảy không ngừng.',
    con: 'Không thủng nổi vỏ đá và giáp xương.',
  }),
  weapon({
    id: 'w_claw', name: 'Vuốt', attack: 'slash', range: 1.1, cd: 0.65, wound: 6, bleed: 0.7, upkeep: 1.1,
    pro: 'Đánh rất nhanh. Bổ từ trên trời xuống thì cào mù mắt.',
    con: 'Bất lực trước vảy, xương và đá.',
  }),
  weapon({
    id: 'w_horn', name: 'Sừng', attack: 'gore', range: 1.3, cd: 1.75, wound: 13.2, bleed: 0.9, upkeep: 1.5,
    pro: 'Lấy đà húc thì đâm được cả giáp xương và làm nứt vỏ đá.',
    con: 'Cần đường trống để lấy đà, đánh chậm.',
  }),
  weapon({
    id: 'w_mace', name: 'Đuôi chùy', attack: 'crush', range: 1.4, cd: 2.05, wound: 9.8, bleed: 0, upkeep: 1.8,
    pro: 'Đập nứt mọi loại vỏ, gãy chân, quét nát côn trùng.',
    con: 'Vung chậm, da nhầy nuốt gần hết lực.',
  }),
  weapon({
    id: 'w_sting', name: 'Đuôi độc', attack: 'sting', range: 1.4, cd: 1.45, wound: 4.5, bleed: 0, upkeep: 1.2,
    pro: 'Nọc giết dần từ bên trong, con càng nhỏ chết càng nhanh.',
    con: 'Vô dụng nếu không chích thủng da, xác sống miễn nhiễm.',
  }),
  weapon({
    id: 'w_fire', name: 'Phun lửa', attack: 'fire', range: 3.8, cd: 3, wound: 6, bleed: 0, upkeep: 2.4,
    pro: 'Đánh xa, bắt cháy lông và cả khu rừng.',
    con: 'Tắt ngóm khi mục tiêu đứng trong nước, có thể tự đốt nhà mình.',
  }),
  weapon({
    id: 'w_acid', name: 'Phun axit', attack: 'acid', range: 4.2, cd: 2.5, wound: 8.5, bleed: 0, upkeep: 2.2,
    pro: 'Đánh xa, ăn mòn vỏ đá và giáp xương.',
    con: 'Bắn chậm, vỏ côn trùng trơ với axit.',
  }),
  weapon({
    id: 'w_volt', name: 'Tia điện', attack: 'shock', range: 3.4, cd: 2.5, wound: 9, bleed: 0, upkeep: 2.4,
    pro: 'Làm tê liệt, truyền qua nước giật cả vùng.',
    con: 'Vỏ đá cách điện, và nước giật luôn cả quân mình.',
  }),
  weapon({
    id: 'w_grip', name: 'Xúc tu', attack: 'grip', range: 1.7, cd: 1.8, wound: 9, bleed: 0, upkeep: 1.3,
    pro: 'Trói chặt làm nghẹt thở, kéo kẻ địch xuống nước.',
    con: 'Trượt khỏi da nhầy, không giữ nổi con to gấp đôi.',
  }),
  weapon({
    id: 'w_frost', name: 'Hơi băng', attack: 'frost', range: 3.6, cd: 2.5, wound: 8.5, bleed: 0, upkeep: 2,
    pro: 'Làm chậm dần rồi đông cứng, đóng băng mặt nước.',
    con: 'Không thấm qua lông dày, yếu ở vùng nóng.',
  }),
];

export const SPECIALS: Part[] = [
  special({
    id: 's_wing', name: 'Cánh', upkeep: 2,
    pro: 'Bay qua mọi địa hình, đòn mặt đất không với tới.',
    con: 'Xương nhẹ dễ gãy, bay lâu kiệt sức phải đáp xuống.',
  }),
  special({
    id: 's_gill', name: 'Mang', upkeep: 0.7,
    pro: 'Sống dưới nước, lặn thì khó bị thấy và không bị cháy.',
    con: 'Lên cạn lâu thì ngạt, phải quay về nước.',
  }),
  special({
    id: 's_regen', name: 'Tái sinh', upkeep: 1.5,
    pro: 'Vết thương tự khép, chân gãy mọc lại.',
    con: 'Chỗ bị cháy hoặc dính axit thì không mọc lại được.',
  }),
  special({
    id: 's_camo', name: 'Ngụy trang', upkeep: 1,
    pro: 'Mắt thường không thấy, đòn đầu tiên luôn là đánh úp.',
    con: 'Mũi thính vẫn ngửi ra, bốc cháy là lộ ngay.',
  }),
  special({
    id: 's_toxic', name: 'Túi độc', upkeep: 1,
    pro: 'Kẻ cắn vào trúng độc, chết thì nổ khói độc.',
    con: 'Khói độc hại cả đồng đội đứng gần.',
  }),
  special({
    id: 's_spike', name: 'Gai lưng', upkeep: 1.1,
    pro: 'Kẻ đánh giáp lá cà tự làm mình bị thương.',
    con: 'Vô ích trước kẻ đánh từ xa.',
  }),
  special({
    id: 's_roar', name: 'Tiếng gầm', upkeep: 1.2,
    pro: 'Làm cả bầy địch hoảng loạn bỏ chạy.',
    con: 'Loài không biết sợ thì trơ ra.',
  }),
];

export const ALL_PARTS: Record<Slot, Part[]> = {
  body: BODIES,
  head: HEADS,
  legs: LEGS,
  weapon: WEAPONS,
  special: SPECIALS,
};

export const PART: Record<string, Part> = Object.fromEntries(
  SLOTS.flatMap((s) => ALL_PARTS[s].map((p) => [p.id, p])),
);

export interface Parts {
  body: string;
  head: string;
  legs: string;
  weapon: string;
  special: string;
}

/** Lý do hai bộ phận không đi được với nhau, hoặc null nếu hợp lệ. */
export function conflict(p: Parts): string | null {
  if (p.special === 's_wing' && p.body === 'b_stone') return 'Vỏ đá quá nặng, không cánh nào nhấc nổi.';
  return null;
}
