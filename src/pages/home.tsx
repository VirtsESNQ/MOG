import { Suspense, lazy, useEffect, useMemo, useState, type ReactNode } from 'react';
import { ChevronRight, LayoutGrid } from 'lucide-react';
import { causes, lastDay, trust, verdict, within, type Cause, type Span } from '../core/plain.ts';
import { bars } from '../core/days.ts';
import { fromU } from '../core/money.ts';
import { drill, get, go, modal, openTrade, set as setStore, setSetting, toast, today, useBe, useCounted, useStore } from '../lib/store.ts';
import { day as fday, pl, plural, tone, usd } from '../lib/format.ts';
import { Btn, Inp, Menu, Page, Seg, cx, useNarrow, usePad } from '../ui/kit.tsx';
import { Board, EditBar, Gallery } from '../ui/board.tsx';
import { DEFAULT, phoneOf, upgrade, type Lay, type W } from '../lib/widgets.ts';
import { FeltRow, felt } from '../ui/felt.tsx';
import { Candle, lookOf } from '../ui/moods.tsx';
import { NO, YES } from '../ui/closing.ts';
import { Days } from '../ui/days.tsx';
import { Rod } from '../ui/solidviz.tsx';
import { usePending } from './check.tsx';
import { Focus, useClosable } from './close.tsx';
import { useBroken } from './edge.tsx';
import { First } from './first.tsx';
import { tradeName } from './trade.tsx';
const dash = () => import('./dashboard.tsx'), Figures = lazy(async () => ({ default: (await dash()).Figures })), Widget = lazy(async () => ({ default: (await dash()).Widget })), KeyFigures = lazy(async () => ({ default: (await dash()).KeyFigures }));
const IN: Record<Span, string> = { day: 'today', week: 'this week', month: 'this month', all: 'in total' };
/** One look, plain words first: how it is going. The key figures and charts follow, then what is still open, what costs and what makes money. */
export function Home() {
  const any = useStore(s => s.trades.length), all = useCounted(), F = useStore(s => s.F), be = useBe(), slim = useNarrow(), pad = usePad(), { broken } = useBroken(), d = today(), [span, so] = useState<Span>('day'), [, tick] = useState(0);
  useEffect(() => { const t = setInterval(() => tick(x => x + 1), 60000); return () => clearInterval(t); }, []);
  const ts = useMemo(() => within(all, span, d), [all, span, d]), before = useMemo(() => lastDay(all, d), [all, d]), v = useMemo(() => verdict(ts, be), [ts, be]), c = useMemo(() => causes(all, F, broken), [all, F, broken]), last = useMemo(() => [...all].sort((a, b) => b.entry_ts - a.entry_ts).slice(0, 14), [all]), total = useMemo(() => fromU(all.reduce((a, t) => a + t.net_u, 0)), [all]), row = useMemo(() => bars(all, span, d, slim ? 18 : 22), [all, span, d, slim]), top = Math.max(1, ...[...c.cost, ...c.earn].map(x => Math.abs(x.net)));
  const L = useStore(s => s.s.layouts), name: string = L.active ?? 'Overview', lists: Record<string, Lay> = { Overview: DEFAULT, ...L.list }, lay = useMemo(() => upgrade(lists[name] ?? DEFAULT), [L, name]), ed = useStore(s => s.edit), se = (edit: boolean): void => setStore({ edit }), items = useMemo(() => slim ? phoneOf(lay) : lay.items, [lay, slim]), [gal, sg] = useState(false), [nm, sn] = useState(''), [past, sp] = useState<W[][]>([]), jump = useStore(s => s.route.tab === 'numbers' ? s.route : null);
  const save = (x: Partial<Lay>, n = name): void => { const q = get().s.layouts; setSetting('layouts', { ...q, active: n, list: { ...q.list, [n]: { ...lay, ...x } } }); }, keep = (l: W[]): void => save(slim ? { phone: l } : { items: l }), put = (l: W[]): void => { sp(p => [...p.slice(-40), items]); keep(l); }, undo = (): void => { const l = past.at(-1); if (l) { sp(p => p.slice(0, -1)); keep(l); } };
  useEffect(() => sp([]), [name, slim]); useEffect(() => () => setStore({ edit: false }), []); useEffect(() => { if (!jump) return; const t = setTimeout(() => document.querySelector('[data-w=figures]')?.scrollIntoView({ block: 'start' }), 80); return () => clearTimeout(t); }, [jump]);
  const tools = <>{(Object.keys(lists).length > 1 || L.list?.Overview) && <Menu items={[...Object.keys(lists).map(n => ({ l: n, check: n === name, run: () => setSetting('layouts', { ...get().s.layouts, active: n }) })), null, { l: name === 'Overview' ? 'Reset to default' : 'Delete this layout', danger: true, run: () => { const q = get().s.layouts, { [name]: _x, ...r } = q.list ?? {}; setSetting('layouts', { ...q, active: 'Overview', list: r }); } }]}><button className="btn">{name}</button></Menu>}{!slim && !pad && <Btn icon={<LayoutGrid size={14} />} on={ed} onClick={() => se(!ed)}>Edit widgets</Btn>}</>;
  if (!any) return <First />;
  const latest = <div className="-mx-2.5">{last.map(t => <button key={t.id} type="button" className="item h-9" onClick={() => openTrade(t.id)}><span className="text-ink2 w-22 shrink-0">{fday(t.trading_date)}</span><span className="flex-1 truncate">{tradeName(t)}</span>{felt(t) && <FeltRow t={t} h={26} brief />}<span className={cx('num w-20 text-right shrink-0', tone(t.net_u))}>{t.status === 'open' ? 'Open' : pl(fromU(t.net_u))}</span></button>)}</div>;
  const what = v.mood === 'up' ? 'You’re up' : v.mood === 'down' ? 'You’re down' : 'You’re at zero', mood = !v.n ? lookOf('Tired') : v.mood === 'up' ? YES : v.mood === 'down' ? NO : lookOf('Neutral');
  const block = (id: string): ReactNode => { switch (id) {
    case 'today': return <section className="panel today" aria-label="How it is going"><div className="todaytext"><Seg<Span> label="Period" value={span} onChange={so} options={[['day', 'Today'], ['week', slim ? 'Week' : 'This week'], ['month', slim ? 'Month' : 'This month'], ['all', slim ? 'All' : 'All time']]} />
      <div className="todaysay">{v.n ? <><h1 className="text-[15px] font-normal! text-ink2">{what} {IN[span]}</h1><div className={cx('num todaynum', tone(v.net))}>{pl(v.net)}</div><Why v={v} /></> : <><h1 className="text-[26px] leading-tight">No trades {IN[span]}</h1>{span === 'day' && before.length ? <button type="button" className="text-left text-ink2 mt-1.5 -mx-2 px-2 py-1 rounded-lg hover:bg-hover" onClick={() => go('calendar', { id: before[0]!.trading_date })}>Last day, {fday(before[0]!.trading_date)}: <b className={cx('num', tone(sum(before)))}>{pl(sum(before))}</b></button> : <p className="text-ink2 mt-1.5">Pick a longer period above.</p>}</>}</div></div>
      <Days bars={row} figure={<Candle look={mood} h={slim ? 96 : 172} />} /></section>;
    case 'figures': return <Suspense fallback={<div className="panel h-[136px]" />}><Figures lay={lay} save={save} slim={slim} tools={tools} /></Suspense>;
    case 'todo': return <><div className="flex flex-wrap gap-(--gap) empty:hidden"><Next /><Focus className="flex-1 basis-80 min-w-0 min-h-12" /></div>{ed && <p className="wquiet panel">Unfinished days, quick checks and your focus appear here.</p>}</>;
    case 'balance': return <section className="panel balance h-full"><Side kind="cost" l={c.cost} top={top} total={total} /><Side kind="earn" l={c.earn} top={top} total={total} /><p className="hint balancefoot">From all your {plural(all.length, 'trade')}</p></section>;
    case 'recent': return latest; default: return <Widget id={id} unit={lay.unit ?? '$'} />; } };
  return <Page title="Home" bare>{ed && <EditBar slim={slim} undo={past.length > 0} onUndo={undo} onReset={() => put(slim ? phoneOf(DEFAULT) : DEFAULT.items)} onAdd={() => sg(true)} onDone={() => se(false)}><Suspense fallback={null}><KeyFigures lay={lay} save={save} /></Suspense><form className="flex gap-1.5" onSubmit={e => { e.preventDefault(); if (nm.trim()) { save({}, nm.trim()); sn(''); toast('Layout saved'); } }}><Inp className="w-36!" placeholder="Save as a layout" aria-label="Name of a new layout" value={nm} onChange={e => sn(e.target.value)} />{nm.trim() && <Btn onClick={() => { save({}, nm.trim()); sn(''); toast('Layout saved'); }}>Save</Btn>}</form></EditBar>}{ed && slim && <p className="text-ink2 px-1 pb-2">Hold a widget to move it. Pull a blue handle to resize it.</p>}
    <Board items={items} put={put} ed={ed} slim={slim} render={block} extra={id => id === 'recent' && <Btn v="gho" onClick={() => go('log')}>All trades<ChevronRight size={14} /></Btn>} onAdd={() => sg(true)} />
    {gal && <Gallery slim={slim} items={items} put={put} render={block} onClose={() => { sg(false); const id = items.at(-1)?.id; if (id && past.length && !past.at(-1)!.some(x => x.id === id)) setTimeout(() => document.querySelector(`[data-w=${id}]`)?.scrollIntoView({ block: 'center', behavior: 'smooth' }), 120); }} />}</Page>;
}
const sum = (ts: { net_u: number }[]): number => fromU(ts.reduce((a, t) => a + t.net_u, 0));
const Why = ({ v }: { v: ReturnType<typeof verdict> }) => <div className="mt-3"><p className="text-pretty">{v.wins} won, {v.losses} lost.{v.avgWin != null && ` A win brings ${usd(v.avgWin, { d: 0 })}`}{v.avgWin != null && v.avgLoss != null && ','}{v.avgLoss != null && `${v.avgWin == null ? ' A' : ' a'} loss costs ${usd(v.avgLoss, { d: 0 })}`}{(v.avgWin != null || v.avgLoss != null) && ' on average.'}</p>{v.why && <p className="text-ink2 mt-1 text-pretty">{v.why}</p>}</div>;
/** The one thing that is still open. Nothing is shown when there is nothing to do. */
function Next() {
  const close = useClosable(), n = usePending(); if (!close && !n) return null;
  return <section className="panel flex-[2] basis-80 min-w-0 flex items-center gap-4 px-5 py-3"><Candle look={lookOf(close ? 'Calm' : 'Excited')} h={48} /><div className="flex-1 min-w-0"><b className="block text-[15px]">{close ? `Close ${fday(close)}` : n === 1 ? 'How did your last trade feel?' : `How did ${n} trades feel?`}</b><span className="text-ink2">{close ? 'Takes about a minute.' : 'Tap how you felt. A few seconds each.'}</span></div><Btn v="pri" onClick={() => close ? modal('close', close) : modal('check')}>{close ? 'Close the day' : 'Start'}</Btn></section>;
}
const HEAD = { cost: ['Costs you money', 'Nothing stands out. No mistake, rule or habit loses clearly more than the rest.'], earn: ['Makes you money', 'Nothing stands out yet. More trades with a setup and a quick check will change that.'] } as const;
function Side({ kind, l, top, total }: { kind: 'cost' | 'earn'; l: Cause[]; top: number; total: number }) {
  const [a, ...rest] = l, [h, none] = HEAD[kind], show = (c: Cause) => (): void => drill(c.title, c.ids.map(id => ({ id }))), bar = (c: Cause): ReactNode => <span className="block mt-1.5"><Rod k={Math.abs(c.net) / top} m={kind === 'cost' ? 1 : 0} /></span>;
  return <div className="side2"><h2 className="text-[13px] text-ink2 font-medium!">{h}</h2>{!a ? <p className="text-ink2 mt-2">{none}</p> : <><button type="button" className="cause big" onClick={show(a)}><Candle look={a.face ? lookOf(a.face) : kind === 'cost' ? NO : YES} h={84} /><span className="min-w-0 flex-1"><span className="block text-[17px] leading-snug font-semibold text-balance">{a.title}</span><span className="block"><b className={cx('num text-[24px] leading-tight', tone(a.net))}>{pl(a.net)}</b> <span className="text-ink2 whitespace-nowrap">{plural(a.n, 'trade')}</span></span>{bar(a)}</span></button>
    <p className="mt-1 mb-3">{kind === 'cost' ? <>Without them you would be at <b className={tone(a.without)}>{pl(a.without)}</b> instead of <b className={tone(total)}>{pl(total)}</b>.</> : 'Do more of this.'} <span className="text-ink2">{trust(a)}</span></p>{rest.map(c => <button key={c.id} type="button" className="cause" onClick={show(c)}><span className="flex items-baseline gap-3"><span className="flex-1 truncate">{c.title}</span><span className="text-ink2 text-[12px]">{plural(c.n, 'trade')}</span><span className={cx('num w-22 text-right', tone(c.net))}>{pl(c.net)}</span></span>{bar(c)}</button>)}</>}</div>;
}
