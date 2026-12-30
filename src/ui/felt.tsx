import { useState, type ReactNode } from 'react';
import type { Json, Trade } from '../core/types.ts';
import { patchTrades } from '../lib/journal.ts';
import { get, modal, useStore } from '../lib/store.ts';
import { play } from '../lib/sound.ts';
import { Btn, Pop, Tip, cx } from './kit.tsx';
import { Candle, LEVELS, lookOf, type Look } from './moods.tsx';
import { NO, YES } from './closing.ts';
export const LV = ['focus', 'patience', 'stress', 'confidence'] as const;
const PHASE = [['emo_before', 'Before', 'Before you clicked, you were…'], ['emo_during', 'During', 'While it was open…'], ['emo_after', 'After', 'And after the exit?']] as const;
const NONE: Look = { c: 'var(--line2)', eyes: 'dot', mouth: 'flat' };
export const felt = (t: Trade): boolean => t.emo_before.length + t.emo_during.length + t.emo_after.length > 0 || LV.some(k => t[k] != null);
const nm = (id: string): string => get().dicts.labels.get(id) ?? id;
const Slot = ({ cap, label, look, set, h, children, w }: { cap: string; label: string; look: Look; set: boolean; h: number; children: ReactNode; w: number }) => <Pop w={w} trigger={<button type="button" className="flex flex-col items-center rounded-md px-1 py-1 min-w-0 hover:bg-hover" aria-label={`${cap}: ${label}. Change`}><span className={cx(!set && 'opacity-40')}><Candle look={look} h={h} /></span><span className={cx('text-[12px] leading-4 truncate max-w-full', set ? 'font-medium' : 'text-mute')}>{label}</span><span className="hint leading-4">{cap}</span></button>}>{children}</Pop>;
const Face = ({ look, l, on, onClick, h = 58 }: { look: Look; l: string; on: boolean; onClick: () => void; h?: number }) => <button type="button" className="pick py-1!" data-on={on} aria-pressed={on} onClick={onClick}><Candle look={look} h={h} /><span className="text-[12px]">{l}</span></button>;
/** How the trade felt, as candle faces. Every face opens a picker, and every tap is stored at once. */
export function Felt({ t, big, className, answered, h: size }: { t: Trade; big?: boolean; className?: string; answered?: boolean; h?: number }) {
  const all = useStore(s => s.labels), emo = all.filter(x => x.kind === 'emotion' && !x.archived), h = size ?? (big ? 64 : 40), put = (l: string, p: Json): void => { play('toggle'); void patchTrades([t.id], l, () => p, true); };
  return <div className={className === 'contents' ? 'contents' : cx('grid gap-1', className ?? (big ? 'grid-cols-4' : 'grid-cols-8'))}>
    {PHASE.map(([k, cap, ask]) => { const v = t[k]; return answered && !v.length ? null : <Slot key={k} w={520} h={h} cap={cap} set={!!v.length} label={v.length ? nm(v[0]!) + (v.length > 1 ? ` +${v.length - 1}` : '') : 'Not set'} look={v.length ? lookOf(nm(v[0]!)) : NONE}><b className="block mb-2">{ask}</b><div className="grid grid-cols-5 gap-1.5">{emo.map(e => <Face key={e.id} look={lookOf(e.name)} l={e.name} on={v.includes(e.id)} onClick={() => put('Emotions changed', { [k]: v.includes(e.id) ? v.filter(x => x !== e.id) : [...v, e.id] })} />)}</div></Slot>; })}
    {LV.map(k => { const v = t[k], L = LEVELS[k]!; return answered && v == null ? null : <Slot key={k} w={430} h={h} cap={L.ask} set={v != null} label={v == null ? 'Not set' : `${v} of 5`} look={v == null ? NONE : L.looks[v - 1] ?? NONE}><b className="block mb-2">{L.ask}</b><div className="grid grid-cols-5 gap-1.5">{L.looks.map((x, n) => <Face key={n} look={x} l={String(n + 1)} on={v === n + 1} onClick={() => put(`${k} rated`, { [k]: v === n + 1 ? null : n + 1 })} />)}</div><div className="flex justify-between hint mt-1"><span>{L.ends[0]}</span><span>{L.ends[1]}</span></div></Slot>; })}
    {(!answered || t.plan_followed != null) && <Slot w={260} h={h} cap="Plan" set={t.plan_followed != null} label={t.plan_followed == null ? 'Not set' : t.plan_followed ? 'Followed' : 'Not followed'} look={t.plan_followed == null ? NONE : t.plan_followed ? YES : NO}><b className="block mb-2">Did you follow your plan?</b><div className="grid grid-cols-2 gap-1.5"><Face look={YES} l="Yes" on={t.plan_followed === 1} onClick={() => put('Plan followed changed', { plan_followed: t.plan_followed === 1 ? null : 1 })} h={76} /><Face look={NO} l="No" on={t.plan_followed === 0} onClick={() => put('Plan followed changed', { plan_followed: t.plan_followed === 0 ? null : 0 })} h={76} /></div></Slot>}
  </div>;
}
/** Mistakes of a trade as faces. */
export const Guilty = ({ t, h = 40 }: { t: Trade; h?: number }) => t.mistakes.length ? <div className="flex gap-1 flex-wrap">{t.mistakes.map(m => <span key={m} className="flex flex-col items-center px-1 py-1"><Candle look={lookOf(nm(m))} h={h} /><span className="text-[12px] leading-4 font-medium">{nm(m)}</span><span className="hint leading-4">Mistake</span></span>)}</div> : null;
/** Every question answered. */
export const full = (t: Trade): boolean => PHASE.every(([k]) => t[k].length > 0) && LV.every(k => t[k] != null) && t.plan_followed != null;
/** The whole mindset of a trade in one row, for lists. With all set, unanswered questions keep their place, so columns line up. */
export function FeltRow({ t, h = 24, all, ask, brief }: { t: Trade; h?: number; all?: boolean; ask?: boolean; brief?: boolean }) {
  if (!felt(t)) return ask && t.status === 'closed' ? <button type="button" className="text-accent hover:underline" onClick={e => { e.stopPropagation(); modal('check', t.id); }}>Quick check</button> : <span className="text-mute">—</span>;
  const l = [...PHASE.map(([k, cap]) => ({ cap, v: t[k].length ? t[k].map(nm).join(', ') : '', look: t[k].length ? lookOf(nm(t[k][0]!)) : NONE })), ...LV.map(k => ({ cap: LEVELS[k]!.ask, v: t[k] == null ? '' : `${t[k]} of 5`, look: t[k] == null ? NONE : LEVELS[k]!.looks[t[k]! - 1] ?? NONE })), { cap: 'Plan', v: t.plan_followed == null ? '' : t.plan_followed ? 'followed' : 'not followed', look: t.plan_followed == null ? NONE : t.plan_followed ? YES : NO }], say = l.filter(x => x.v).map(x => `${x.cap}: ${x.v}`).join('\n');
  return <Tip text={<span className="whitespace-pre-line">{say}</span>}><span className="inline-flex items-center align-middle" role="img" aria-label={say.replaceAll('\n', ', ')}>{l.map((x, i) => (all || x.v) && (!brief || i < 3) && <span key={x.cap} className={cx(!x.v && 'opacity-25', (i === 3 || i === 7) && 'ml-1.5')}><Candle look={x.look} h={h} /></span>)}</span></Tip>;
}
/** The question stays on top until the first answer. From then on the summary with the trade data takes over. */
export const useAsk = (t: Trade | null | undefined): { show: boolean } => ({ show: !!t && !felt(t) && t.plan_followed == null });
const AskBtn = ({ t }: { t: Trade }) => <Btn v="pri" className="shrink-0" onClick={() => modal('check', t.id)}>Quick check</Btn>;
export const FeltBar = ({ t, ask }: { t: Trade; ask: ReturnType<typeof useAsk> }) => ask.show ? <div className="panel shrink-0 mb-2 px-3 py-1 flex items-center gap-3 overflow-x-auto"><b className="shrink-0 w-20 leading-tight">How did you feel?</b><div><Felt t={t} className="grid-cols-8 w-[720px] shrink-0" /></div><span className="flex-1" /><AskBtn t={t} /></div> : null;
export const FeltCard = ({ t, ask }: { t: Trade; ask: ReturnType<typeof useAsk> }) => ask.show ? <div className="rounded-md bg-bg2 p-2 mb-3"><div className="flex items-center px-1 mb-1"><b className="flex-1">How did you feel?</b><AskBtn t={t} /></div><div><Felt t={t} big /></div></div> : null;
/** Only what was answered, as faces. Tap a face to change it. The rest is one click away. */
export function FeltSum({ t, h = 44 }: { t: Trade; h?: number }) {
  const any = felt(t) || t.plan_followed != null || t.mistakes.length > 0;
  return <div className="flex flex-wrap items-center gap-x-2 gap-y-1 -ml-1"><Felt t={t} answered h={h} className="contents" /><Guilty t={t} h={h} />{!full(t) && <Btn v={any ? 'gho' : undefined} onClick={() => modal('check', t.id)}>{any ? 'Add more' : 'Quick check'}</Btn>}</div>;
}
/** Once answered, it belongs to the rest of the trade data. */
export const FeltData = ({ t }: { t: Trade }) => <div className="border-t pt-3 mt-4"><div className="text-[11.5px] text-mute mb-1">How you felt</div><FeltSum t={t} /></div>;
/** The face of a trade: what was felt in it, else after, before, the mistake, else the plain result. */
export const moodOf = (t: Trade): string => { const l = t.emo_during[0] ?? t.emo_after[0] ?? t.emo_before[0] ?? t.mistakes[0]; return l ? get().dicts.labels.get(l) ?? l : t.net_u < 0 ? 'Frustrated' : 'Confident'; };
/** The face of a day: the trade that decided its result. */
export const dayMood = (l: Trade[]): string => { const n = l.reduce((s, t) => s + t.net_u, 0), side = l.filter(t => n < 0 ? t.net_u < 0 : t.net_u >= 0), x = (side.length ? side : l).reduce((a, b) => Math.abs(b.net_u) > Math.abs(a.net_u) ? b : a); return moodOf(x); };
