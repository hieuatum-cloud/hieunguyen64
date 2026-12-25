import {
  Attack, BodyPart, HeadPart, Hide, LegPart, PART, Parts, Sense, SLOTS, WeaponPart,
} from './parts';
import type { World } from './terrain';
import { MUT } from './mutations';

/** Toàn bộ đặc điểm vật lý của một loài. Không có chỉ số "lực chiến" nào ở đây. */
export interface Phys {
  mass: number;
  hide: Hide;
  shell: number;
  upkeep: number;
  countMul: number;
  blood: number;
  speed: number;
  /** Hệ số tốc độ trong bùn, trên băng, khi bơi. */
  mud: number;
  slip: number;
  swim: number;
  climb: boolean;
  dig: boolean;
  steady: boolean;
  legless: boolean;
  thinLegs: boolean;
  floats: boolean;
  air: boolean;
  gill: boolean;
  tolLow: number;
  tolHigh: number;
  sense: Sense;
  range: number;
  seeAll: boolean;
  noAmbush: boolean;
  attack: Attack;
  reach: number;
  cd: number;
  wound: number;
  bleed: number;
  pierce: boolean;
  venom: number;
  fly: boolean;
  frail: boolean;
  stamina: number;
  regen: number;
  camo: '' | 'all' | 'snow';
  toxic: number;
  spike: boolean;
  roar: boolean;
  fearless: boolean;
  undead: boolean;
  fireproof: boolean;
  flammable: number;
  frostproof: boolean;
  slick: boolean;
  tough: boolean;
  callus: boolean;
  clot: number;
  pack: boolean;
  moss: boolean;
  carrion: boolean;
  fury: boolean;
  rise: boolean;
  stunproof: boolean;
}

export interface Species {
  name: string;
  color: number;
  parts: Parts;
  muts: string[];
}

/** Thịt con to không dày gấp 8 lần con nhỏ dù nặng gấp 8. */
export const massScale = (m: number) => Math.sqrt(m / 3);

export function basePhys(parts: Parts): Phys {
  const b = PART[parts.body] as BodyPart;
  const h = PART[parts.head] as HeadPart;
  const l = PART[parts.legs] as LegPart;
  const w = PART[parts.weapon] as WeaponPart;
  const s = parts.special;
  // Con to phải nuôi bộ phận to hơn.
  const k = 0.55 + b.mass * 0.12;
  let upkeep = b.upkeep;
  for (const slot of SLOTS) if (slot !== 'body') upkeep += PART[parts[slot]].upkeep * k;

  const legs = l.id;
  const small = b.mass <= 1.5;
  const p: Phys = {
    mass: b.mass, hide: b.hide, shell: b.shell, upkeep, countMul: 1,
    blood: 380 * massScale(b.mass) * (b.mass <= 1 ? 0.92 : 1),
    speed: l.speed * b.speed,
    mud: legs === 'l_web' ? 1 : legs === 'l_slither' ? 0.92 : small ? 0.95 : legs === 'l_climb' ? 0.75 : b.mass >= 6 ? 0.36 : 0.55,
    slip: legs === 'l_climb' ? 1 : legs === 'l_pillar' ? 0.9 : legs === 'l_slither' ? 0.6 : legs === 'l_run' ? 0.62 : 0.8,
    swim: legs === 'l_web' ? 3 : legs === 'l_slither' ? 2.3 : s === 's_gill' ? 2.4 : 0,
    climb: legs === 'l_climb', dig: legs === 'l_dig', steady: legs === 'l_pillar',
    legless: legs === 'l_slither', thinLegs: legs === 'l_climb', floats: small,
    air: s !== 's_gill', gill: s === 's_gill',
    tolLow: b.tolLow, tolHigh: b.tolHigh,
    sense: h.sense, range: h.range, seeAll: false, noAmbush: h.id === 'h_many',
    attack: w.attack, reach: w.range, cd: w.cd, wound: w.wound, bleed: w.bleed, pierce: false, venom: 1,
    fly: s === 's_wing', frail: s === 's_wing',
    stamina: 100, regen: s === 's_regen' ? 2.1 : 0,
    camo: s === 's_camo' ? 'all' : '', toxic: s === 's_toxic' ? 1 : 0, spike: s === 's_spike', roar: s === 's_roar',
    fearless: h.id === 'h_skull', undead: false,
    fireproof: false, flammable: b.hide === 'fur' ? 1.7 : b.hide === 'slime' ? 0.45 : b.hide === 'stone' ? 0.45 : 1,
    frostproof: b.hide === 'fur', slick: b.hide === 'slime',
    tough: false, callus: false, clot: 1, pack: false, moss: false, carrion: false, fury: false, rise: false, stunproof: false,
  };
  // Con nhỏ có đòn nhỏ, con to có đòn to.
  p.wound *= 0.45 + 0.55 * massScale(b.mass);
  p.bleed *= 0.45 + 0.55 * massScale(b.mass);
  return p;
}

export function derive(sp: Pick<Species, 'parts' | 'muts'>): Phys {
  const p = basePhys(sp.parts);
  for (const m of sp.muts) MUT[m]?.apply(p, sp.parts);
  return p;
}

/** Hệ sinh thái nhiều loài tận dụng thức ăn tốt hơn. */
export const totalFood = (w: World, kinds = 1) => Math.max(40, 74 + w.life * 6 + w.food + 9 * (kinds - 1));

/** Thế giới trù phú cho quân đông, thế giới khắc nghiệt rèn ra con cứng cáp. */
export const hardiness = (w: World) => Math.max(0.7, Math.min(1.7, 1 + (4 - w.life) * 0.06 + w.hard));

export const MAX_PER_SPECIES = 26;

export function headcount(w: World, species: Pick<Species, 'parts' | 'muts'>[]): number[] {
  const share = totalFood(w, species.length) / Math.max(1, species.length);
  return species.map((s) => {
    const p = derive(s);
    return Math.max(1, Math.min(MAX_PER_SPECIES, Math.round((share / p.upkeep) * p.countMul)));
  });
}
