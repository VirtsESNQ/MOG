/** A visit without MOG: the trading floor as one file for any browser. It knows nothing until someone types the code. */
import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '../src/app.css';
import '../src/panes.css';
import '../src/narrow.css';
import '../src/pad.css';
import '../src/floor.css';
import './visit.css';
import { outside } from '../src/lib/db.ts';
/** There is no core here and no connection either: every question to the journal stays empty. */
outside.f = async c => { if (c === 'db_query') return []; if (c === 'db_batch') return 0; throw Error('This needs MOG on your computer.'); };
const { readCode } = await import('../src/core/visit.ts'), { leaveVisit, openFile, useVisit } = await import('../src/lib/visit.ts'), { set, useStore } = await import('../src/lib/store.ts'), { Floor } = await import('../src/pages/floor.tsx');
set(s => ({ ready: true, route: { page: 'floor' }, s: { ...s.s, floorTV: 0, network: false } }));
// Market data and live TV need MOG, so they cannot be turned on here
useStore.subscribe(x => { if (x.s.network) set(v => ({ s: { ...v.s, network: false } })); });
const sealed = document.getElementById('journal')?.textContent?.trim() ?? '';
function Gate() {
  const v = useVisit(), [code, sc] = useState(() => readCode(decodeURIComponent(location.hash.slice(1))) ?? ''), [bad, sb] = useState(''), [busy, sz] = useState(false), ok = !!readCode(code), route = useStore(s => s.route.page);
  useEffect(() => { if (route !== 'floor') { leaveVisit(); set({ route: { page: 'floor' }, back: [] }); } }, [route]);
  const go = async (): Promise<void> => { sb(''); sz(true); try { if (!await openFile(sealed, code)) sb('This code does not open this file. Ask your friend for the code they got with it.'); } catch (e) { sb(String((e as Error).message ?? e)); } finally { sz(false); } };
  if (v.status === 'in') return <Floor />;
  return <main className="gate"><form onSubmit={e => { e.preventDefault(); if (ok && !busy) void go(); }}>
    <h1>Visit a trading floor</h1><p>{sealed ? 'Type the code your friend sent you for this file.' : 'There is no journal in this page. Ask your friend to save the file again.'}</p>
    <label>Code<input className="num" autoFocus autoComplete="off" spellCheck={false} placeholder="XXXX-XXXX-XXXX" value={code} onChange={e => sc(e.target.value.toUpperCase())} /></label>
    <button className="in" disabled={!ok || busy || !sealed}>{busy ? 'Opening' : 'Go in'}</button>
    {bad && <p role="alert" className="bad">{bad}</p>}
    <small>Nothing is saved on this computer, and nothing is sent anywhere.</small>
  </form></main>;
}
createRoot(document.getElementById('root')!).render(<Gate />);
