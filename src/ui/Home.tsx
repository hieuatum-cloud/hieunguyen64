import { useState } from 'preact/hooks';
import { play } from '../audio';
import { randomPair } from '../sim/demo';
import type { Backend, Ticket } from '../net/backend';
import { SetupError, isErr } from '../net/backend';
import { forget, myName, savedRooms, setMyName } from '../net/tickets';
import { Backdrop } from './BattleScreen';
import { Codex } from './Codex';
import { Sheet } from './common';

const ERR = { notfound: 'Không có phòng nào mang mã này.', full: 'Phòng này đã đủ hai người.', present: '', toobig: '' };

export function Home({ api, invite, onEnter }: { api: Backend; invite: string; onEnter: (t: Ticket) => void }) {
  const [name, setName] = useState(myName());
  const [code, setCode] = useState(invite);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [codex, setCodex] = useState(false);
  const [rooms, setRooms] = useState(() => savedRooms(api.kind));

  const run = async (f: () => ReturnType<Backend['create']>) => {
    if (busy) return;
    setBusy(true); setErr('');
    setMyName(name.trim());
    try {
      const r = await f();
      if (isErr(r)) {
        // Đã có ghế trong phòng này thì vào lại ghế cũ.
        const old = rooms.find((x) => x.code === code.trim().toUpperCase());
        if (r.error === 'full' && old) { onEnter(old); return; }
        setErr(ERR[r.error]);
      } else { play('create'); onEnter(r); }
    } catch (e) {
      setErr(e instanceof SetupError ? e.message : 'Không kết nối được. Kiểm tra mạng rồi thử lại.');
    } finally { setBusy(false); }
  };

  return (
    <div class="home">
      <Backdrop make={randomPair} />
      <main>
        <h1><span>Song</span> <span>Giới</span></h1>
        <p class="tag">Hai vị thần. Hai thế giới. Chỉ một nơi được tồn tại.</p>

        <div class="gate">
          <label class="field">
            <span>Tên của bạn</span>
            <input value={name} maxLength={16} placeholder="Ví dụ: Lạc" autocomplete="nickname" onInput={(e) => setName(e.currentTarget.value)} />
          </label>
          <form class="join" onSubmit={(e) => { e.preventDefault(); if (code.trim()) void run(() => api.join(code, name)); }}>
            <label class="field">
              <span>Mã phòng</span>
              <input class="num" value={code} maxLength={5} autocapitalize="characters" autocomplete="off" spellcheck={false} placeholder="ABCDE"
                onInput={(e) => setCode(e.currentTarget.value.toUpperCase().replace(/[^A-Z]/g, ''))} />
            </label>
            <button class={`btn${invite ? ' main' : ''}`} disabled={busy || code.length !== 5}>Vào phòng</button>
          </form>
          <button class={`btn big${invite ? '' : ' main'}`} disabled={busy} onClick={() => void run(() => api.create(name))}>Tạo phòng mới</button>
          {err && <p class="con" role="alert">{err}</p>}
        </div>

        {rooms.length > 0 && (
          <section class="unfinished">
            <h2>Ván đang dở</h2>
            <ul>
              {rooms.map((r) => (
                <li>
                  <button class="btn" onClick={() => onEnter(r)}><b class="num">{r.code}</b> {r.foe ? `với ${r.foe}` : 'chưa có đối thủ'}</button>
                  <button class="btn quiet" aria-label={`Bỏ ván ${r.code} khỏi danh sách`} onClick={() => { forget(r.token); setRooms(savedRooms(api.kind)); }}>Bỏ</button>
                </li>
              ))}
            </ul>
          </section>
        )}

        {api.kind === 'local' && (
          <p class="setup">Bản thử trên một máy. Muốn chơi qua mạng, hãy nối Supabase theo hướng dẫn trong tệp README.md.</p>
        )}
        <button class="btn quiet" onClick={() => setCodex(true)}>Luật tự nhiên</button>
      </main>
      {codex && <Sheet title="Luật tự nhiên" onClose={() => setCodex(false)}><Codex /></Sheet>}
    </div>
  );
}
