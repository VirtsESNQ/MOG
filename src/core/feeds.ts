import type { Bar } from './types.ts';
/** Two free sources for the minutes of a day that Massive does not have yet. Both are unofficial and may change, so every answer is checked before it is used. */
export const FREE = new Set(['Yahoo', 'CNBC']);
const EX: Record<string, string> = { CME: 'CME', CBOT: 'CBT', COMEX: 'CMX', NYMEX: 'NYM' }, FRONT: Record<string, string> = { NQ: '@ND.1', ES: '@SP.1', YM: '@DJ.1', RTY: '@TFS.1', GC: '@GC.1', CL: '@CL.1' }, BIG: Record<string, string> = { MNQ: 'NQ', MES: 'ES', MYM: 'YM', M2K: 'RTY', MGC: 'GC', MCL: 'CL' };
const month = (contract: string, inst: string): string | null => contract.startsWith(inst) && /^[FGHJKMNQUVXZ]\d\d$/.test(contract.slice(inst.length)) ? contract.slice(inst.length) : null;
/** The exact contract at Yahoo, about ten minutes behind. */
export function yahooSymbol(contract: string, inst: string, exchange: string): string | null { const m = month(contract, inst), x = EX[exchange]; return m && x ? `${inst}${m}.${x}` : null; }
/** CNBC has only the full-size contract of the active month. `big` is what it must answer with. */
export function cnbcSymbol(contract: string, inst: string): { symbol: string; big: string } | null { const m = month(contract, inst), b = BIG[inst] ?? inst, symbol = FRONT[b]; return m && symbol ? { symbol, big: b + m } : null; }
const SMALL = Object.fromEntries(Object.entries(BIG).map(([a, b]) => [b, a]));
/** The same contract in the other size: MNQH27 and NQH27 run side by side, with their own volume. */
export function twin(contract: string, inst: string): { c: string; inst: string } | null { const m = month(contract, inst), o = BIG[inst] ?? SMALL[inst]; return m && o ? { c: o + m, inst: o } : null; }
const num = (v: unknown): number => v == null || v === '' ? NaN : +(v as string), MIN = 60000;
/** Drops empty minutes and the newest one, which may still be running. */
const closed = (r: Bar[]): Bar[] => { const o = r.filter(b => b.t % MIN === 0 && [b.o, b.h, b.l, b.c].every(Number.isFinite)).sort((a, b) => a.t - b.t); return o.slice(0, -1); };
export function readYahoo(body: string, want: string): Bar[] {
  const x = JSON.parse(body)?.chart, r = x?.result?.[0], q = r?.indicators?.quote?.[0]; if (!r) throw Error(x?.error?.description ?? 'Yahoo sent no candles'); if (r.meta?.symbol !== want) throw Error(`Yahoo returned ${r.meta?.symbol} instead of ${want}`); if (r.meta?.dataGranularity && r.meta.dataGranularity !== '1m') throw Error('Yahoo sent no one-minute candles');
  return closed(((r.timestamp ?? []) as number[]).map((t, i) => ({ t: t * 1000, o: num(q?.open?.[i]), h: num(q?.high?.[i]), l: num(q?.low?.[i]), c: num(q?.close?.[i]), v: +(q?.volume?.[i] ?? 0) })));
}
export function readCnbc(body: string, want: string): Bar[] {
  const x = JSON.parse(body), d = x?.barData; if (!d?.priceBars) throw Error('CNBC sent no candles'); if (d.symbol !== want) throw Error(`CNBC returned ${d.symbol} instead of ${want}`);
  return closed((d.priceBars as Record<string, unknown>[]).map(b => ({ t: num(b.tradeTimeinMills), o: num(b.open), h: num(b.high), l: num(b.low), c: num(b.close), v: +((b.volume as number) ?? 0) })));
}
/** Minutes after which a request makes sense: at once while a trade has no candles, then slower with every miss. A covered day is topped up every half hour. */
export const pause = (gap: boolean, tries: number): number => gap ? Math.min(30, 2 * 2 ** Math.max(0, tries - 3)) : 30;
