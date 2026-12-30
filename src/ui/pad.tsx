/** What only the iPad has: its top bar and the film strip of trades. The menu is the one of the Mac, folded and with bigger targets. */
import { useMemo, useState, type ReactNode } from 'react';
import { Box, Check, ChevronLeft, Filter, LayoutGrid, Plus, Search } from 'lucide-react';
import * as P from '@radix-ui/react-popover';
import type { Trade } from '../core/types.ts';
import { fromU } from '../core/money.ts';
import { day, pl, tm, tone } from '../lib/format.ts';
import { NOACC, isMain, title } from '../lib/keys.ts';
import { go, goBack, modal, set, setFilter, useStore } from '../lib/store.ts';
import { CloseBtn } from '../pages/close.tsx';
import { tradeName } from '../pages/trade.tsx';
import { felt, moodOf } from './felt.tsx';
import { Candle, lookOf } from './moods.tsx';
import { Btn, Sel, center, cx } from './kit.tsx';
import { FilterForm, useFilterState } from './narrow.tsx';
export function PadTop({ ranges, chip, status }: { ranges: [string, string][]; chip: ReactNode; status: ReactNode }) {
  const { f, accounts, back, route, trades, edit } = useStore(), { on, local } = useFilterState(), [open, so] = useState(false), t = route.id && route.page === 'review' ? trades.find(x => x.id === route.id) : null, deep = back.length > 0 && (!isMain(route.page) || route.page === 'review') && route.page !== 'more';
  return <header className="chrome padtop shrink-0 border-b"><div className="flex items-center h-[60px] px-3 gap-2 min-w-0">{deep && <button type="button" className="btn gho ico" aria-label="Back" onClick={goBack}><ChevronLeft size={24} /></button>}<h1 className={cx('min-w-0 truncate text-[21px] font-semibold tracking-[-.01em]', !deep && 'pl-2')}>{title(route.page)}{t && <span className="text-ink2 font-normal text-[16px] ml-3">{day(t.trading_date)}</span>}</h1><span className="flex-1" />
    {!NOACC.includes(route.page) && accounts.length > 1 && <Sel className="max-w-44" clear="All accounts" label="Account" value={f.account} onChange={account => setFilter({ account })} options={accounts.map(a => ({ v: a.id, l: a.name, hint: a.archived ? 'Archived' : undefined }))} />}
    {!local && <P.Root open={open} onOpenChange={so}><P.Trigger asChild><button type="button" className="btn relative" aria-label={on ? `Filters, ${on} active` : 'Filters'}><Filter size={17} /><span>{f.range === 'all' ? 'Filters' : ranges.find(x => x[0] === f.range)?.[1] ?? 'Filters'}</span>{on > 0 && <span className="size-2 rounded-full bg-accent" />}</button></P.Trigger><P.Portal><P.Content align="end" sideOffset={8} collisionPadding={12} className="pop p-5 w-[360px]" onOpenAutoFocus={e => e.preventDefault()}><FilterForm ranges={ranges} done={() => so(false)} /></P.Content></P.Portal></P.Root>}
    <CloseBtn />{chip}{status}{route.page === 'home' && trades.length > 0 && <button type="button" className={edit ? 'btn pri' : 'btn gho ico'} aria-pressed={edit} aria-label={edit ? 'Done editing widgets' : 'Edit widgets'} onClick={() => set({ edit: !edit })}>{edit ? <><Check size={17} />Done</> : <LayoutGrid size={19} />}</button>}<Btn v="gho" tip="3D mode" icon={<Box size={19} />} onClick={() => go('floor')} /><Btn v="gho" tip="Search" icon={<Search size={19} />} onClick={() => modal('palette')} /><Btn v="pri" icon={<Plus size={18} />} onClick={() => modal('entry')}>Add trade</Btn></div></header>;
}
/** Every trade as a small frame, like the strip under a photo. One tap changes the chart. */
export function FilmStrip({ list, id, blind, pick }: { list: Trade[]; id: string; blind: boolean; pick: (id: string) => void }) {
  const i = list.findIndex(x => x.id === id), a = Math.max(0, i - 40), shown = useMemo(() => list.slice(a, i + 41), [list, a, i]);
  return <nav className="film panel" aria-label="Trades">{shown.map((t, k) => { const first = t.trading_date !== shown[k - 1]?.trading_date; return <button key={t.id} type="button" ref={t.id === id ? center : undefined} data-on={t.id === id} data-first={first || undefined} aria-current={t.id === id || undefined} aria-label={`${tradeName(t)}, ${day(t.trading_date)}${blind ? '' : `, ${pl(fromU(t.net_u))}`}`} onClick={() => pick(t.id)}><span className={cx(!felt(t) && 'opacity-40')}><Candle look={lookOf(felt(t) ? moodOf(t) : 'Neutral')} h={34} /></span><span><b className={cx('num', !blind && tone(t.net_u))}>{blind ? tm(t.entry_ts, false) : pl(fromU(t.net_u))}</b><i>{first ? day(t.trading_date) : tm(t.entry_ts, false)}</i></span></button>; })}</nav>;
}
