import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ChevronLeft } from 'lucide-react';
import type { Trade } from '../../src/core/types.ts';
import type { Slim } from '../../src/core/phone.ts';
import { fromU } from '../../src/core/money.ts';
import { display } from '../../src/core/importers.ts';
import { hhmm, NY } from '../../src/core/time.ts';
import { Candle, lookOf, type Look } from '../../src/ui/moods.tsx';
import { felt, useSnap } from './state.ts';
const N = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
/** From this width on, details open beside the list. */
export const WIDE = '(min-width:760px)';
export const cx = (...a: (string | false | null | undefined)[]): string => a.filter(Boolean).join(' ');
export const num = (x: number | null | undefined): string => x == null || !Number.isFinite(x) ? '—' : (x < 0 ? '−' : '') + N.format(Math.abs(x));
export const usd = (x: number | null | undefined): string => x == null ? '—' : (x < 0 ? '−$' : '$') + N.format(Math.abs(x));
export const pl = (x: number | null | undefined): string => (x != null && x > 0 ? '+' : '') + usd(x);
export const short = (x: number): string => (x < 0 ? '−' : x > 0 ? '+' : '') + (Math.abs(x) >= 1000 ? (Math.abs(x) / 1000).toFixed(1) + 'k' : Math.round(Math.abs(x)));
export const rr = (x: number | null | undefined): string => x == null ? '—' : (x > 0 ? '+' : '') + num(x) + 'R';
export const tone = (x: number | null | undefined): string => !x ? '' : x > 0 ? 'pos' : 'neg';
export const day = (d: string): string => new Date(d + 'T00:00:00Z').toLocaleDateString('en-GB', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short' });
export const tm = (t: number): string => hhmm(t, NY);
export const plural = (n: number, w: string): string => `${n} ${w}${n === 1 ? '' : 's'}`;
export const name = (t: Slim): string => `${display(t.contract_id)} ${t.direction === 1 ? 'long' : 'short'}`;
export const real = (l: Slim[]): Trade[] => l.filter(t => !t.x) as unknown as Trade[];
export const Face = ({ l, look, on, onClick, h = 58 }: { l: string; look: Look; on: boolean; onClick: () => void; h?: number }) => <button type="button" className="face" data-on={on} aria-pressed={on} onClick={onClick}><Candle look={look} h={h} /><span className={cx('w-full', l.length > 11 && !l.includes(' ') && 'text-[11px]')}>{l}</span></button>;
export function Line({ t, onClick, date, on }: { t: Slim; onClick: () => void; date?: boolean; on?: boolean }) {
  const s = useSnap(), e = t.emo_before[0] ?? t.emo_during[0] ?? t.emo_after[0], n = s.emotions.find(x => x.id === e)?.name;
  return <button type="button" className="line" data-on={!!on} onClick={onClick}><span className={cx('w-9 h-10 shrink-0 flex items-center justify-center', !n && 'opacity-30')}><Candle look={n ? lookOf(n) : { c: 'var(--line2)', eyes: 'dot', mouth: 'flat' }} h={38} /></span><span className="flex-1 min-w-0"><b className="block truncate">{name(t)}</b><span className="block text-ink2 text-[14px] truncate">{date && day(t.trading_date) + ', '}{tm(t.entry_ts)}{t.status === 'open' ? ', open' : !felt(t) && <span className="text-accent">, Quick check</span>}{t.x && ', not counted'}</span></span><span className="text-right"><b className={cx('num block', tone(t.net_u))}>{t.status === 'open' ? 'Open' : pl(fromU(t.net_u))}</b><span className="text-ink2 text-[14px]">{t.r == null ? '' : rr(t.r)}</span></span></button>;
}
export function Sheet({ title, onClose, foot, dialog, children }: { title: string; onClose: () => void; foot?: ReactNode; dialog?: boolean; children: ReactNode }) {
  const r = useRef<HTMLDivElement>(null); useEffect(() => { const o = document.body.style.overflow, was = document.activeElement as HTMLElement | null; if (dialog || !matchMedia(WIDE).matches) document.body.style.overflow = 'hidden'; r.current?.focus(); return () => { document.body.style.overflow = o; was?.focus?.(); }; }, []);
  return <div className={cx('sheet', dialog && 'dialog')} role="dialog" aria-label={title} tabIndex={-1} ref={r}><div className="bar top"><div className="px-1"><button type="button" className="h-11 w-11 flex items-center justify-center text-accent" aria-label="Back" onClick={onClose}><ChevronLeft size={26} /></button><b className="flex-1 text-center truncate">{title}</b><span className="w-11" /></div></div><div className="body"><div className="in pad">{children}</div></div>{foot && <div className="bar bot"><div className="pad">{foot}</div></div>}</div>;
}
/** Saved while typing, so closing the app loses nothing. */
export function Text({ label, value, onSave, placeholder }: { label: string; value: string | null; onSave: (v: string | null) => void; placeholder?: string }) {
  const [v, sv] = useState(value ?? ''), busy = useRef(false), t = useRef(0), next = useRef<string | null>(null), cb = useRef(onSave); cb.current = onSave;
  const flush = (): void => { clearTimeout(t.current); if (next.current != null) { cb.current(next.current.trim() || null); next.current = null; } };
  useEffect(() => { if (!busy.current) sv(value ?? ''); }, [value]); useEffect(() => { const h = (): void => { if (document.hidden) flush(); }; document.addEventListener('visibilitychange', h); return () => { document.removeEventListener('visibilitychange', h); flush(); }; }, []);
  return <label className="block mt-5"><span className="block font-semibold mb-2">{label}</span><textarea className="inp" value={v} maxLength={20000} placeholder={placeholder} onFocus={() => { busy.current = true; }} onBlur={() => { busy.current = false; flush(); }} onChange={e => { sv(e.target.value); next.current = e.target.value; clearTimeout(t.current); t.current = window.setTimeout(flush, 500); }} /></label>;
}
/** Candles around the trade with entry, exit and the line between them. */
export function Chart({ t }: { t: Slim }) {
  const b = t.b; if (!b?.length || t.avg_exit_u == null || !t.exit_ts) return <div className="rounded-[10px] bg-bg2 text-ink2 text-center py-8 px-4">{t.w ? 'The chart follows once MOG on your Mac has imported this trade.' : 'No candles for this trade on your Mac.'}</div>;
  const W = 360, H = 220, a = fromU(t.avg_entry_u), z = fromU(t.avg_exit_u), stop = t.stop_u ? fromU(t.stop_u) : null, goal = t.target_u ? fromU(t.target_u) : null, lo = Math.min(...b.map(x => x[3]!), a, z), hi = Math.max(...b.map(x => x[2]!), a, z), pad = (hi - lo) * .1 || 1, y = (p: number): number => 8 + (hi + pad - p) / (hi - lo + 2 * pad) * (H - 16), end = b.at(-1)![0]! + 1, x = (m: number): number => 6 + m / end * (W - 12), w = Math.max(1.5, (W - 12) / b.length * .62), at = (ts: number): number => x(Math.max(0, Math.min(end, (ts - t.b0!) / 60000)));
  const c = t.net_u < 0 ? 'var(--loss)' : 'var(--profit)', x1 = at(t.entry_ts), x2 = at(t.exit_ts), tri = (px: number, py: number, up: boolean): string => up ? `M${px} ${py + 3}l-7 12h14z` : `M${px} ${py - 3}l-7-12h14z`, buy = t.direction === 1, inside = (p: number | null): p is number => p != null && p > lo - pad && p < hi + pad;
  return <svg viewBox={`0 0 ${W} ${H}`} className="w-full rounded-[10px] bg-bg2 block" role="img" aria-label={`${name(t)}, in at ${num(a)}, out at ${num(z)}, ${pl(fromU(t.net_u))}`}>
    {b.map((k, i) => { const up = k[4]! >= k[1]!, cx0 = x(k[0]! + .5); return <g key={i} stroke={up ? '#8FA0B5' : '#4C5868'} fill={up ? '#8FA0B5' : '#4C5868'}><path d={`M${cx0} ${y(k[2]!)}V${y(k[3]!)}`} strokeWidth={1} /><rect x={cx0 - w / 2} y={y(Math.max(k[1]!, k[4]!))} width={w} height={Math.max(1, Math.abs(y(k[1]!) - y(k[4]!)))} stroke="none" /></g>; })}
    {inside(stop) && <path d={`M0 ${y(stop)}H${W}`} stroke="var(--loss)" strokeDasharray="3 4" />}{inside(goal) && <path d={`M0 ${y(goal)}H${W}`} stroke="var(--profit)" strokeDasharray="3 4" />}
    <path d={`M${x1} ${y(a)}L${x2} ${y(z)}`} stroke={c} strokeWidth={2.5} /><g fill={c} stroke="var(--bg2)" strokeWidth={1.5}><path d={tri(x1, y(a), buy)} /><path d={tri(x2, y(z), !buy)} /></g></svg>;
}
