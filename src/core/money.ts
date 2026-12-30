import Decimal from 'decimal.js';
/** Money, prices and quantities are integers in micros. Products use BigInt so nothing is rounded early. */
export const U = 1_000_000;
export const toU = (v: string | number): number => new Decimal(v).mul(U).toDecimalPlaces(0, Decimal.ROUND_HALF_EVEN).toNumber();
export const fromU = (u: number): number => u / U;
const B = BigInt, BU = 1_000_000n;
/** Rounded BigInt division, half away from zero. */
export const divR = (a: bigint, b: bigint): bigint => { const s = (a < 0n) !== (b < 0n) ? -1n : 1n; const x = a < 0n ? -a : a, y = b < 0n ? -b : b; return s * ((x * 2n + y) / (y * 2n)); };
/** price_u * qty_u summed (micros squared) times point value, back to micros. */
export const notionalToMoney = (sum: bigint, pv_u: number): number => Number(divR(sum * B(pv_u), BU * BU));
export const mul = (price_u: number, qty_u: number): bigint => B(price_u) * B(qty_u);
export const pnl = (dir: 1 | -1, entry_u: number, exit_u: number, qty_u: number, pv_u: number): number => notionalToMoney(mul(exit_u - entry_u, qty_u) * B(dir), pv_u);
export const riskFromStop = (dir: number, entry_u: number, stop_u: number | null, qty_u: number, pv_u: number): number | null => {
  if (stop_u == null) return null; const d = (entry_u - stop_u) * dir; return d > 0 ? notionalToMoney(mul(d, qty_u), pv_u) : null;
};
export const roundTick = (p: number, tick: number): number => new Decimal(p).div(tick).round().mul(tick).toNumber();
