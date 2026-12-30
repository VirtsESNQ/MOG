/** The charts of all pages. One look for the whole app: the solid drawing from `solidviz.tsx`, here with a fixed height. */
import type { ReactNode } from 'react';
import type { Trade } from '../core/types.ts';
import { groupBy, type FieldDef } from '../core/fields.ts';
import { num } from '../lib/format.ts';
import { Empty } from './kit.tsx';
import { Balls, Cloud, Curve, Fall, Results, Roll, Rows, Spread, Strokes, Tubes } from './solidviz.tsx';
import type { Unit } from './vizbase.tsx';
export { METRICS, None, binsOf, pick, val, type Unit } from './vizbase.tsx';
type H = number | string;
const Box = ({ h, children }: { h: H; children: ReactNode }) => <div className="min-w-0" style={{ height: h }}>{children}</div>;
export const Equity = ({ ts, unit = '$', h = 240, prev }: { ts: Trade[]; unit?: Unit; h?: H; prev?: Trade[] | null; name?: string }) => <Box h={h}><Curve ts={ts} unit={unit} prev={prev ?? null} /></Box>;
export const Drawdown = ({ ts, unit = '$', h = 180 }: { ts: Trade[]; unit?: Unit; h?: H }) => <Box h={h}><Fall ts={ts} unit={unit} /></Box>;
export const Bars = ({ ts, unit = '$', by = 'day', h = 220 }: { ts: Trade[]; unit?: Unit; by?: 'day' | 'week' | 'month'; h?: H }) => <Box h={h}><Results ts={ts} unit={unit} by={by} /></Box>;
export const Histogram = ({ ts, get, label, h = 220, f = (x: number) => num(x), bins = 20, plain }: { ts: Trade[]; get: (t: Trade) => number | null; label: string; h?: H; f?: (x: number) => string; bins?: number; plain?: boolean }) => <Box h={h}><Spread ts={ts} get={get} label={label} f={f} bins={bins} plain={!!plain} /></Box>;
/** Groups with sample sizes. Small samples are dimmed rather than hidden. */
export function Breakdown({ ts, field, metric = 'net', max = 12, dense }: { ts: Trade[]; field: FieldDef; metric?: string; max?: number; dense?: boolean }) { const small = !dense && groupBy(ts.filter(t => t.status === 'closed'), field).some(([, l]) => l.length < 10); return <><Rows ts={ts} field={field} metric={metric} max={max} few={10} />{small && <p className="hint pt-2">Faded bars have fewer than 10 trades.</p>}</>; }
export const TimeHeat = ({ ts, unit = 'R', step = 15 }: { ts: Trade[]; unit?: Unit; step?: number; h?: number }) => <div className="overflow-x-auto"><Balls ts={ts} unit={unit} step={step} /></div>;
export const Scatter = ({ ts, x, y, xl, yl, h = 280, fx = v => num(v, 1), fy = v => num(v, 1), diag }: { ts: Trade[]; x: (t: Trade) => number | null; y: (t: Trade) => number | null; xl: string; yl: string; h?: H; fx?: (v: number) => string; fy?: (v: number) => string; diag?: boolean }) => <Box h={h}><Cloud ts={ts} x={x} y={y} xl={xl} yl={yl} fx={fx} fy={fy} diag={diag} /></Box>;
export const Rolling = ({ ts, n = 20, metric = 'exp', h = 200 }: { ts: Trade[]; n?: number; metric?: string; h?: H }) => <Box h={h}><Roll ts={ts} n={n} metric={metric} /></Box>;
export const Curves = ({ sets, unit = 'R', h = 260 }: { sets: [string, Trade[]][]; unit?: Unit; h?: H }) => <Box h={h}><Tubes sets={sets} unit={unit} /></Box>;
/** The motion tape: every trade is one stroke, height by result. The newest is on the right. */
export const Tape = ({ ts, unit = 'R', h = 64, n = 60 }: { ts: Trade[]; unit?: Unit; h?: number; n?: number }) => <Box h={h}><Strokes ts={ts} unit={unit} n={n} /></Box>;
export { Empty };
