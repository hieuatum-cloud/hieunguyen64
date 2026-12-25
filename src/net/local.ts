import type { Backend, Phase, Res, Snap, Ticket } from './backend';

/** Bản chạy ngay trong trình duyệt, dùng để thử game bằng 2 cửa sổ trên cùng một máy
 *  khi chưa cài Supabase. Luật giống hệt supabase/schema.sql. */

interface Side { token: string; name: string; seen: number; here: boolean; build: unknown; posts: unknown; ready: boolean }
interface Room {
  code: string; seed: number; round: number; phase: Phase; elapsed: number; lastTick: number; running: boolean;
  result: number | null; sides: [Side, Side | null]; updated: number;
}

export interface Store { get(k: string): string | null; set(k: string, v: string): void; del(k: string): void; keys(): string[] }

const browserStore: Store = {
  get: (k) => localStorage.getItem(k),
  set: (k, v) => localStorage.setItem(k, v),
  del: (k) => localStorage.removeItem(k),
  keys: () => Object.keys(localStorage),
};

const ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ';
const PRE = 'songgioi:room:';
const WEEK = 7 * 864e5;

export class LocalBackend implements Backend {
  kind = 'local' as const;
  constructor(private st: Store = browserStore, private now: () => number = () => Date.now()) {}

  private async lock<T>(f: () => T): Promise<T> {
    const locks = typeof navigator !== 'undefined' ? navigator.locks : undefined;
    return locks ? await locks.request('songgioi', async () => f()) : f();
  }
  private load(code: string): Room | null {
    const s = this.st.get(PRE + code);
    return s ? (JSON.parse(s) as Room) : null;
  }
  private put(r: Room) { r.updated = this.now(); this.st.set(PRE + r.code, JSON.stringify(r)); }
  private side(name: string, fallback: string): Side {
    return { token: crypto.randomUUID(), name: name.trim().slice(0, 16) || fallback, seen: this.now(), here: true, build: null, posts: null, ready: false };
  }
  private present(s: Side | null) { return !!s && s.here && s.seen > this.now() - 8000; }

  private view(r: Room, slot: 1 | 2, full: boolean): Snap {
    const [a, b] = r.sides;
    const foe = slot === 1 ? b : a;
    const me = slot === 1 ? a : b!;
    const v: Snap = {
      code: r.code, seed: r.seed, round: r.round, phase: r.phase, elapsed: r.elapsed, running: r.running, slot, result: r.result,
      names: [a.name, b?.name ?? null], here: [this.present(a), this.present(b)], ready: [a.ready, !!b?.ready],
      away: this.present(foe) || !foe ? 0 : this.now() - foe.seen,
    };
    if (full) {
      v.mine = { build: me.build, posts: me.posts };
      v.foe = {
        build: ['prep', 'battle', 'done'].includes(r.phase) ? foe?.build ?? null : null,
        posts: ['battle', 'done'].includes(r.phase) ? foe?.posts ?? null : null,
      };
    }
    return v;
  }
  private who(t: Ticket): { r: Room; slot: 1 | 2 } | null {
    const r = this.load(t.code);
    if (!r) return null;
    if (r.sides[0].token === t.token) return { r, slot: 1 };
    if (r.sides[1]?.token === t.token) return { r, slot: 2 };
    return null;
  }

  create(name: string): Promise<Res<Ticket>> {
    return this.lock(() => {
      for (const k of this.st.keys()) if (k.startsWith(PRE)) {
        const r = JSON.parse(this.st.get(k)!) as Room;
        if (r.updated < this.now() - WEEK) this.st.del(k);
      }
      let code = '';
      do code = Array.from({ length: 5 }, () => ABC[Math.floor(Math.random() * ABC.length)]).join('');
      while (this.load(code));
      const a = this.side(name, 'Thần 1');
      this.put({
        code, seed: Math.floor(Math.random() * 2147483647), round: 1, phase: 'lobby', elapsed: 0, lastTick: this.now(),
        running: false, result: null, sides: [a, null], updated: 0,
      });
      return { code, token: a.token, slot: 1 as const };
    });
  }

  join(code: string, name: string): Promise<Res<Ticket>> {
    return this.lock((): Res<Ticket> => {
      const r = this.load(code.trim().toUpperCase());
      if (!r || r.phase === 'cancelled') return { error: 'notfound' };
      if (r.sides[1]) return { error: 'full' };
      const b = this.side(name, 'Thần 2');
      r.sides[1] = b;
      this.put(r);
      return { code: r.code, token: b.token, slot: 2 };
    });
  }

  beat(t: Ticket, here: boolean, full: boolean): Promise<Res<Snap>> {
    return this.lock((): Res<Snap> => {
      const w = this.who(t);
      if (!w) return { error: 'notfound' };
      const { r, slot } = w;
      const me = r.sides[slot - 1]!;
      me.here = here;
      me.seen = this.now();
      const both = this.present(r.sides[0]) && this.present(r.sides[1]);
      if (r.phase === 'lobby' && both) { r.phase = 'build'; r.elapsed = 0; }
      else if (r.running && both && ['build', 'prep', 'battle'].includes(r.phase)) r.elapsed += Math.min(4000, this.now() - r.lastTick);
      r.running = both;
      r.lastTick = this.now();
      this.put(r);
      return this.view(r, slot, full);
    });
  }

  save(t: Ticket, round: number, phase: Phase, build: unknown, posts: unknown, ready: boolean): Promise<Res<Snap>> {
    return this.lock((): Res<Snap> => {
      if (JSON.stringify(build ?? '').length > 30000 || JSON.stringify(posts ?? '').length > 4000) return { error: 'toobig' };
      const w = this.who(t);
      if (!w) return { error: 'notfound' };
      const { r, slot } = w;
      const me = r.sides[slot - 1]!;
      if (r.phase === phase && r.round === round && !me.ready) {
        if (phase === 'build') me.build = build ?? me.build;
        if (phase === 'prep') me.posts = posts ?? me.posts;
        me.ready = ready;
        const [a, b] = r.sides;
        if (a.ready && b?.ready && (r.phase === 'build' || r.phase === 'prep' || r.phase === 'done')) {
          if (r.phase === 'done') {
            r.round++; r.seed = Math.floor(Math.random() * 2147483647); r.result = null;
            for (const s of [a, b]) { s.build = null; s.posts = null; }
          }
          r.phase = r.phase === 'build' ? 'prep' : r.phase === 'prep' ? 'battle' : 'build';
          a.ready = false; b.ready = false; r.elapsed = 0; r.lastTick = this.now();
        }
        this.put(r);
      }
      return this.view(r, slot, true);
    });
  }

  finish(t: Ticket, round: number, result: number): Promise<Res<Snap>> {
    return this.lock((): Res<Snap> => {
      const w = this.who(t);
      if (!w) return { error: 'notfound' };
      const { r, slot } = w;
      if (r.phase === 'battle' && r.round === round) {
        r.phase = 'done'; r.result = result; r.sides[0].ready = false;
        if (r.sides[1]) r.sides[1].ready = false;
        this.put(r);
      }
      return this.view(r, slot, true);
    });
  }

  cancel(t: Ticket): Promise<Res<Snap>> {
    return this.lock((): Res<Snap> => {
      const w = this.who(t);
      if (!w) return { error: 'notfound' };
      const { r, slot } = w;
      if (r.phase !== 'lobby' && this.view(r, slot, false).away < 30000) return { error: 'present' };
      if (r.phase !== 'done') { r.phase = 'cancelled'; this.put(r); }
      return this.view(r, slot, false);
    });
  }
}
