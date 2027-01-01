import { describe, expect, it } from 'vitest';
import { boardOf, clean, newCode, parts, readBoard, readCode, readSpot, roomOf, tradesOf } from '../src/core/visit.ts';
import { seal, unseal } from '../src/core/phone.ts';
import type { Trade } from '../src/core/types.ts';
const t = (p: Partial<Trade>): Trade => ({ id: 'x', account_id: 'my secret account', status: 'closed', contract_id: 'MNQH27', entry_ts: 1.79e12, exit_ts: 1.79e12 + 60000, direction: 1, avg_entry_u: 20000e6, avg_exit_u: 20010e6, stop_u: 19990e6, target_u: null, r: 1, net_u: 47e6, max_qty_u: 3e6, notes: 'private note', lessons: 'private lesson', emo_before: ['fear'], trading_date: '2026-09-20', ...p }) as Trade;
describe('visits', () => {
  it('sends neither notes, feelings nor accounts, and no money when only R is shown', () => {
    const a = boardOf([t({}), t({ r: null, entry_ts: 1.78e12 }), t({ status: 'open' })], 'r', x => x.contract_id), s = JSON.stringify(a.board); expect(a.left).toBe(1); expect(a.board.rows).toHaveLength(1); for (const x of ['private', 'secret', 'fear', '47000000', '3000000']) expect(s).not.toContain(x);
    expect(boardOf([t({}), t({ r: null })], 'all', x => x.contract_id).board.rows.map(r => r.net)).toEqual([47e6, 47e6]);
  });
  it('makes trades for the walls and drops what does not belong there', () => {
    const b = readBoard(JSON.parse(JSON.stringify(boardOf([t({})], 'r', x => x.contract_id).board))), l = tradesOf(b); expect(l[0]).toMatchObject({ contract_id: 'MNQH27', net_u: 1e6, r: 1, status: 'closed' });
    expect(readBoard({ money: false, rows: [{ a: 1, b: 2, d: 1, s: 'X', in: 1, out: 1, net: 5, qty: 7 }, { a: 'no' }, null, { a: 5, b: 1, s: 'X', in: 1, out: 1 }] }).rows).toMatchObject([{ net: null, qty: null }]); expect(() => readBoard('x')).toThrow(); expect(readSpot({ x: 1, z: NaN, y: 0 })).toBeNull(); expect(clean('a\u0000\n b\u202E' + 'x'.repeat(99), 6)).toBe('a b xx');
  });
  it('opens a note only with the same code', async () => {
    const c = newCode(); expect(readCode(c.toLowerCase().replaceAll('-', ' '))).toBe(c); expect(readCode('ABC')).toBeNull(); const a = await roomOf(c), b = await roomOf(readCode(c)!), x = await roomOf(newCode()); expect(a.box).toBe(b.box); expect(a.box).toMatch(/^mog[0-9a-f]{48}$/); expect(x.box).not.toBe(a.box);
    const n = await seal(a.k, 'visit', { hi: 1 }); expect(await unseal(b.k, 'visit', n)).toEqual({ hi: 1 }); await expect(unseal(x.k, 'visit', n)).rejects.toThrow(); expect(parts('a'.repeat(40000)).join('')).toHaveLength(40000);
  });
});
