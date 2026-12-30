import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Bar } from '../core/days.ts';
import { drill, go, useStore } from '../lib/store.ts';
import { day as fday, pl, plural, tone } from '../lib/format.ts';
import { names } from '../film/recap.ts';
import { cx } from './kit.tsx';
import { draw, level, plan, shift } from './solid.ts';
const ROOM = 34;
const name = (b: Bar): string => b.unit === 'day' ? fday(b.key) : b.unit === 'week' ? `Week of ${names(b.key, 'day').big}` : names(b.key, 'month').long;
const css = (k: string): string => getComputedStyle(document.documentElement).getPropertyValue(k), still = (): boolean => matchMedia('(prefers-reduced-motion:reduce)').matches || !!document.querySelector('.splash');
/** The latest days as a row of solid candles with the figure at its end. Every candle opens its day. */
export function Days({ bars: b, figure, className, sel = -1, say, onPick, what }: { bars: Bar[]; figure: ReactNode; className?: string; /** The one that is open right now stays lit. */ sel?: number; say?: (b: Bar) => string; onPick?: (b: Bar) => void; what?: string }) {
  const called = (x: Bar): string => say ? say(x) : name(x);
  const box = useRef<HTMLDivElement>(null), cv = useRef<HTMLCanvasElement>(null), [size, ss] = useState<[number, number]>([0, 0]), [over, sh] = useState(-1), hot = over >= 0 ? over : sel, [look, sl] = useState(0), theme = useStore(s => [s.s.look, s.s.theme, s.s.profit, s.s.loss].join()), first = useRef(true), at = useRef(0);
  useLayoutEffect(() => { const e = box.current!, f = (): void => ss([e.clientWidth, e.clientHeight]), o = new ResizeObserver(f); f(); o.observe(e); return () => o.disconnect(); }, []);
  useEffect(() => { const o = new MutationObserver(() => sl(x => x + 1)); o.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'style'] }); return () => o.disconnect(); }, []);
  const dpr = Math.min(3, window.devicePixelRatio || 1), px = Math.max(1, Math.round(1.5 * dpr)) / dpr, W = Math.floor(size[0] / px), H = Math.floor(size[1] / px), Q = Math.round(ROOM / px), spots = useMemo(() => W > 40 && H > 40 ? plan(b, W, H, 4, W - 4) : [], [b, W, H]);
  useEffect(() => {
    const c = cv.current; if (!c || !spots.length) return; c.width = W + 2 * Q; c.height = H + 2 * Q; const far = shift(spots, Q), paint = (t: number): void => draw(c, far, { up: css('--profit'), down: css('--loss'), day: document.documentElement.dataset.theme === 'light', hot, grow: i => t >= 1 ? 1 : 1 - (1 - Math.max(0, Math.min(1, t * 1.9 - .9 * i / spots.length))) ** 3 });
    if (!first.current || still()) { first.current = false; paint(1); return; } let id = 0; const t0 = performance.now(), f = (): void => { const t = Math.min(1, (performance.now() - t0) / 620); paint(t); if (t < 1) id = requestAnimationFrame(f); else first.current = false; }; f(); return () => cancelAnimationFrame(id);
  }, [spots, W, H, Q, hot, look, theme]);
  const open = (x: Bar): void => onPick ? onPick(x) : x.unit === 'day' ? go('calendar', { id: x.key }) : drill(name(x), x.ids.map(id => ({ id }))), keys = (e: React.KeyboardEvent, i: number): void => { const n = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i - 1 : -1; if (n >= 0 && n < b.length) { e.preventDefault(); at.current = n; (box.current!.querySelectorAll('button')[n] as HTMLElement).focus(); } };
  const h = b[over], y0 = level(b, spots) * px;
  return <div className={cx('days', className)}><div className="dayscol"><div ref={box} className="daysrow" role="group" aria-label={b[0] ? `Running result from ${called(b[0])}, one candle per ${what ?? b[0].unit}` : 'No days yet'} onPointerLeave={() => sh(-1)}>
    {spots.length > 1 && <span className="dayszero" style={{ top: y0 }}><i>Start</i></span>}<canvas ref={cv} aria-hidden="true" style={{ width: (W + 2 * Q) * px, height: (H + 2 * Q) * px, left: -Q * px, top: -Q * px }} />
    {spots.map((s, i) => { const x = b[i]!, w = (spots[1] ? spots[1].x - spots[0]!.x : s.r * 3) * px; return <button key={x.key} type="button" tabIndex={i === Math.min(at.current, b.length - 1) ? 0 : -1} aria-label={`${called(x)}: ${pl(x.close - x.open)}${what ? '' : `, ${plural(x.ids.length, 'trade')}`}`} style={{ left: s.x * px - w / 2, width: w }} onPointerEnter={() => sh(i)} onFocus={() => sh(i)} onBlur={() => sh(-1)} onKeyDown={e => keys(e, i)} onClick={() => open(x)} />; })}
    {h && spots[over] && <div className="daystip" style={{ left: Math.max(74, Math.min(size[0] - 74, spots[over].x * px)), ...(spots[over].y0 * px > 64 ? { bottom: size[1] - spots[over].y0 * px + 8 } : { top: spots[over].y1 * px + 8 }) }}><span>{called(h)}</span><b className={cx('num', tone(h.close - h.open))}>{pl(h.close - h.open)}</b>{!what && <span>{plural(h.ids.length, 'trade')}</span>}</div>}
  </div>{b[0] && !what && <div className="daysfrom" aria-hidden="true"><span>{called(b[0])}</span>{b.length > 1 && <span>{called(b.at(-1)!)}</span>}</div>}</div>{figure}</div>;
}
