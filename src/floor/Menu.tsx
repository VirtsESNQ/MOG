import { useEffect, useRef, useState } from 'react';
import { Gamepad2, LogOut, Map as MapIcon, Monitor, Play as PlayIcon } from 'lucide-react';
import { Seg, Toggle } from '../ui/kit.tsx';
import { setSetting, useStore } from '../lib/store.ts';
import { KEYS } from './controls.ts';
import { ROOMS, X0, X1, Z0, Z1 } from './plan.ts';
import { levels, type Level } from './tower';
import { WHAT } from './storeys';
import { STATIONS, type World } from './world.ts';
/** The menu of 3D mode, the card with all keys, and the plan you click to go somewhere. */
export type Page = 'menu' | 'go' | 'help';
const Cap = ({ k }: { k: string }) => <kbd data-wide={k.length > 1 || undefined}>{k}</kbd>;
export function Controls({ pad }: { pad: boolean }) {
  const s = useStore(x => x.s), [how, set] = useState<'keys' | 'pad'>(pad ? 'pad' : 'keys');
  return <div className="floorkeys"><Seg label="Controls for" value={how} onChange={set} options={[['keys', 'Mouse and keys'], ['pad', 'Gamepad']]} />
    <dl>{KEYS.filter(k => how === 'keys' || k[2]).map(([keys, what, p]) => <div key={what}><dt>{how === 'pad' ? <kbd data-wide>{p}</kbd> : keys.map((k, i) => <span key={k}>{i > 0 && k !== 'A' && k !== 'S' && k !== 'D' && <i>{k === '9' ? 'to' : 'or'}</i>}<Cap k={k} /></span>)}</dt><dd>{what}</dd></div>)}</dl>
    <div className="floorset">
      <label><span>Mouse speed<b className="num">{Math.round(s.floorSpeed * 100)}%</b></span><input type="range" min={.3} max={2.5} step={.05} value={s.floorSpeed} onChange={e => setSetting('floorSpeed', +e.target.value)} /></label>
      <label><span>Field of view<b className="num">{s.floorFov}°</b></span><input type="range" min={50} max={90} step={1} value={s.floorFov} onChange={e => setSetting('floorFov', +e.target.value)} /></label>
      <Toggle label="Always run, Shift walks" on={s.floorRun} onChange={v => setSetting('floorRun', v)} />
      <Toggle label="Camera moves with your steps" on={s.floorSway} onChange={v => setSetting('floorSway', v)} />
      <Toggle label="Swap up and down" on={s.floorInvert} onChange={v => setSetting('floorInvert', v)} />
    </div></div>;
}
/** The storey as a plan. A click on a room takes you there. */
function Plan({ w, go }: { w: World; go: (id: string) => void }) {
  const at = w.pos, here = w.tower ? null : w.here;
  return <svg className="floorplan" viewBox={`${X0 - .4} ${Z0 + 14} ${X1 - X0 + .8} ${Z1 - Z0 - 13.6}`} role="group" aria-label="Plan of the trading floor">
    {ROOMS.map(r => { const id = STATIONS.some(s => s.id === r.id) ? r.id : 'start', big = [...r.at].sort((a, b) => (b[2] - b[0]) * (b[3] - b[1]) - (a[2] - a[0]) * (a[3] - a[1]))[0]!, W = big[2] - big[0], words = r.id === 'club' ? ['?'] : W < 12 && r.l.length > 9 ? r.l.split(' ') : [r.l];
      return <g key={r.id} className="planroom" data-here={here === r.id || undefined} tabIndex={0} role="button" aria-label={`Go to ${r.id === 'club' ? 'the locked door' : r.l}`} onClick={() => go(r.id === 'club' ? 'library' : id)} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(id); } }}>
        {r.at.map((b, i) => <rect key={i} x={b[0] + .15} y={b[1] + .15} width={b[2] - b[0] - .3} height={b[3] - b[1] - .3} rx={.35} />)}
        {words.map((t, i) => <text key={t} x={big[0] + W / 2} y={(big[1] + big[3]) / 2 + .4 + (i - (words.length - 1) / 2) * 1.35}>{t}</text>)}</g>; })}
    {!w.tower && <g transform={`translate(${at.x} ${at.z}) rotate(${-w.yaw * 180 / Math.PI})`} className="planme"><path d="M0 -1.1 L.75 .8 L0 .4 L-.75 .8 Z" /></g>}
  </svg>;
}
export function Places({ w, place, level, close, leave, events }: { leave: () => void; w: World; place: (id: string) => void; level: (l: Level) => void; close: () => void; events: { name: string; ts: number }[] }) {
  const rooms = new Set<string>(ROOMS.map(r => r.id)), more = STATIONS.filter(s => !rooms.has(s.id) && s.id !== 'start' && s.l.length <= 18);
  return <div className="floorgo"><header><h2>Go somewhere</h2><span className="flex gap-2"><button onClick={leave}>Leave 3D mode</button><button onClick={close}>Close</button></span></header>
    <section><h3>Trading floor</h3><Plan w={w} go={place} /><div className="gochips">{more.map(s => <button key={s.id} onClick={() => place(s.id)}>{s.l}</button>)}</div>
      {events[0] && <p>Next in your calendar: {events[0].name}, in {Math.max(1, Math.ceil((events[0].ts - Date.now()) / 60000))} min</p>}</section>
    <section><h3>Lift</h3><div className="golift">{[...levels].reverse().map(l => <button key={l} aria-pressed={w.tower?.level === l} onClick={() => level(l)}><b>{l}</b><small>{WHAT[l]}</small></button>)}<button aria-pressed={!w.tower} onClick={() => place('start')}><b>Trading floor</b><small>Your screens, desk and staff</small></button></div></section></div>;
}
export function Menu({ page, set, w, resume, leave, desk, place, level, events }: { page: Page; set: (p: Page | null) => void; w: World; resume: () => void; leave: () => void; desk: () => void; place: (id: string) => void; level: (l: Level) => void; events: { name: string; ts: number }[] }) {
  const first = useRef<HTMLButtonElement>(null); useEffect(() => { first.current?.focus({ preventScroll: true }); }, [page]);
  return <div className="floormenu" role="dialog" aria-label={page === 'go' ? 'Go somewhere' : 'Menu'} onClick={e => { if (e.target === e.currentTarget) resume(); }}>
    {page === 'go' ? <Places w={w} place={place} level={level} close={resume} leave={leave} events={events} /> : <div className="floorpause"><nav>
      <button ref={first} className="main" onClick={resume}><PlayIcon size={18} />{page === 'help' ? 'Back to the floor' : 'Walk'}</button>
      <button onClick={() => set('go')}><MapIcon size={18} />Go somewhere</button>
      <button onClick={desk}><Monitor size={18} />Your desk</button>
      <button onClick={leave}><LogOut size={18} />Leave 3D mode</button>
      <p><Gamepad2 size={16} />A gamepad works too. Press any button on it.</p></nav><Controls pad={w.onPad} /></div>}
  </div>;
}
