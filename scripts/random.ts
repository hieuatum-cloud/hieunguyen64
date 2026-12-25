import { Build, act, autoFinish, randomDesign, startBuild } from '../src/game/build';
import { Rng, hash } from '../src/game/rng';

/** Một người chơi chọn bừa, dùng để thử nghiệm. */
export function randomBuild(seed: number, who: number): Build {
  const r = new Rng(hash(seed, who, 4242));
  let b = startBuild(seed, who);
  let g = 0;
  while (b.step !== 'done' && g++ < 100) {
    if (b.step === 'design') b = act(b, { t: 'design', ...randomDesign(r) });
    else if (b.step === 'card') b = act(b, { t: 'card', i: r.int(3) });
    else if (b.step === 'reshape') b = act(b, { t: 'reshape', s: 0, parts: randomDesign(r).parts });
    else b = act(b, { t: 'mut', i: r.int(b.muts.length) });
  }
  return autoFinish(b);
}
