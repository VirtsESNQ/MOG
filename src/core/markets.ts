import type { Bar } from './types.ts';
/** The markets on the Trading Floor. Prices come from CNBC without a key. The price list of futures and foreign indices runs about ten minutes behind, their candles only about a minute (measured on 29 December 2026). */
export type Market = { s: string; n: string; g: string };
const G: Record<string, string> = {
  Futures: '@ND.1 Nasdaq 100|@SP.1 S&P 500|@DJ.1 Dow Jones|@TFS.1 Russell 2000|@GC.1 Gold|@SI.1 Silver|@HG.1 Copper|@CL.1 Crude oil|@NG.1 Natural gas|@TY.1 10-year note',
  Indices: '.VIX Volatility (VIX)|.NDX Nasdaq 100 index|.SPX S&P 500 index|.DJI Dow Jones index|.VXN Nasdaq volatility|.DXY US dollar index|.GDAXI DAX|.FTSE FTSE 100|.STOXX50E Euro Stoxx 50|.N225 Nikkei 225|.HSI Hang Seng',
  Stocks: 'NVDA Nvidia|AAPL Apple|MSFT Microsoft|AMZN Amazon|GOOGL Alphabet|META Meta|TSLA Tesla|AVGO Broadcom|AMD AMD|NFLX Netflix|PLTR Palantir|COIN Coinbase|MSTR Strategy|QQQ Nasdaq 100 ETF|SPY S&P 500 ETF|IWM Russell 2000 ETF|SMH Semiconductor ETF',
  Crypto: 'BTC.CM= Bitcoin|ETH.CM= Ether|SOL.CM= Solana|XRP.CM= XRP|DOGE.CM= Dogecoin', Currencies: 'EUR= Euro / dollar|GBP= Pound / dollar|JPY= Dollar / yen|CHF= Dollar / franc|AUD= Aussie / dollar|CAD= Dollar / loonie', Rates: 'US2Y US 2-year yield|US10Y US 10-year yield|US30Y US 30-year yield' };
export const MARKETS: Market[] = Object.entries(G).flatMap(([g, l]) => l.split('|').map(x => { const i = x.indexOf(' '); return { s: x.slice(0, i), n: x.slice(i + 1), g }; }));
export const GROUPS = Object.keys(G), WALL = ['@ND.1', '@SP.1', '.VIX', '@GC.1', 'BTC.CM=', 'NVDA'], TICKER = ['@ND.1', '@SP.1', '@DJ.1', '@TFS.1', '.VIX', '@GC.1', '@CL.1', 'BTC.CM=', 'EUR=', 'US10Y', 'NVDA', 'TSLA', 'AAPL'];
/** What may be asked for. The native side checks the same again. */
export const okSymbol = (s: string): boolean => /^[@.]?[A-Z0-9][A-Z0-9.-]{0,11}=?$/.test(s);
export const nameOf = (s: string): string => MARKETS.find(m => m.s === s)?.n ?? s;
export type Quote = { s: string; n: string; last: number; pct: number | null; live: boolean; at: number | null; dec: number; /** Close of the day before. */ prev?: number | null };
const num = (x: unknown): number => typeof x === 'number' ? x : typeof x === 'string' && /\d/.test(x) ? +x.replace(/[,%+\s]/g, '') : NaN;
export function readQuotes(body: string): Quote[] {
  const l = JSON.parse(body)?.FormattedQuoteResult?.FormattedQuote; if (!Array.isArray(l)) throw Error('CNBC sent no prices');
  return l.flatMap((q: Record<string, any>): Quote[] => { const x = q.ExtendedMktQuote && /PRE|POST/.test(q.curmktstatus ?? '') && Number.isFinite(num(q.ExtendedMktQuote.last)) ? q.ExtendedMktQuote : q, last = num(x.last); if (q.code !== 0 && q.code !== '0' || !Number.isFinite(last)) return [];
    const p = x.change_pct === 'UNCH' ? 0 : num(x.change_pct), at = Date.parse(String(x.last_time ?? '').replace(/([+-]\d\d)(\d\d)$/, '$1:$2')); return [{ s: q.symbol, n: nameOf(q.symbol) === q.symbol ? q.name ?? q.shortName ?? q.symbol : nameOf(q.symbol), last, prev: Number.isFinite(num(q.previous_day_closing)) ? num(q.previous_day_closing) : null, pct: Number.isFinite(p) ? p : null, live: String(q.realTime) === 'true', at: Number.isFinite(at) ? at : null, dec: Math.min(5, String(x.last).replace('%', '').split('.')[1]?.length ?? 0) }]; });
}
export const SPANS = [['1M', '1m'], ['5M', '5m'], ['1H', '1h'], ['1D', 'Daily'], ['1W', 'Weekly']] as const; export type Span = (typeof SPANS)[number][0];
/** Days back for each interval, enough for a full chart and no more. */
export const REACH: Record<Span, number> = { '1M': 2, '5M': 5, '1H': 45, '1D': 500, '1W': 2200 };
/** The newest candle is often fresher than the price in the list. `got` is when the candles were fetched. */
export function fresher(q: Quote | undefined, b: Bar[], minutes: number, got: number): Quote | undefined {
  const l = b.at(-1); if (!q || !l || q.at == null) return q; const at = Math.min(got, l.t + minutes * 60_000); if (at <= q.at + 60_000) return q; return { ...q, last: l.c, at, live: true, pct: q.prev ? (l.c / q.prev - 1) * 100 : q.pct };
}
export function readCandles(body: string): Bar[] {
  const l = JSON.parse(body)?.barData?.priceBars; if (!Array.isArray(l)) throw Error('CNBC has no candles for this market');
  const m = new Map<number, Bar>(); for (const b of l) { const x = { t: num(b.tradeTimeinMills), o: num(b.open), h: num(b.high), l: num(b.low), c: num(b.close), v: +(b.volume ?? 0) }; if ([x.t, x.o, x.h, x.l, x.c].every(Number.isFinite)) m.set(x.t, x); } return [...m.values()].sort((a, b) => a.t - b.t);
}
