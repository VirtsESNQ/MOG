import { toU } from './money.ts';
/** Published rates per contract and side in dollars. Lucid: "Approved Products and Commissions", 26 August 2026. */
const LUCID: Record<string, number> = { NQ: 1.75, MNQ: .5, ES: 1.75, MES: .5, YM: 1.75, MYM: .5, RTY: 1.75, M2K: .5, CL: 2, MCL: .5, GC: 2.3, MGC: .8 };
/** CME fee for non-members plus the NFA fee of one cent. The broker's own commission is not part of it. */
const EXCHANGE: Record<string, number> = { NQ: 1.39, MNQ: .36 };
export type Rate = { u: number; from: 'yours' | 'Lucid' | 'CME and NFA' };
/** What one contract costs per side: your own amount wins, then the firm behind the account, then the exchange fee. Null when nothing is published here. */
export function rateOf(instrument: string, own_u: number, account: string, auto = true): Rate | null {
  if (own_u > 0) return { u: own_u, from: 'yours' }; if (!auto) return null; const l = /\blucid/i.test(account) ? LUCID[instrument] : undefined; if (l) return { u: toU(l), from: 'Lucid' }; const x = EXCHANGE[instrument]; return x ? { u: toU(x), from: 'CME and NFA' } : null;
}
