/** Hiệu ứng âm thanh tổng hợp ngay trong trình duyệt, không cần tệp âm thanh. Không có nhạc nền. */
let ctx: AudioContext | null = null;
let out: GainNode | null = null;
let muted = false;
try { muted = localStorage.getItem('songgioi:mute') === '1'; } catch { /* bị chặn lưu trữ thì thôi */ }
const last: Record<string, number> = {};
let noiseBuf: AudioBuffer | null = null;

function boot() {
  if (ctx) { if (ctx.state === 'suspended') void ctx.resume(); return; }
  try {
    ctx = new AudioContext();
    out = ctx.createGain();
    out.gain.value = 0.5;
    const comp = ctx.createDynamicsCompressor();
    out.connect(comp).connect(ctx.destination);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  } catch { ctx = null; }
}
if (typeof window !== 'undefined') for (const e of ['pointerdown', 'click', 'touchend', 'keydown']) window.addEventListener(e, boot, { passive: true });

type Wave = OscillatorType;
function tone(f0: number, f1: number, dur: number, vol: number, type: Wave = 'square', delay = 0) {
  if (!ctx || !out) return;
  const t = ctx.currentTime + delay;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
  o.connect(g).connect(out);
  o.start(t); o.stop(t + dur + 0.02);
}
function noise(dur: number, vol: number, freq: number, q = 1, type: BiquadFilterType = 'bandpass', delay = 0, to = freq) {
  if (!ctx || !out || !noiseBuf) return;
  const t = ctx.currentTime + delay;
  const s = ctx.createBufferSource();
  s.buffer = noiseBuf; s.loop = true;
  const f = ctx.createBiquadFilter();
  f.type = type; f.Q.value = q;
  f.frequency.setValueAtTime(freq, t);
  f.frequency.exponentialRampToValueAtTime(Math.max(30, to), t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
  s.connect(f).connect(g).connect(out);
  s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.02);
}

const SFX = {
  tap: () => tone(320, 240, 0.05, 0.12),
  card: () => { noise(0.35, 0.3, 300, 0.7, 'lowpass', 0, 80); tone(92, 46, 0.6, 0.35, 'triangle'); tone(277, 138, 0.35, 0.08, 'square', 0.05); },
  evolve: () => { for (let i = 0; i < 5; i++) tone(130 * (1 + i * 0.25), 150 * (1 + i * 0.3), 0.12, 0.1, 'sawtooth', i * 0.06); noise(0.4, 0.12, 900, 3, 'bandpass', 0.1, 300); },
  create: () => { tone(65, 130, 0.7, 0.3, 'triangle'); tone(196, 392, 0.5, 0.08, 'square', 0.2); noise(0.6, 0.12, 200, 0.7, 'lowpass', 0, 900); },
  ready: () => { tone(146, 146, 0.18, 0.18, 'square'); tone(220, 220, 0.35, 0.18, 'square', 0.16); },
  tick: () => tone(880, 700, 0.04, 0.08),
  pause: () => { tone(220, 110, 0.35, 0.2, 'triangle'); },
  resume: () => { tone(110, 220, 0.3, 0.2, 'triangle'); },
  crash: () => { noise(1.6, 0.9, 500, 0.5, 'lowpass', 0, 40); tone(70, 24, 1.5, 0.7, 'sine'); noise(0.5, 0.3, 2400, 0.6, 'bandpass', 0.02, 300); },
  hit: () => { noise(0.08, 0.22, 700, 1, 'bandpass', 0, 250); tone(150, 70, 0.07, 0.12, 'triangle'); },
  block: () => { tone(1500, 900, 0.05, 0.05, 'square'); noise(0.04, 0.08, 4000, 2); },
  crack: () => { noise(0.22, 0.4, 2200, 0.8, 'bandpass', 0, 300); noise(0.12, 0.3, 3000, 1, 'bandpass', 0.07, 800); },
  fire: () => noise(0.5, 0.24, 500, 0.6, 'lowpass', 0, 1500),
  acid: () => { noise(0.4, 0.14, 3200, 2.5, 'bandpass', 0, 1200); tone(420, 160, 0.16, 0.06, 'sine'); },
  shock: () => { for (let i = 0; i < 4; i++) tone(900 + Math.random() * 1600, 120, 0.05, 0.1, 'sawtooth', i * 0.04); },
  frost: () => { tone(1900, 2600, 0.25, 0.04, 'sine'); noise(0.35, 0.12, 5200, 2, 'highpass'); },
  roar: () => { tone(120, 52, 0.8, 0.35, 'sawtooth'); noise(0.8, 0.3, 260, 1.2, 'bandpass', 0, 110); },
  die: () => { tone(200, 48, 0.32, 0.16, 'sawtooth'); noise(0.18, 0.12, 320, 0.8, 'lowpass'); },
  rise: () => { tone(48, 110, 0.9, 0.3, 'triangle'); noise(0.8, 0.1, 160, 1, 'lowpass', 0, 500); },
  dig: () => noise(0.25, 0.22, 240, 0.8, 'lowpass', 0, 90),
  charge: () => { tone(90, 40, 0.22, 0.35, 'triangle'); noise(0.15, 0.3, 500, 0.7, 'lowpass'); },
  win: () => { [147, 196, 247, 294].forEach((f, i) => tone(f, f, 0.5, 0.16, 'square', i * 0.16)); },
  lose: () => { [220, 196, 165, 110].forEach((f, i) => tone(f, f * 0.97, 0.55, 0.16, 'triangle', i * 0.2)); },
};
export type Sfx = keyof typeof SFX;

/** gap: khoảng cách tối thiểu giữa hai lần phát, để trăm cú đánh không thành tiếng ồn. */
export function play(k: Sfx, gap = 0) {
  if (muted) return;
  const now = performance.now();
  if (gap && now - (last[k] ?? -1e9) < gap) return;
  last[k] = now;
  boot();
  if (ctx?.state === 'running') SFX[k]();
}
export const isMuted = () => muted;
export function setMuted(m: boolean) {
  muted = m;
  try { localStorage.setItem('songgioi:mute', m ? '1' : '0'); } catch { /* bỏ qua */ }
}
