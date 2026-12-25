import type { Ticket } from './backend';

/** Ghi nhớ các ván đang dở trên máy này để vào lại được. */
export interface Saved extends Ticket { name: string; foe: string | null; at: number; kind: string }
const K = 'songgioi:rooms';
const TAB = 'songgioi:tab';

const read = <T,>(s: Storage | undefined, k: string, d: T): T => {
  try { return JSON.parse(s?.getItem(k) ?? 'null') ?? d; } catch { return d; }
};
const write = (s: Storage | undefined, k: string, v: unknown) => { try { s?.setItem(k, JSON.stringify(v)); } catch { /* hết chỗ hoặc bị chặn */ } };

export const savedRooms = (kind: string): Saved[] =>
  read<Saved[]>(localStorage, K, []).filter((r) => r.kind === kind && r.at > Date.now() - 7 * 864e5);
export function remember(r: Saved) {
  write(localStorage, K, [r, ...read<Saved[]>(localStorage, K, []).filter((x) => x.token !== r.token)].slice(0, 12));
}
export function forget(token: string) {
  write(localStorage, K, read<Saved[]>(localStorage, K, []).filter((x) => x.token !== token));
}
/** Vé của riêng thẻ trình duyệt này: tải lại trang vẫn ở nguyên trong phòng. */
export const tabTicket = () => read<Ticket | null>(sessionStorage, TAB, null);
export const setTabTicket = (t: Ticket | null) => (t ? write(sessionStorage, TAB, t) : sessionStorage.removeItem(TAB));

export const cacheLog = (t: Ticket, round: number, log: unknown) => write(localStorage, `songgioi:log:${t.token}:${round}`, log);
export const cachedLog = (t: Ticket, round: number) => read<unknown[]>(localStorage, `songgioi:log:${t.token}:${round}`, []);
export const dropLog = (t: Ticket, round: number) => { try { localStorage.removeItem(`songgioi:log:${t.token}:${round}`); } catch { /* bỏ qua */ } };

export const myName = () => { try { return localStorage.getItem('songgioi:name') ?? ''; } catch { return ''; } };
export const setMyName = (n: string) => { try { localStorage.setItem('songgioi:name', n); } catch { /* bỏ qua */ } };
