import { useMemo, useRef, useState, type ReactNode } from 'react';
import { Check, GripVertical, LayoutGrid, MoveDiagonal2, Plus, Settings2, X } from 'lucide-react';
import type { Trade } from '../core/types.ts';
import { byExit, perf } from '../core/metrics.ts';
import { groupBy } from '../core/fields.ts';
import { insights } from '../core/insights.ts';
import { account } from '../core/rules.ts';
import { dow, hhmm, NY } from '../core/time.ts';
import { fromU } from '../core/money.ts';
import { KM, KPIS } from '../lib/kpi.ts';
import { drill, get, go, openTrade, set, setFilter, setSetting, today, useBalance, useBe, usePrev, useStore, useTrades, useAccTrades, here } from '../lib/store.ts';
import { goalState, useChecks, useSupport } from '../lib/discipline.ts';
import { day as fday, num, pl, plural, rr, tone, usd } from '../lib/format.ts';
import { Candle, lookOf } from '../ui/moods.tsx';
import { FeltRow, felt } from '../ui/felt.tsx';
import { Btn, Empty, Help, Inp, Menu, Pop, Seg, Tip, cx, narrow, useNarrow } from '../ui/kit.tsx';
import { None, type Unit } from '../ui/viz.tsx';
import { Balls, Curve, Fall, Results, Rod, Roll, Rows, Scores, Spread, Strokes, useTile } from '../ui/solidviz.tsx';
import { Podium } from '../ui/stage.tsx';
import type { Lay } from '../lib/widgets.ts';
import { useTx } from './accounts.tsx';
import { tradeName } from './trade.tsx';
import { FilterBar } from '../ui/filters.tsx';
type P = { ts: Trade[]; prev: Trade[] | null; unit: Unit };
const F = (id: string) => get().F.get(id)!, B = ({ ts, f, m }: { ts: Trade[]; f: string; m?: string }) => <Rows ts={ts} field={F(f)} {...m ? { metric: m } : {}} />;
const DRAW: Record<string, (p: P) => ReactNode> = {
  tape: p => <Strokes ts={p.ts} unit={p.unit} n={narrow() ? 40 : 60} />,
  equity: p => <Curve ts={p.ts} unit={p.unit} prev={p.prev} />,
  drawdown: p => <Fall ts={p.ts} unit={p.unit} />,
  daily: p => <Results ts={p.ts} unit={p.unit} />,
  weekly: p => <Results ts={p.ts} unit={p.unit} by="week" />,
  monthly: p => <Results ts={p.ts} unit={p.unit} by="month" />,
  rdist: p => <Spread ts={p.ts} />,
  heat: p => <Balls ts={p.ts} unit={p.unit} />,
  strategy: p => <B ts={p.ts} f="strategy" m={p.unit === 'R' ? 'totalR' : 'net'} />,
  weekday: p => <B ts={p.ts} f="weekday" />,
  direction: p => <B ts={p.ts} f="direction" />,
  seq: p => <B ts={p.ts} f="seq" m="avgR" />,
  mistakes: p => <B ts={p.ts.filter(t => t.mistakes.length)} f="mistakes" />,
  rolling: p => <Roll ts={p.ts} />,
  goals: () => <Goals />,
  rules: p => <Rules ts={p.ts} />,
  account: () => <Limits />,
  insights: p => <Patterns ts={p.ts} />,
  month: () => <Mini />,
  feel: p => <Feel ts={p.ts} />,
};
/** One chart or list for Home, always for the trades that match the filters. */
export function Widget({ id, unit }: { id: string; unit: Unit }) { const ts = useTrades(), prev = usePrev(); return DRAW[id]?.({ ts, prev, unit }) ?? null; }
/** The filters for all charts on Home with the key figures. */
export function Figures({ lay, save, slim, tools }: { lay: Lay; save: (x: Partial<Lay>) => void; slim: boolean; tools: ReactNode }) {
  const ts = useTrades(), prev = usePrev(), be = useBe(), bal = useBalance(), unit = lay.unit ?? '$', p = useMemo(() => perf(ts, { be_u: be, balance: bal }), [ts, be, bal]), pp = useMemo(() => prev ? perf(prev, { be_u: be, balance: bal }) : null, [prev, be, bal]);
  const figures = <div className="figs" style={{ gridTemplateColumns: slim ? 'repeat(2,minmax(0,1fr))' : lay.kpis.length > 1 ? `minmax(0,1.3fr) repeat(${Math.min(6, lay.kpis.length) - 1},minmax(0,1fr))` : '1fr' }}>{lay.kpis.map((id, i) => { const k = KM.get(id); if (!k) return null; const v = k.v(p), o = pp ? k.v(pp) : null; return <Tip key={id} text={k.h}><button onClick={() => drill(k.l, id === 'wins' || id === 'avgWin' ? ts.filter(t => t.net_u > be) : id === 'losses' || id === 'avgLoss' ? ts.filter(t => t.net_u < -be) : ts)} className={cx('text-left px-4 max-[1240px]:px-2.5 py-3 min-w-0 hover:bg-hover transition-colors', slim && !i && 'col-span-2!')}><div className="text-ink2 text-[12px] truncate">{k.l}</div><div className={cx('num leading-10 truncate', i ? 'text-[24px]' : 'text-[34px]', !slim && (i ? 'max-[1240px]:text-[18px]' : 'max-[1240px]:text-[23px]'), k.signed && tone(v))}>{k.f(v)}</div><div className="text-mute text-[11.5px] truncate h-4">{pp ? o == null ? 'No earlier value' : <><span className={k.up && v != null && v !== o ? (v - o) * k.up > 0 ? 'pos' : 'neg' : ''}>{v != null && v !== o ? v > o ? '▲' : '▼' : ''}</span> {k.f(o)} before</> : k.sub?.(p)}</div></button></Tip>; })}</div>;
  return <section className="panel h-full" aria-label="Your numbers"><div className="flex flex-wrap items-center gap-2 pl-5 pr-2 pt-2 pb-1"><h2 className="text-[15px] mr-2">Your numbers</h2><FilterBar /><span className="flex-1" /><Seg label="Unit" value={unit} onChange={u => save({ unit: u })} options={[['$', '$'], ['R', 'R']]} />{tools}</div>
    {ts.length > 0 ? figures : <div className="flex items-center gap-3 px-5 pt-1 pb-4"><span className="text-ink2">No trades match these filters.</span><Btn onClick={() => setFilter({ range: 'all', account: '', instrument: '', strategy: '' })}>Clear filters</Btn></div>}</section>;
}
/** The key figures to choose from, for the bar shown while editing. */
export const KeyFigures = ({ lay, save }: { lay: Lay; save: (x: Partial<Lay>) => void }) => <Pop align="end" w={300} trigger={<button className="btn">Key figures</button>}>{KPIS.map(k => <label key={k.id} className="item"><input type="checkbox" checked={lay.kpis.includes(k.id)} onChange={e => save({ kpis: e.target.checked ? [...lay.kpis, k.id] : lay.kpis.filter(x => x !== k.id) })} />{k.l}</label>)}</Pop>;
function Feel({ ts }: { ts: Trade[] }) { const dict = useStore(s => s.dicts.labels), l = useMemo(() => { const m = new Map<string, Trade[]>(); for (const t of ts) if (t.status === 'closed') for (const e of t.emo_before) (m.get(e) ?? m.set(e, []).get(e)!).push(t); return [...m].map(([e, x]) => ({ n: dict.get(e) ?? e, x, net: fromU(x.reduce((a, t) => a + t.net_u, 0)) })).sort((a, b) => b.net - a.net); }, [ts, dict]); return l.length ? <Podium min={84} l={l.map(r => ({ k: r.n, name: r.n, v: r.net, text: <span className={tone(r.net)}>{pl(r.net)}</span>, sub: plural(r.x.length, 'trade'), look: lookOf(r.n), open: () => drill(r.n, r.x) }))} /> : <None>No feeling recorded for these trades. The quick check takes a few seconds each.</None>; }
function Goals() { const s = useSupport(), all = useStore(x => x.trades); if (!s) return null; const g = s.goals.filter(x => x.active); return g.length ? <div className="space-y-3">{g.map(x => { const y = goalState(x, all, s); return <Goal key={x.id} name={x.name} v={y.def.f(y.v)} target={y.def.f(x.target)} frac={y.frac} done={y.done} dir={y.def.dir} />; })}</div> : <Empty title="No goals set" icon={<Candle look={lookOf('Focused')} h={72} />} action={<Btn onClick={() => go('risk', { tab: 'goals' })}>Set a goal</Btn>}>Process goals work best: things you control.</Empty>; }
export const Goal = ({ name, v, target, frac, done, dir }: { name: string; v: string; target: string; frac: number; done: boolean; dir: number }) => <div><div className="flex justify-between gap-3 mb-1"><span className="truncate">{name}</span><span className="text-ink2 whitespace-nowrap">{v} {dir > 0 ? 'of' : 'of at most'} {target}</span></div><Rod k={frac} m={dir > 0 ? done ? 0 : 2 : done ? 2 : 1} /></div>;
function Rules({ ts }: { ts: Trade[] }) { const { days } = useChecks(ts), sc = days.filter(d => d.score != null), l = sc.slice(-20), bad = useMemo(() => { const m = new Map<string, number>(); for (const d of days) for (const c of d.checks) if (c.pass === false) m.set(c.rule.name, (m.get(c.rule.name) ?? 0) + 1); return [...m].sort((a, b) => b[1] - a[1]).slice(0, 3); }, [days]); if (!sc.length) return <None>No rule could be checked for these days.</None>; return <div className="flex flex-col h-full"><div className="flex items-baseline gap-2"><span className="num text-[28px] leading-8">{num(sc.reduce((a, d) => a + d.score!, 0) / sc.length, 0)}%</span><span className="text-ink2">over {plural(sc.length, 'day')}</span></div><div className="flex-1 min-h-20 my-1"><Scores l={l as { day: string; score: number }[]} /></div>{bad.map(([n, c]) => <div key={n} className="flex justify-between gap-2 text-ink2 h-6"><span className="truncate">{n}</span><span className="whitespace-nowrap">{plural(c, 'day')}<span className="wlong"> broken</span></span></div>)}</div>; }
function Limits() { const acc = useStore(s => s.accounts), f = useStore(s => s.f.account), all = useStore(s => s.trades), tx = useTx(), l = acc.filter(a => !a.archived && (f ? a.id === f : a.rules?.maxDrawdown || a.rules?.dailyLoss)).slice(0, 3); return l.length ? <div className="space-y-4">{l.map(a => { const s = account(all.filter(t => t.account_id === a.id), tx.filter(x => x.account_id === a.id) as any, a.starting_balance_u, a.rules); return <button key={a.id} className="block w-full text-left" onClick={() => go('accounts', { id: a.id })}><div className="flex justify-between"><b className="truncate">{a.name}</b><span>{usd(s.balance)}</span></div>{s.failed ? <div className="text-loss mt-1">{s.failed}</div> : s.buffer != null ? <Goal name="Drawdown room left" v={usd(s.buffer)} target={usd(a.rules.maxDrawdown)} frac={Math.max(0, Math.min(1, s.buffer / a.rules.maxDrawdown))} done={false} dir={1} /> : <div className="text-ink2">No drawdown limit set</div>}</button>; })}</div> : <Empty title="No account limits set" action={<Btn onClick={() => go('accounts')}>Open Accounts</Btn>}>Enter your account rules to follow the remaining room.</Empty>; }
function Patterns({ ts }: { ts: Trade[] }) { const F_ = useStore(s => s.F), l = useMemo(() => insights(ts, F_), [ts, F_]); return l.length ? <div className="-mx-2">{l.slice(0, 6).map(i => <button key={i.id} className="item items-start! py-1.5!" onClick={() => drill(i.title, ts.filter(t => i.ids.includes(t.id)))}><span className="flex-1"><span className="block">{i.title}</span><span className="hint">{i.detail} {plural(i.n, 'trade')}</span></span><span className={cx('chip', i.level === 'Supported' && 'text-ink!')}>{i.level}</span></button>)}</div> : <None>{byExit(ts).length < 20 ? `Patterns need at least 20 closed trades. You have ${byExit(ts).length}.` : 'No clear difference found in these trades.'}</None>; }
function Mini() { const tile = useTile(), ts = useAccTrades(), t = today(), m = t.slice(0, 7), by = useMemo(() => new Map(groupBy(ts.filter(x => x.trading_date.startsWith(m) && x.status === 'closed'), get().F.get('date')!)), [ts, m]), n = new Date(Date.UTC(+m.slice(0, 4), +m.slice(5), 0)).getUTCDate(), off = (dow(m + '-01') + 6) % 7; return <div className="grid grid-cols-7 gap-1 text-[11px]">{['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((x, i) => <span key={i} className="text-mute text-center">{x}</span>)}{Array.from({ length: off }, (_, i) => <span key={'e' + i} />)}{Array.from({ length: n }, (_, i) => { const d = `${m}-${String(i + 1).padStart(2, '0')}`, l = by.get(d), v = l ? l.reduce((a, x) => a + x.net_u, 0) : 0; return <button key={d} onClick={() => go('calendar', { id: d })} className={cx('h-10 rounded-[3px] bg-bg2 text-left px-1.5 pt-0.5 leading-tight', d === t && 'outline outline-accent')} style={l ? tile(v >= 0 ? 0 : 1, .12) : undefined}>{i + 1}{l && <span className="block text-[10px] truncate">{pl(fromU(v), 0)}</span>}</button>; })}</div>; }
