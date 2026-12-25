import { execFileSync } from 'node:child_process';
import { describe, expect, test } from 'vitest';
import { Backend, Snap, Ticket, isErr } from '../src/net/backend';
import { LocalBackend } from '../src/net/local';
import { SupabaseBackend } from '../src/net/supabase';

/** Cùng một kịch bản chạy trên cả hai bản: bản thử trong trình duyệt và SQL thật.
 *  Để kiểm tra SQL: SG_URL, SG_KEY và SG_PSQL (chuỗi kết nối Postgres). */
type Rig = { b: Backend; skip: (ms: number) => void };

function localRig(): Rig {
  let t = 1_800_000_000_000;
  const m = new Map<string, string>();
  const st = { get: (k: string) => m.get(k) ?? null, set: (k: string, v: string) => void m.set(k, v), del: (k: string) => void m.delete(k), keys: () => [...m.keys()] };
  return { b: new LocalBackend(st, () => t), skip: (ms) => (t += ms) };
}
function sqlRig(): Rig {
  const b = new SupabaseBackend(process.env.SG_URL!, process.env.SG_KEY!);
  const mine: string[] = [];
  const create = b.create.bind(b);
  b.create = async (n) => { const r = await create(n); if (!isErr(r)) mine.push(r.code); return r; };
  return {
    b,
    // Lùi mốc thời gian lại, tương đương với việc chờ. Chỉ đụng vào phòng do chính bài kiểm tra này tạo.
    skip: (ms) => {
      const d = `interval '${ms} milliseconds'`;
      execFileSync('psql', [process.env.SG_PSQL!, '-qc', `update public.songgioi_rooms set last_tick=last_tick-${d}, seen1=seen1-${d}, seen2=seen2-${d}, updated_at=updated_at-${d} where code in (${mine.map((c) => `'${c}'`).join()})`]);
    },
  };
}
const ok = <T,>(r: T | { error: string }): T => { if (isErr(r as never)) throw new Error((r as { error: string }).error); return r as T; };

const rigs: [string, () => Rig][] = [['bản thử', localRig]];
if (process.env.SG_URL) rigs.push(['SQL thật', sqlRig]);

