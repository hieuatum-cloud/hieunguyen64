import { Backend, Phase, Res, SetupError, Snap, Ticket } from './backend';

export class SupabaseBackend implements Backend {
  kind = 'online' as const;
  private base: string;
  constructor(url: string, private key: string) {
    this.base = url.trim().replace(/\/+$/, '').replace(/\/rest\/v1$/, '');
  }

  private async rpc<T>(fn: string, args: Record<string, unknown>, keepalive = false): Promise<T> {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 7000);
    try {
      const r = await fetch(`${this.base}/rest/v1/rpc/${fn}`, {
        method: 'POST',
        headers: { apikey: this.key, Authorization: `Bearer ${this.key}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(args),
        keepalive,
        signal: ctl.signal,
      });
      if (r.ok) return (await r.json()) as T;
      const body = await r.text();
      if (r.status === 401 || r.status === 403) throw new SetupError('Supabase từ chối khóa. Hãy kiểm tra lại VITE_SUPABASE_ANON_KEY.');
      if (r.status === 404 || body.includes('PGRST202')) throw new SetupError('Supabase chưa có các hàm của game. Hãy chạy tệp supabase/schema.sql trong SQL Editor.');
      throw new Error(`Máy chủ trả lỗi ${r.status}`);
    } finally {
      clearTimeout(timer);
    }
  }

  create(name: string) { return this.rpc<Res<Ticket>>('sg_create', { p_name: name }); }
  join(code: string, name: string) { return this.rpc<Res<Ticket>>('sg_join', { p_code: code, p_name: name }); }
  beat(t: Ticket, here: boolean, full: boolean) {
    return this.rpc<Res<Snap>>('sg_beat', { p_code: t.code, p_token: t.token, p_here: here, p_full: full }, !here);
  }
  save(t: Ticket, round: number, phase: Phase, build: unknown, posts: unknown, ready: boolean) {
    return this.rpc<Res<Snap>>('sg_save', {
      p_code: t.code, p_token: t.token, p_round: round, p_phase: phase, p_build: build ?? null, p_posts: posts ?? null, p_ready: ready,
    });
  }
  finish(t: Ticket, round: number, result: number) {
    return this.rpc<Res<Snap>>('sg_finish', { p_code: t.code, p_token: t.token, p_round: round, p_result: result });
  }
  cancel(t: Ticket) { return this.rpc<Res<Snap>>('sg_cancel', { p_code: t.code, p_token: t.token }); }
}
