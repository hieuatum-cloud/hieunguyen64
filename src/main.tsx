import '@fontsource/vt323/vietnamese-400.css';
import '@fontsource/vt323/latin-ext-400.css';
import '@fontsource/vt323/latin-400.css';
import '@fontsource/vt323/extra-400.css';
import '@fontsource/be-vietnam-pro/vietnamese-400.css';
import '@fontsource/be-vietnam-pro/latin-400.css';
import '@fontsource/be-vietnam-pro/vietnamese-600.css';
import '@fontsource/be-vietnam-pro/latin-600.css';
import './styles.css';
import { render } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { backend } from './config';
import type { Ticket } from './net/backend';
import { setTabTicket, tabTicket } from './net/tickets';
import { Home } from './ui/Home';
import { Room } from './ui/Room';

function fromLink(): { ticket: Ticket | null; invite: string } {
  const h = location.hash;
  const back = /^#\/tiep\/([A-Z]{5})\/([0-9a-f-]{36})\/([12])$/i.exec(h);
  if (back) return { ticket: { code: back[1].toUpperCase(), token: back[2], slot: Number(back[3]) as 1 | 2 }, invite: '' };
  const inv = /^#\/phong\/([A-Z]{5})$/i.exec(h);
  return { ticket: null, invite: inv ? inv[1].toUpperCase() : '' };
}

function App() {
  const [init] = useState(fromLink);
  const [invite, setInvite] = useState(init.invite);
  const [ticket, setTicket] = useState<Ticket | null>(() => init.ticket ?? (init.invite ? null : tabTicket()));
  useEffect(() => {
    setTabTicket(ticket);
    // Không để mã riêng nằm lại trên thanh địa chỉ.
    if (ticket && location.hash) history.replaceState(null, '', location.pathname + location.search);
  }, [ticket]);
  useEffect(() => {
    const f = () => { const l = fromLink(); if (l.ticket) setTicket(l.ticket); else if (l.invite) { setInvite(l.invite); setTicket(null); } };
    addEventListener('hashchange', f);
    return () => removeEventListener('hashchange', f);
  }, []);
  return ticket
    ? <Room key={ticket.token} api={backend} ticket={ticket} onHome={() => { setInvite(''); setTicket(null); }} />
    : <Home key={invite} api={backend} invite={invite} onEnter={setTicket} />;
}

render(<App />, document.getElementById('app')!);
