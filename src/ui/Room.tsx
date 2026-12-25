import { useCallback, useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { isMuted, play, setMuted } from '../audio';
import { BUILD_MS, PREP_MS, RULES } from '../config';
import { Action, Build, ERAS, act, autoFinish, replay } from '../game/build';
import { derive } from '../game/phys';
import { hash } from '../game/rng';
import type { Backend, Snap, Ticket } from '../net/backend';
import { Session } from '../net/session';
import { cacheLog, cachedLog, dropLog, forget, remember } from '../net/tickets';
import { Battle, makeArmy } from '../sim/battle';
import { Post, cleanPosts, defaultPosts } from '../sim/move';
import { TEAM } from '../gfx/palette';
import { BattleScreen } from './BattleScreen';
import { BuildView } from './BuildView';
import { Codex } from './Codex';
import { PrepView } from './PrepView';
import { Result } from './Result';
import { Sheet, fmt, useTick } from './common';

interface Saved { v: number; log: Action[] }
const logOf = (x: unknown): Action[] => (x && typeof x === 'object' && Array.isArray((x as Saved).log) ? (x as Saved).log : []);
const rulesOf = (x: unknown): number | null => (x && typeof x === 'object' ? ((x as Saved).v ?? null) : null);

export function Room({ api, ticket, onHome }: { api: Backend; ticket: Ticket; onHome: () => void }) {
  const [, redraw] = useState(0);
  const s = useMemo(() => new Session(api, ticket), [api, ticket]);
  useEffect(() => {
    const off = s.on(() => redraw((x) => x + 1));
    s.start();
    return () => { off(); s.stop(); };
  }, [s]);
  useTick(500);

  const snap = s.snap;
  const full = s.full && snap && s.full.round === snap.round && s.full.phase === snap.phase ? s.full : null;
  const side = (ticket.slot - 1) as 0 | 1;
  const names: [string, string] = [snap?.names[0] ?? 'Thần 1', snap?.names[1] ?? 'Thần 2'];
  const foeName = names[1 - side];

  useEffect(() => {
    if (!snap) return;
    if (snap.phase === 'cancelled') forget(ticket.token);
    else remember({ ...ticket, name: snap.names[side] ?? '', foe: snap.names[1 - side], at: Date.now(), kind: api.kind });
  }, [snap?.phase, snap?.names[1 - side]]);

  // ── Xây thế giới ──
  const [build, setBuild] = useState<Build | null>(null);
  const [sent, setSent] = useState(false);
  const buildKey = useRef('');
  useEffect(() => {
    if (!full || full.phase !== 'build') return;
    const key = `${full.round}`;
    if (buildKey.current === key) return;
    buildKey.current = key;
    const a = logOf(full.mine?.build);
    const c = cachedLog(ticket, full.round) as Action[];
    const log = c.length > a.length && !full.ready[side] ? c : a;
    setBuild(replay(full.seed, ticket.slot, log));
    setSent(full.ready[side]);
  }, [full]);

  const push = useCallback((b: Build, ready: boolean) => {
    if (!s.snap) return;
    cacheLog(ticket, s.snap.round, b.log);
    s.save('build', { v: RULES, log: b.log }, null, ready);
  }, [s]);
  const onAct = (a: Action) => {
    if (!build || sent || s.paused()) return;
    const n = act(build, a);
    if (n === build) return;
    setBuild(n);
    push(n, false);
  };

  // ── Chuẩn bị ──
  const pair = useMemo(() => {
    if (!full?.foe?.build || !full.mine?.build) return null;
    const mine = autoFinish(replay(full.seed, ticket.slot, logOf(full.mine.build)));
    const foe = autoFinish(replay(full.seed, 3 - ticket.slot, logOf(full.foe.build)));
    return { mine, foe, foeRules: rulesOf(full.foe.build) };
  }, [full?.round, !!full?.foe?.build]);
  const [posts, setPosts] = useState<Post[] | null>(null);
  const [postsSent, setPostsSent] = useState(false);
  const prepKey = useRef('');
  useEffect(() => {
    if (!full || full.phase !== 'prep' || !pair) return;
    const key = `${full.round}`;
    if (prepKey.current === key) return;
    prepKey.current = key;
    const phys = pair.mine.species.map(derive);
    setPosts(full.mine?.posts ? cleanPosts(full.mine.posts, phys, pair.mine.world) : defaultPosts(phys, pair.mine.world));
    setPostsSent(full.ready[side]);
  }, [full, pair]);
  const savePosts = (p: Post[], ready: boolean) => { setPosts(p); s.save('prep', null, p, ready); };

  // ── Hết giờ thì tự chốt ──
  const phase = snap?.phase;
  const limit = phase === 'build' ? BUILD_MS : phase === 'prep' ? PREP_MS : 0;
  const left = limit ? limit - s.elapsed() : 0;
  const pause = s.paused();
  useEffect(() => {
    if (!limit || pause || left > 0) return;
    if (phase === 'build' && build && !sent) { const b = autoFinish(build); setBuild(b); setSent(true); push(b, true); }
    if (phase === 'prep' && posts && !postsSent) { setPostsSent(true); savePosts(posts, true); }
  });
  const lastTick = useRef(0);
  const sec = Math.ceil(left / 1000);
  if (limit && !pause && sec > 0 && sec <= 10 && sec !== lastTick.current && !(phase === 'build' ? sent : postsSent)) { lastTick.current = sec; play('tick'); }

  // ── Trận đấu ──
  const [stage, setStage] = useState<'play' | 'result' | 'replay'>('play');
  const makeBattle = () => {
    const f = s.full!;
    const mk = (b: Build, p: unknown) => makeArmy(b, p);
    const A = mk(pair!.mine, f.mine!.posts);
    const B = mk(pair!.foe, f.foe!.posts);
    return new Battle(side === 0 ? [A, B] : [B, A], hash(f.seed, f.round));
  };
  const battleRef = useRef<{ round: number; b: Battle } | null>(null);
  const inFight = (phase === 'battle' || phase === 'done') && full && pair && full.foe && full.mine;
  if (inFight && battleRef.current?.round !== full.round) {
    const b = makeBattle();
    battleRef.current = { round: full.round, b };
    // Quay lại khi trận đã xong từ trước: tính thẳng tới kết quả.
    if (phase === 'done') { while (!b.over) b.step(); if (stage !== 'result') setStage('result'); }
  }
  const [again, setAgain] = useState(false);
  const [rep, setRep] = useState<Battle | null>(null);
  useEffect(() => {
    if (phase !== 'build') return;
    battleRef.current = null;
    setStage('play'); setAgain(false); setPosts(null); setRep(null);
    prepKey.current = '';
    if (snap && snap.round > 1) dropLog(ticket, snap.round - 1);
  }, [phase, snap?.round]);

  // ── Tiếng báo khi dừng và chạy lại ──
  const was = useRef(pause);
  useEffect(() => { if (was.current !== pause) { play(pause ? 'pause' : 'resume'); was.current = pause; } }, [pause]);

  const [codex, setCodex] = useState(false);
  const [menu, setMenu] = useState(false);

  if (s.fatal) return <Notice title="Không tìm thấy ván này" text="Ván có thể đã quá 7 ngày hoặc mã phòng không đúng." onHome={() => { forget(ticket.token); onHome(); }} />;
  if (!snap) return <Notice title={s.setup ? 'Chưa kết nối được' : 'Đang kết nối'} text={s.setup ?? 'Đang tìm phòng của bạn. Nếu mạng chậm, game sẽ tự thử lại.'} onHome={onHome} />;
  if (snap.phase === 'cancelled') return <Notice title="Ván đã được hủy" text="Không ai thua. Hai thế giới trở về hư vô." onHome={onHome} />;
  if (snap.phase === 'lobby') return <Lobby snap={snap} local={api.kind === 'local'} onHome={onHome} onCancel={() => void s.cancel()} />;

  const fight = battleRef.current?.b;
  const mismatch = pair && pair.foeRules !== null && pair.foeRules !== RULES;
  const showPause = pause && !(phase === 'battle' && stage === 'result');

  return (
    <div class={`room ph-${phase}`}>
      <header class="bar">
        <div class="bar-who">
          {([0, 1] as const).map((i) => (
            <span class={`who${snap.here[i] ? '' : ' off'}`}><i style={{ background: TEAM[i] }} />{names[i]}{i === side && <small> (bạn)</small>}</span>
          ))}
        </div>
        <div class="bar-mid">
          {phase === 'build' && build && (
            <>
              <b class="num">{build.step === 'done' ? 'Đã đủ 12 thời kỳ' : build.species.length === 0 ? 'Khởi nguyên' : `Thời kỳ ${Math.min(build.era + 1, ERAS)}/${ERAS}`}</b>
              <span class="eras" aria-hidden="true">{Array.from({ length: ERAS }, (_, i) => <i class={i < build.era ? 'on' : i === build.era ? 'now' : ''} />)}</span>
            </>
          )}
          {phase === 'prep' && <b class="num">Chuẩn bị</b>}
          {(phase === 'battle' || phase === 'done') && <b class="num">{stage === 'result' ? 'Phán quyết' : stage === 'replay' ? 'Xem lại' : 'Trận quyết định'}</b>}
        </div>
        <div class="bar-end">
          {limit > 0 && <span class={`num clock${left < 60_000 ? ' hot' : ''}`} role="timer">{fmt(left)}</span>}
          <button class="btn quiet" onClick={() => setMenu(true)}>Menu</button>
        </div>
      </header>

      {mismatch ? (
        <Notice title="Hai máy đang chạy hai phiên bản khác nhau" text="Hãy tải lại trang trên cả hai máy. Ván chơi vẫn được giữ nguyên." onHome={onHome} />
      ) : phase === 'build' ? (
        build && <BuildView b={build} side={side} ready={sent || snap.ready[side]} foeReady={snap.ready[1 - side]} foeName={foeName} onAct={onAct}
          onReady={() => { setSent(true); push(build, true); }} />
      ) : phase === 'prep' ? (
        pair && posts && <PrepView mine={pair.mine} foe={pair.foe} side={side} posts={posts} setPosts={(p) => savePosts(p, false)} ready={postsSent || snap.ready[side]}
          foeReady={snap.ready[1 - side]} foeName={foeName} onReady={() => { setPostsSent(true); savePosts(posts, true); }} />
      ) : fight ? (
        stage === 'result' ? (
          <Result b={fight} winner={snap.result ?? fight.winner} me={side} names={names} ready={again || snap.ready[side]} foeReady={phase === 'done' && snap.ready[1 - side]}
            onAgain={() => { setAgain(true); s.save('done', null, null, true); }} onReplay={() => { setRep(makeBattle()); setStage('replay'); }} onHome={onHome} />
        ) : stage === 'replay' && rep ? (
          <BattleScreen key="replay" b={rep} session={null} names={names} me={side} onEnd={() => setStage('result')} />
        ) : (
          <BattleScreen key="live" b={fight} session={s} names={names} me={side} onOver={(w) => void s.finish(w)} onEnd={() => setStage('result')} />
        )
      ) : (
        <Notice title="Hai thế giới đang tiến lại gần nhau" text="Chờ một chút." />
      )}

      {showPause && <PauseVeil kind={pause} snap={snap} side={side} foeName={foeName} onCancel={() => void s.cancel()} onHome={onHome} />}
      {menu && (
        <Sheet title="Menu" onClose={() => setMenu(false)}>
          <Menu ticket={ticket} onCodex={() => { setMenu(false); setCodex(true); }} onHome={onHome} />
        </Sheet>
      )}
      {codex && <Sheet title="Luật tự nhiên" onClose={() => setCodex(false)}><Codex /></Sheet>}
    </div>
  );
}

function Notice({ title, text, onHome }: { title: string; text: string; onHome?: () => void }) {
  return (
    <main class="notice">
      <h1>{title}</h1>
      <p>{text}</p>
      {onHome && <button class="btn" onClick={onHome}>Về trang chủ</button>}
    </main>
  );
}

export function CopyBtn({ text, label, main }: { text: string; label: string; main?: boolean }) {
  const [ok, setOk] = useState('');
  return (
    <button class={`btn${main ? ' main' : ''}`} onClick={async () => {
      try { await navigator.clipboard.writeText(text); setOk('Đã sao chép'); } catch { prompt('Sao chép dòng này:', text); }
      setTimeout(() => setOk(''), 1800);
    }}>{ok || label}</button>
  );
}

const linkTo = (hash: string) => `${location.origin}${location.pathname}#${hash}`;

function Lobby({ snap, local, onHome, onCancel }: { snap: Snap; local: boolean; onHome: () => void; onCancel: () => void }) {
  const link = linkTo(`/phong/${snap.code}`);
  return (
    <main class="notice lobby">
      <p>Gửi mã này cho đối thủ</p>
      <h1 class="code" aria-label={`Mã phòng ${snap.code.split('').join(' ')}`}>{snap.code}</h1>
      <div class="row">
        <CopyBtn text={link} label="Sao chép link mời" main />
        <CopyBtn text={snap.code} label="Sao chép mã" />
      </div>
      <p class="lead">{local ? 'Bản thử trên một máy: mở link mời trong một cửa sổ khác của cùng trình duyệt này, rồi đặt hai cửa sổ cạnh nhau.' : 'Ván bắt đầu ngay khi cả hai cùng mở trang này.'}</p>
      <div class="row">
        <button class="btn quiet" onClick={onHome}>Về trang chủ</button>
        <button class="btn quiet" onClick={onCancel}>Hủy phòng</button>
      </div>
    </main>
  );
}

function PauseVeil({ kind, snap, side, foeName, onCancel, onHome }: { kind: 'foe' | 'me' | 'net'; snap: Snap; side: 0 | 1; foeName: string; onCancel: () => void; onHome: () => void }) {
  const [sure, setSure] = useState(false);
  const wait = Math.max(0, 30 - Math.floor(snap.away / 1000));
  const title = kind === 'net' ? 'Mất kết nối' : `${foeName} đã rời đi`;
  void side;
  return (
    <div class="veil" role="alertdialog" aria-modal="true" aria-label={title}>
      <div>
        <h1>{title}</h1>
        <p>{kind === 'net'
          ? 'Đồng hồ đã dừng. Game đang tự kết nối lại, bạn không cần làm gì.'
          : `Thời gian đã ngừng trôi ở cả hai thế giới. Khi ${foeName} quay lại, ván chơi tiếp tục đúng từ chỗ này.`}</p>
        {kind === 'foe' && (sure ? (
          <div class="row">
            <button class="btn main" onClick={onCancel}>Hủy ván, không ai thua</button>
            <button class="btn" onClick={() => setSure(false)}>Chờ tiếp</button>
          </div>
        ) : (
          <div class="row">
            <button class="btn" disabled={wait > 0} onClick={() => setSure(true)}>{wait > 0 ? `Hủy ván được sau ${wait} giây` : 'Hủy ván'}</button>
            <button class="btn quiet" onClick={onHome}>Về trang chủ</button>
          </div>
        ))}
        {kind === 'foe' && <p class="lead">Ván được giữ 7 ngày. Bạn cũng có thể đi nghỉ rồi hẹn nhau vào lại.</p>}
      </div>
    </div>
  );
}

function Menu({ ticket, onCodex, onHome }: { ticket: Ticket; onCodex: () => void; onHome: () => void }) {
  const [m, setM] = useState(isMuted());
  return (
    <div class="menu">
      <p>Mã phòng: <b class="num">{ticket.code}</b></p>
      <button class="btn" aria-pressed={!m} onClick={() => { setMuted(!m); setM(!m); if (m) play('tap'); }}>Âm thanh: {m ? 'tắt' : 'bật'}</button>
      <button class="btn" onClick={onCodex}>Luật tự nhiên</button>
      <CopyBtn text={linkTo(`/tiep/${ticket.code}/${ticket.token}/${ticket.slot}`)} label="Sao chép link riêng của bạn" />
      <p class="lead">Link riêng giúp bạn vào lại ván này từ máy khác. Đừng gửi cho đối thủ, vì ai có link này sẽ chơi thay bạn.</p>
      <button class="btn quiet" onClick={onHome}>Rời phòng, chơi tiếp sau</button>
    </div>
  );
}
