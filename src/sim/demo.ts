import { act, autoFinish, randomDesign, startBuild } from '../game/build';
import { Rng, hash } from '../game/rng';
import { Battle, makeArmy } from './battle';

/** Hai thế giới ngẫu nhiên đánh nhau, làm cảnh nền cho trang chủ. */
export function randomPair(): Battle {
  const seed = (Math.random() * 1e9) | 0;
  const mk = (who: number) => {
    const r = new Rng(hash(seed, who));
    return makeArmy(autoFinish(act(startBuild(hash(seed, who, 3), who), { t: 'design', ...randomDesign(r) })), null);
  };
  return new Battle([mk(1), mk(2)], seed);
}
