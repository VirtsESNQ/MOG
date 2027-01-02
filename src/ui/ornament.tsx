/** Thin line drawings that sit behind the menu and behind empty places. One motif per theme, drawn from numbers, in the colours of the theme. They never take clicks and say nothing to a screen reader. */
import { memo } from 'react';
import { useStore } from '../lib/store.ts';
import { cx } from './kit.tsx';
import { motifOf, strokes, type Motif } from './motif.ts';
const { max, min } = Math;
const Lines = memo(({ m }: { m: Motif }) => <>{strokes(m).map((s, i) => <path key={i} vectorEffect="non-scaling-stroke" d={s.d} stroke={s.hot ? 'var(--accent)' : 'currentColor'} strokeOpacity={max(.1, min(1, s.a / 1.5))} />)}</>);
/** At full strength a line reaches 24 percent, at the usual half 12 percent for the one strongest line and 4 to 8 for the others. */
export function Ornament({ className }: { className?: string }) {
  const on = useStore(s => s.s.deco), at = useStore(s => s.s.decoV), look = useStore(s => s.s.look), o = at / 100 * .24;
  return !on || o <= 0 ? null : <svg className={cx('orn', className)} viewBox="0 0 212 212" fill="none" strokeWidth="1" aria-hidden="true" focusable="false" style={{ opacity: o }}><Lines m={motifOf(look)} /></svg>;
}
