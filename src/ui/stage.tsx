/** The line of figures at the top of a page and the candle characters on columns. */
import { useEffect, useRef, type ReactNode } from 'react';
import { Candle, type Look } from './moods.tsx';
import { Board, type Mat } from './solid.ts';
import { cx } from './kit.tsx';
import { PX, useSize, useTones } from './solidviz.tsx';
/** The figures of a page in one slim line, so its content starts right below. A drawing gets a card of its own with a plain title. Only Home opens with a large figure. */
export function Stage({ title, big, c, say, controls, figs, face, art, className, children }: { title: ReactNode; big: ReactNode; c?: string | undefined; say?: ReactNode; controls?: ReactNode; figs?: ReactNode; face?: Look | null; /** Title of the drawing. */ art?: string; className?: string; children?: ReactNode }) {
  return <div className={cx('space-y-(--gap)', className)}><section className="panel figline"><div className="figlead">{face && <Candle look={face} h={44} />}<div className="min-w-0"><h2>{title}</h2><div className={cx('num', c)}>{big}</div></div></div>{figs}{!children && say && <p>{say}</p>}</section>
    {children && <section className="panel figart"><header>{art && <h2>{art}</h2>}{say && <p>{say}</p>}{controls && <div className="ml-auto flex gap-2">{controls}</div>}</header><div>{children}</div></section>}</div>;
}
export type Stand = { k: string; name: ReactNode; v: number; text: ReactNode; sub?: ReactNode; look: Look; open?: () => void; title?: string };
/** Candle characters on solid columns. When not all of them fit, the first and the last ones stay. What brought money stands above the ground, what cost money hangs below it. */
export function Podium({ l, m, h: fixed, min = 104 }: { l: Stand[]; m?: (s: Stand) => Mat; h?: number; min?: number }) {
  const [box, w, got] = useSize(), h = fixed ?? Math.max(190, got), cv = useRef<HTMLCanvasElement>(null), t = useTones(), px = PX(), n = Math.max(1, Math.min(l.length, Math.floor(w / min) || 1)), s = l.length <= n ? l : [...l.slice(0, Math.ceil(n / 2)), ...l.slice(-Math.floor(n / 2) || l.length)], W0 = w / n, up = Math.max(0, ...s.map(x => x.v)), dn = Math.max(0, ...s.map(x => -x.v)), F = 74, T = W0 < 130 ? 82 : W0 < 200 ? 72 : 58, room = h - F - T - 8, tall = up + dn || 1, base = F + 8 + room * (up / tall), W = w / n;
  const to = (v: number): number => base - Math.sign(v || 1) * Math.max(5, Math.abs(v) / tall * room);
  useEffect(() => { const c = cv.current; if (!c || w < 20) return; const b = new Board(c, w / px, h / px, t); s.forEach((x, i) => b.column((i + .5) * W / px, Math.min(W * .3, 38) / px, base / px, to(x.v) / px, m ? m(x) : x.v < 0 ? 1 : 0)); b.done(); }, [w, h, l, t, px, n, up, dn]);
  return <div ref={box} className="podium" style={{ height: fixed ?? '100%' }}><i style={{ top: base }} /><canvas ref={cv} aria-hidden="true" style={{ width: w, height: h }} />{w > 0 && s.map((x, i) => { const y = to(x.v), neg = x.v < 0; return <button key={x.k} type="button" title={x.title} onClick={x.open} disabled={!x.open} style={{ left: i * W, width: W }}><span className="podface" style={{ top: (neg ? base : y) - F + 3 }}><Candle look={x.look} h={F} /></span><span className="podtext" style={{ top: neg ? y + 9 : base + 9 }}><b>{x.name}</b><span className="num">{x.text}</span>{x.sub && <span className="podsub">{x.sub}</span>}</span></button>; })}</div>;
}