describe.each(rigs)('phòng chơi (%s)', (_n, rig) => {
  async function room() {
    const r = rig();
    const a = ok<Ticket>(await r.b.create('An'));
    const lob = ok<Snap>(await r.b.beat(a, true, false));
    expect(lob.phase).toBe('lobby');
    const c = ok<Ticket>(await r.b.join(a.code.toLowerCase(), 'Bình'));
    const s = ok<Snap>(await r.b.beat(c, true, false));
    expect(s.phase).toBe('build');
    expect(s.names).toEqual(['An', 'Bình']);
    return { ...r, a, c };
  }
  const near = (x: number, want: number) => { expect(x).toBeGreaterThanOrEqual(want - 5); expect(x).toBeLessThan(want + 1500); };

  test('người thứ ba không vào được, mã sai báo không thấy', async () => {
    const { b, a } = await room();
    expect(await b.join(a.code, 'X')).toEqual({ error: 'full' });
    expect(await b.join('ZZZZZ', 'X')).toEqual({ error: 'notfound' });
    expect(await b.beat({ ...a, token: '00000000-0000-0000-0000-000000000000' }, true, true)).toEqual({ error: 'notfound' });
  });

  test('đồng hồ chỉ chạy khi có đủ hai người', async () => {
    const { b, a, c, skip } = await room();
    await b.beat(a, true, false);
    skip(2000);
    near(ok<Snap>(await b.beat(a, true, false)).elapsed, 2000);
    // Bình khóa màn hình: dừng ngay ở cả hai máy.
    const away = ok<Snap>(await b.beat(c, false, false));
    expect(away.running).toBe(false);
    const e0 = away.elapsed;
    skip(3000);
    const p = ok<Snap>(await b.beat(a, true, false));
    expect(p.running).toBe(false);
    expect(p.here).toEqual([true, false]);
    expect(p.elapsed).toBe(e0);
    // Bình quay lại: chạy tiếp từ đúng chỗ cũ, không cộng thời gian vắng mặt.
    skip(600_000);
    await b.beat(a, true, false);
    const back = ok<Snap>(await b.beat(c, true, false));
    expect(back.running).toBe(true);
    expect(back.elapsed).toBe(e0);
    skip(1000);
    near(ok<Snap>(await b.beat(a, true, false)).elapsed, e0 + 1000);
  });

  test('mất mạng đột ngột: hết 8 giây im lặng thì dừng', async () => {
    const { b, a, skip } = await room();
    await b.beat(a, true, false);
    for (let i = 0; i < 5; i++) { skip(1500); await b.beat(a, true, false); }
    skip(1500);
    const s = ok<Snap>(await b.beat(a, true, false));
    expect(s.running).toBe(false);
    expect(s.away).toBeGreaterThan(8000);
  });

  test('không thấy thế giới của đối thủ trước khi tới lúc', async () => {
    const { b, a, c } = await room();
    await b.save(c, 1, 'build', ['bí mật'], null, true);
    let s = ok<Snap>(await b.beat(a, true, true));
    expect(s.foe).toEqual({ build: null, posts: null });
    expect(s.ready).toEqual([false, true]);
    // Đã bấm sẵn sàng thì không sửa được nữa.
    await b.save(c, 1, 'build', ['sửa trộm'], null, true);
    s = ok<Snap>(await b.save(a, 1, 'build', ['của An'], null, true));
    expect(s.phase).toBe('prep');
    expect(s.elapsed).toBe(0);
    expect(s.foe).toEqual({ build: ['bí mật'], posts: null });
    await b.save(c, 1, 'prep', null, ['chỗ nấp'], true);
    s = ok<Snap>(await b.beat(a, true, true));
    expect(s.foe!.posts).toBe(null);
    s = ok<Snap>(await b.save(a, 1, 'prep', null, ['chỗ An'], true));
    expect(s.phase).toBe('battle');
    expect(s.foe!.posts).toEqual(['chỗ nấp']);
    expect(s.mine).toEqual({ build: ['của An'], posts: ['chỗ An'] });
  });

  test('kết thúc trận, rồi cả hai đồng ý thì sang ván mới', async () => {
    const { b, a, c } = await room();
    for (const ph of ['build', 'prep'] as const) for (const t of [a, c]) await b.save(t, 1, ph, [1], [1], true);
    let s = ok<Snap>(await b.finish(a, 1, 1));
    expect([s.phase, s.result]).toEqual(['done', 1]);
    s = ok<Snap>(await b.finish(c, 1, 0));
    expect(s.result).toBe(1);
    await b.save(a, 1, 'done', null, null, true);
    const n = ok<Snap>(await b.save(c, 1, 'done', null, null, true));
    expect([n.phase, n.round, n.result]).toEqual(['build', 2, null]);
    expect(n.mine).toEqual({ build: null, posts: null });
    // Bản lưu cũ của ván trước không lọt sang ván mới.
    s = ok<Snap>(await b.save(a, 1, 'build', ['cũ'], null, true));
    expect(s.mine!.build).toBe(null);
  });

  test('chỉ hủy được khi đối thủ vắng đủ lâu, và không ai thua', async () => {
    const { b, a, skip } = await room();
    expect(await b.cancel(a)).toEqual({ error: 'present' });
    skip(31_000);
    await b.beat(a, true, false);
    const s = ok<Snap>(await b.cancel(a));
    expect([s.phase, s.result]).toEqual(['cancelled', null]);
  });

  test('ván giữ 7 ngày rồi mới xóa', async () => {
    const { b, a, skip } = await room();
    skip(6 * 864e5);
    await b.create('Dọn');
    expect(isErr(await b.beat(a, true, false))).toBe(false);
    skip(8 * 864e5);
    await b.create('Dọn');
    expect(await b.beat(a, true, false)).toEqual({ error: 'notfound' });
  });
});
