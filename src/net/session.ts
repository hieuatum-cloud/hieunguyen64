import { Backend, ErrCode, Phase, SetupError, Snap, Ticket, isErr } from './backend';

const BEAT_MS = 1500;

export type Pause = null | 'foe' | 'me' | 'net';

/** Giữ liên lạc với phòng chơi: báo có mặt, đồng bộ đồng hồ, lưu và thử lại khi mất mạng. */
export class Session {
  snap: Snap | null = null;
  /** Dữ liệu đầy đủ lấy ở lần đổi giai đoạn gần nhất. */
  full: Snap | null = null;
  fatal: ErrCode | null = null;
  setup: string | null = null;
  private at = 0;
  private okAt = 0;
  private seq = 0;
  private applied = 0;
  private timer = 0;
  private dead = false;
  private pending: { round: number; phase: Phase; build: unknown; posts: unknown; ready: boolean } | null = null;
  private saving = false;
  private subs = new Set<() => void>();

  constructor(readonly api: Backend, readonly ticket: Ticket) {}

  start() {
    this.okAt = performance.now();
    document.addEventListener('visibilitychange', this.onVis);
    window.addEventListener('pagehide', this.onHide);
    window.addEventListener('online', this.onVis);
    void this.loop();
  }
  stop() {
    this.dead = true;
    clearTimeout(this.timer);
    document.removeEventListener('visibilitychange', this.onVis);
    window.removeEventListener('pagehide', this.onHide);
    window.removeEventListener('online', this.onVis);
    void this.api.beat(this.ticket, false, false).catch(() => {});
  }
  on(f: () => void) { this.subs.add(f); return () => void this.subs.delete(f); }
  private emit() { for (const f of this.subs) f(); }

  private onVis = () => { clearTimeout(this.timer); void this.loop(); };
  private onHide = () => { void this.api.beat(this.ticket, false, false).catch(() => {}); };

  private async loop() {
    if (this.dead) return;
    const here = document.visibilityState === 'visible';
    await this.call((full) => this.api.beat(this.ticket, here, full));
    if (this.dead || this.fatal) return;
    clearTimeout(this.timer);
    if (here) this.timer = window.setTimeout(() => void this.loop(), BEAT_MS);
  }

  private needFull() {
    return !this.full || !this.snap || this.full.phase !== this.snap.phase || this.full.round !== this.snap.round;
  }

  private async call(f: (full: boolean) => Promise<Snap | { error: ErrCode }>): Promise<boolean> {
    const id = ++this.seq;
    try {
      const r = await f(this.needFull());
      if (this.dead) return false;
      if (isErr(r)) {
        if (r.error === 'notfound') { this.fatal = r.error; this.emit(); }
        return false;
      }
      this.okAt = performance.now();
      this.setup = null;
      if (id < this.applied) return true;
      this.applied = id;
      this.snap = r;
      this.at = performance.now();
      if (r.mine) this.full = r;
      this.emit();
      // Vừa sang giai đoạn mới thì lấy ngay dữ liệu đầy đủ, không đợi nhịp sau.
      if (!r.mine && this.needFull()) void this.call(() => this.api.beat(this.ticket, document.visibilityState === 'visible', true));
      return true;
    } catch (e) {
      if (e instanceof SetupError) this.setup = e.message;
      this.emit();
      return false;
    }
  }

  /** Số mili giây đã trôi qua trong giai đoạn này, chỉ tính lúc có đủ hai người. */
  elapsed(): number {
    const s = this.snap;
    if (!s) return 0;
    return s.elapsed + (s.running && !this.paused() ? Math.min(2600, performance.now() - this.at) : 0);
  }

  paused(): Pause {
    const s = this.snap;
    if (!s || !['build', 'prep', 'battle'].includes(s.phase)) return null;
    if (document.visibilityState !== 'visible') return 'me';
    if (performance.now() - this.okAt > 6000) return 'net';
    if (!s.running) return 'foe';
    return null;
  }

  /** Lưu lựa chọn mới nhất. Mất mạng thì thử lại tới khi được. */
  save(phase: Phase, build: unknown, posts: unknown, ready: boolean) {
    if (!this.snap) return;
    this.pending = { round: this.snap.round, phase, build, posts, ready };
    void this.flush();
  }
  private async flush() {
    if (this.saving) return;
    this.saving = true;
    while (this.pending && !this.dead) {
      const p = this.pending;
      const ok = await this.call(() => this.api.save(this.ticket, p.round, p.phase, p.build, p.posts, p.ready));
      if (this.pending === p && ok) this.pending = null;
      if (!ok) await new Promise((r) => setTimeout(r, 1500));
      if (this.fatal) break;
    }
    this.saving = false;
  }

  async finish(result: number) {
    const round = this.snap?.round ?? 1;
    while (!this.dead && !this.fatal && this.snap?.phase === 'battle' && !(await this.call(() => this.api.finish(this.ticket, round, result))))
      await new Promise((r) => setTimeout(r, 1500));
  }
  cancel() { return this.call(() => this.api.cancel(this.ticket)); }
}
