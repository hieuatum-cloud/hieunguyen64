export type Phase = 'lobby' | 'build' | 'prep' | 'battle' | 'done' | 'cancelled';

export interface Snap {
  code: string;
  seed: number;
  round: number;
  phase: Phase;
  elapsed: number;
  running: boolean;
  slot: 1 | 2;
  result: number | null;
  names: [string, string | null];
  here: [boolean, boolean];
  ready: [boolean, boolean];
  /** Đối thủ đã vắng bao lâu, tính bằng mili giây. */
  away: number;
  mine?: { build: unknown; posts: unknown };
  foe?: { build: unknown; posts: unknown };
}

export interface Ticket { code: string; token: string; slot: 1 | 2 }
export type ErrCode = 'notfound' | 'full' | 'present' | 'toobig';
export type Res<T> = T | { error: ErrCode };

export const isErr = <T,>(r: Res<T>): r is { error: ErrCode } => typeof r === 'object' && r !== null && 'error' in r;

export interface Backend {
  kind: 'online' | 'local';
  create(name: string): Promise<Res<Ticket>>;
  join(code: string, name: string): Promise<Res<Ticket>>;
  beat(t: Ticket, here: boolean, full: boolean): Promise<Res<Snap>>;
  save(t: Ticket, round: number, phase: Phase, build: unknown, posts: unknown, ready: boolean): Promise<Res<Snap>>;
  finish(t: Ticket, round: number, result: number): Promise<Res<Snap>>;
  cancel(t: Ticket): Promise<Res<Snap>>;
}

/** Lỗi cấu hình mà người cài đặt có thể tự sửa. */
export class SetupError extends Error {}
