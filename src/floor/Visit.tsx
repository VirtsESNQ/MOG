import { useEffect, useState } from 'react';
import { Copy, DoorOpen, FileDown, Hand, LogOut, Send } from 'lucide-react';
import { FIGURES, readCode, type Level } from '../core/visit.ts';
import { exportFile } from '../lib/files.ts';
import { fileFor, floorEnd, here_, leaveVisit, letIn, openDoor, sayThere, sendAway, useVisit, visit, waveThere } from '../lib/visit.ts';
import { onPhone, setSetting, toast, useStore } from '../lib/store.ts';
import { Candle, lookOf } from '../ui/moods.tsx';
import type { Life } from './life.ts';
import type { World } from './world.ts';
/** Joins the connection to the people on the floor. */
export function useFriends(w: World | null, life: Life | null, note: (s: string) => void): void {
  const v = useVisit(), key = v.people.filter(p => p.in).map(p => p.id).join(), knocks = v.people.filter(p => !p.in).map(p => p.name).join(', ');
  useEffect(() => { w?.seat(v.people.filter(p => p.in).map(p => ({ id: p.id, name: p.name, look: lookOf(p.look) }))); }, [w, key]);
  useEffect(() => { if (!w || !life) return; floorEnd.at = (id, x, z, y) => w.guestAt(id, x, z, y); floorEnd.say = (id, s) => life.friend(id, s); floorEnd.wave = id => { const p = w.guests.get(id); if (p) { p.joy = 2.4; life.friend(id, 'Waves at you'); } }; return () => { floorEnd.at = floorEnd.say = floorEnd.wave = undefined; }; }, [w, life]);
  const live = v.mode === 'host' ? key !== '' : v.status === 'in'; useEffect(() => { if (!w || !live) return; let last = '', n = 0; const t = setInterval(() => { if (w.tower) return; const p = w.save(), k = `${p.x.toFixed(2)}|${p.z.toFixed(2)}|${p.yaw.toFixed(1)}`; if (k === last && ++n < 40) return; n = 0; last = k; here_(p.x, p.z, p.yaw); }, 160); return () => clearInterval(t); }, [w, live, key]);
  useEffect(() => { if (knocks) note(`${knocks} knocks at your door. Open Visit to let them in.`); }, [knocks]);
  // Whoever leaves the floor also ends the visit.
  useEffect(() => () => leaveVisit(), []);
}
export function VisitPanel({ close }: { close: () => void }) {
  const v = useVisit(), name = useStore(s => s.s.visitName), look = useStore(s => s.s.visitLook), net = useStore(s => s.f.account), [level, sl] = useState<Level>('r'), [code, sc] = useState(''), [line, si] = useState(''), [file, sf] = useState<{ code: string; left: number; n: number } | null>(null), [making, sm] = useState(false), ok = readCode(code);
  const make = async (): Promise<void> => { sm(true); try { const { html, ...f } = await fileFor(name, look, level); sf(f); if (!await exportFile('MOG visit.html', html) && !onPhone()) sf(null); } catch (e) { toast(e, 'error'); } finally { sm(false); } };
  const copy = (s: string): void => void navigator.clipboard.writeText(s).then(() => toast('Code copied'), e => toast(e, 'error'));
  const say = (): void => { sayThere(line); si(''); }, chat = <form className="visitsay" onSubmit={e => { e.preventDefault(); if (line.trim()) say(); }}><input aria-label="Say something" placeholder="Say something" maxLength={140} autoComplete="off" value={line} onChange={e => si(e.target.value)} /><button aria-label="Send"><Send size={15} /></button><button type="button" onClick={waveThere}><Hand size={15} />Wave</button></form>;
  return <section className="floorpanel visit" aria-label="Visit">
    <header>{v.mode === 'host' ? 'Your door is open' : v.status === 'in' ? `At ${v.host}’s` : 'Visit'}<button onClick={close}>Close</button></header>
    {v.error && <p role="alert" className="visitbad">{v.error}</p>}
    {!v.mode && <>
      <b>This is you</b><div className="visitme" role="radiogroup" aria-label="Your figure">{FIGURES.map(f => <button key={f} role="radio" aria-checked={look === f} aria-pressed={look === f} aria-label={f} onClick={() => setSetting('visitLook', f)}><Candle look={lookOf(f)} h={44} /></button>)}</div><input aria-label="Your name" placeholder="Your name" maxLength={24} value={name} onChange={e => setSetting('visitName', e.target.value)} />
      <b>Invite a friend to your floor</b><div className="visitlevel"><button aria-pressed={level === 'r'} onClick={() => sl('r')}>Only R<small>No dollars, no contracts</small></button><button aria-pressed={level === 'all'} onClick={() => sl('all')}>With dollars<small>Results and contracts too</small></button></div><p>They see trades, entries, exits, stops and small charts{net ? ' of the account you have chosen' : ' of all accounts'}. Never notes, feelings or account names.</p><button className="visitgo" disabled={!name.trim()} onClick={() => void openDoor(name, look, level)}><DoorOpen size={16} />Open my door</button>
      <b>Your friend has no MOG</b><p>Save a file and send it to them. It opens your floor in any browser, as it is right now. It is locked with a code, so send the code separately.</p><button className="visitgo" disabled={!name.trim() || making} onClick={() => void make()}><FileDown size={16} />{making ? 'Packing your floor' : 'Save file for the browser'}</button>{file && <><div className="visitcode"><b className="num">{file.code}</b><button onClick={() => copy(file.code)}><Copy size={15} />Copy</button></div><p>{file.n} trades are inside.{file.left > 0 && ` ${file.left} trades without a stop have no R and are left out.`} This code is shown only now.</p></>}
      <b>Go to a friend</b><form className="visitsay" onSubmit={e => { e.preventDefault(); void visit(code, name, look).catch(x => toast(x, 'error')); }}><input aria-label="Code of your friend" placeholder="XXXX-XXXX-XXXX" className="num" autoComplete="off" autoCapitalize="characters" spellCheck={false} value={code} onChange={e => sc(e.target.value.toUpperCase())} /><button disabled={!ok || !name.trim()}>Knock</button></form>
      {!name.trim() && <p>Write your name first.</p>}<p>Both computers connect directly, so each learns the internet address of the other. The relay ntfy.sh passes on two sealed notes, and a server of Cloudflare or Google tells each computer its own address.</p></>}
    {v.mode === 'host' && <><p>Give this code to your friend. Nobody sees anything before you let them in.</p><div className="visitcode"><b className="num">{v.code}</b><button onClick={() => copy(v.code)}><Copy size={15} />Copy</button></div>
      {v.people.map(p => <div className="visitrow" key={p.id}><Candle look={lookOf(p.look)} h={38} /><span><b>{p.name}</b><small>{p.in ? 'Is here' : 'Knocks at your door'}</small></span>{!p.in && <button className="visitgo" onClick={() => letIn(p.id)}>Let in</button>}<button onClick={() => sendAway(p.id)}>{p.in ? 'Send home' : 'No'}</button></div>)}{!v.people.length && <p role="status">Nobody here yet.</p>}
      {v.left > 0 && <p>{v.left} trades without a stop have no R and are left out.</p>}{v.people.some(p => p.in) && chat}<button onClick={leaveVisit}><LogOut size={15} />Close my door</button></>}
    {v.mode === 'guest' && (v.status === 'in' ? <><p>{v.trades.length ? `The walls show ${v.trades.length} trades of ${v.host}, ${v.money ? 'with dollars' : 'only in R'}. Nothing of it is saved here.` : 'The walls are being painted.'}</p>{v.made > 0 && <p>This is a file from {new Date(v.made).toLocaleDateString('en-US', { timeZone: 'America/New_York', month: 'long', day: 'numeric', year: 'numeric' })}.</p>}{v.people.map(p => <div className="visitrow" key={p.id}><Candle look={lookOf(p.look)} h={38} /><span><b>{p.name}</b><small>{p.id === 'host' ? 'Lives here' : 'Is visiting too'}</small></span></div>)}{!v.made && chat}<button onClick={leaveVisit}><LogOut size={15} />Go home</button></> : <><p role="status">{v.status === 'waiting' ? 'You are at the door. Wait until your friend lets you in.' : 'Looking for your friend'}</p><button onClick={leaveVisit}>Cancel</button></>)}
  </section>;
}
