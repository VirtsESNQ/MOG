import type { Style } from './cut.ts';
export const LOOKS: { v: Style; l: string; hint: string }[] = [{ v: 'mog', l: 'Original', hint: 'Tracker and glass' }, { v: 'bits', l: '32BITS', hint: 'Motion reel with your journal' }, { v: 'piter', l: 'Piter', hint: 'Launch film of your day' }];
const Mark = ({ x, y, h, c }: { x: number; y: number; h: number; c: string }) => <g fill={c} transform={`translate(${x} ${y}) scale(${h / 56}) skewX(-12)`}><path d="M0 56V0h15l17 25v25L15 25v31zM70 56V0H55L37 27v25l18-27v31z" /></g>;
/** A small drawing of each look. */
export function Look({ v }: { v: Style }) {
  return <svg viewBox="0 0 56 36" aria-hidden="true">{v === 'mog' ? <><rect width="56" height="36" fill="#050608" /><rect x="14" y="8" width="13" height="20" fill="none" stroke="#ff2d46" /><rect x="29" y="8" width="13" height="20" fill="none" stroke="#ff2d46" /><path d="M17 25V11l7 7v7M39 11l-7 7v7h7" stroke="#fff" strokeWidth="2.4" fill="none" /></>
    : v === 'bits' ? <><rect width="56" height="36" fill="var(--profit)" /><path d="M28-16 62 18 28 52-6 18z" fill="#05070b" fillOpacity=".3" /><path d="M28 0 46 18 28 36 10 18z" fill="#fff" fillOpacity=".35" /><rect x="8" y="11" width="40" height="14" rx="1.500" fill="#0e1218" /><text x="28" y="21" textAnchor="middle" fontWeight="800" fontSize="8" letterSpacing="-.3" fill="#fff">Buy MNQ</text><path d="m41 20 1 11 2.600-2.600 2.400 4.600 2-1-2.300-4.600 3.600-.3z" fill="#161514" stroke="#fff" strokeWidth=".8" /></>
    : <><rect width="56" height="36" fill="var(--accent)" /><ellipse cx="28" cy="18" rx="25" ry="15" fill="none" stroke="#05070d" strokeWidth="5" strokeDasharray="1.500 2" strokeOpacity=".7" /><Mark x={18.500} y={10.500} h={15} c="#05070d" /></>}</svg>;
}
