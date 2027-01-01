import { useEffect, useState } from 'react';
import { q, uid, type Change } from './db.ts';
import { edit, useStore } from './store.ts';
import type { Json } from '../core/types.ts';
/** Small things the user collects: learnings, study list, costs, backtests. All of them live in one table, which is synced, backed up, exported and can be undone. */
export type Item<T> = { id: string; name: string; at: number; d: T };
/** The newest version of each item, so two quick clicks never overwrite each other. */
const now = new Map<string, Json>();
export function useItems<T>(kind: string, order = 'created_at, rowid'): Item<T>[] | null {
  const rev = useStore(s => s.rev), dr = useStore(s => s.dataRev), [l, s] = useState<Item<T>[] | null>(null);
  useEffect(() => { let on = true; void q(`SELECT id,name,data,created_at FROM saved_items WHERE kind=?1 ORDER BY ${order}`, [kind]).then(r => { if (on) s(r.map(x => { const d = JSON.parse(x.data); now.set(x.id, d); return { id: x.id, name: x.name, at: x.created_at, d }; })); }).catch(() => on && s([])); return () => { on = false; }; }, [kind, order, rev, dr]); return l;
}
export const fresh = (kind: string, name: string, d: object, id = uid(), at = Date.now()): Change => { now.set(id, d as Json); return { t: 'saved_items', id, set: { kind, name, data: d, created_at: at } }; };
export const changed = (id: string, p: object): Change => { const d = { ...now.get(id), ...p }; now.set(id, d); return { t: 'saved_items', id, set: { data: d } }; };
export const gone = (id: string): Change => ({ t: 'saved_items', id, set: null });
export const save = (label: string, c: Change | Change[], quiet = false): Promise<boolean> => edit(label, Array.isArray(c) ? c : [c], { quiet });
