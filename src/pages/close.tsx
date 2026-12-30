import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ArrowLeft, Check as Tick, Target, X } from 'lucide-react';
import type { Json, Trade } from '../core/types.ts';
import { closable, flip, FOCUS, followed, lines, suggest } from '../core/close.ts';
import { perf } from '../core/metrics.ts';
import { fromU } from '../core/money.ts';
import { addDays, dow } from '../core/time.ts';
import { display } from '../core/importers.ts';
import { burst, mutate, q, uid } from '../lib/db.ts';
import { patchTrades } from '../lib/journal.ts';
import { dayChecks, useSupport } from '../lib/discipline.ts';
import { get, go, modal, set, toast, today, useBe, useStore } from '../lib/store.ts';
import { play } from '../lib/sound.ts';
import { day as fday, pl, plural, rr, tm, tone } from '../lib/format.ts';
import { typing } from '../lib/keys.ts';
import { Btn, Inp, Modal, Tip, cx } from '../ui/kit.tsx';
import { Candle, lookOf } from '../ui/moods.tsx';
import { aim, NO, OUT, topMistakes, WELL, YES } from '../ui/closing.ts';
import { felt } from '../ui/felt.tsx';
import { CheckBtn, Mini, Pick } from './check.tsx';
const DONE = "SELECT day FROM journal_entries WHERE period='day' AND json_extract(post,'$.done')";
/** The day waiting to be closed. Looks again every minute, because trading ends without a click. */
export function useClosable(): string | null {
  const ts = useStore(s => s.trades), rev = useStore(s => s.dataRev), ready = useStore(s => s.ready), [done, sd] = useState<Set<string> | null>(null), [n, sn] = useState(0);
  useEffect(() => { if (!ready) return; let on = true; void q(DONE).then(r => on && sd(new Set(r.map(x => x.day)))); return () => { on = false; }; }, [ready, rev]);
  useEffect(() => { const t = setInterval(() => sn(x => x + 1), 60000); return () => clearInterval(t); }, []); return useMemo(() => done && closable(ts, done, today(), Date.now()), [ts, done, n]);
}
/** After trading the top bar offers the day close. Older unchecked trades come back once the day is closed. */
export const CloseBtn = ({ brief }: { brief?: boolean }) => { const d = useClosable(); return d ? <Btn aria-label={brief ? 'Close the day' : undefined} onClick={() => modal('close', d)} tip={`Close ${fday(d)} in about a minute`} icon={<Candle look={lookOf('Calm')} h={20} />}>{brief ? 'Close' : 'Close the day'}</Btn> : <CheckBtn brief={brief} />; };
/** The one thing set at the last day close, shown when it matters. */
export function Focus({ before, className }: { before?: string; className?: string }) {
  const rev = useStore(s => s.dataRev), [x, sx] = useState<{ day: string; text: string } | null>(null), d = before ?? addDays(today(), 1);
  useEffect(() => { let on = true; void q("SELECT day, json_extract(post,'$.tomorrow') text FROM journal_entries WHERE period='day' AND day<?1 AND day>=?2 AND json_extract(post,'$.tomorrow')<>'' ORDER BY day DESC LIMIT 1", [d, addDays(d, -8)]).then(r => on && sx((r[0] as any) ?? null)); return () => { on = false; }; }, [d, rev]);
  return x ? <div className={cx('panel flex items-center gap-3 px-4 py-2', className)}><Target size={15} className="text-accent shrink-0" /><span className="text-ink2">{!before && x.day >= today() ? 'Focus for tomorrow' : 'Focus for today'}</span><b className="flex-1 truncate">{lines(x.text).join(', ')}</b><span className="hint narrow-hide">Set on {fday(x.day)}</span></div> : null;
}
type Step = { k: 'result' | 'guilty' | 'well' | 'mood' | 'focus' } | { k: 'trade'; id: string };
/** A guided end of the day. Every tap is stored at once and the whole day undoes as one step. */
function Guided({ d }: { d: string }) {
  const all = useStore(s => s.trades), labels = useStore(s => s.labels), sup = useSupport(), be = useBe();
  const ts = useMemo(() => all.filter(t => t.trading_date === d && t.status === 'closed').sort((a, b) => a.entry_ts - b.entry_ts), [all, d]), m = useMemo(() => perf(ts, { be_u: be }), [ts, be]), checks = useMemo(() => sup && ts.length ? dayChecks(ts, sup)[0]!.checks.filter(c => c.rule.kind !== 'postmarket') : [], [ts, sup]);
  const steps = useRef<Step[]>(ts.length ? [{ k: 'result' }, ...ts.filter(t => !felt(t)).map(t => ({ k: 'trade' as const, id: t.id })), { k: 'guilty' }, { k: 'well' }, { k: 'mood' }, { k: 'focus' }] : [{ k: 'well' }, { k: 'mood' }, { k: 'focus' }]).current, [i, si] = useState(0), [post, sp] = useState<Json | null>(null), row = useRef<{ id: string; post: Json } | null>(null), wait = useRef(0), [own, so] = useState(''), [pick, spk] = useState(() => [...ts].sort((a, b) => a.net_u - b.net_u)[0]?.id ?? '');
  useEffect(() => { let on = true; void q("SELECT id,post FROM journal_entries WHERE period='day' AND day=?1", [d]).then(r => { if (!on) return; const p = r[0] ? JSON.parse(r[0].post) : {}; row.current = { id: r[0]?.id ?? uid(), post: p }; sp(p); so(FOCUS.includes(p.tomorrow) ? '' : p.tomorrow ?? ''); }).catch(e => toast(e, 'error')); return () => { on = false; clearTimeout(wait.current); }; }, [d]);
  const one = <T,>(f: () => T): T => { burst.id = 'close' + d; try { return f(); } finally { burst.id = ''; } };
  const put = (x: Json): void => { const r = row.current; if (!r) return; r.post = { ...r.post, ...x }; sp(r.post); void one(() => mutate('Day close', [{ t: 'journal_entries', id: r.id, set: { period: 'day', day: d, post: r.post, updated_at: Date.now() } }])).then(() => set(s => ({ dataRev: s.dataRev + 1 }))).catch(e => toast(e, 'error')); };
  const trade = (id: string, x: Json): void => { void one(() => patchTrades([id], 'Day close', () => x, true)); };
  const st = steps[i], name = (id: string): string => labels.find(x => x.id === id)?.name ?? '', emo = labels.filter(x => x.kind === 'emotion' && !x.archived), mis = topMistakes(labels), cur = st?.k === 'trade' ? ts.find(t => t.id === st.id) : undefined, guilty = ts.find(t => t.id === pick) ?? ts[0], names = ts.flatMap(t => t.mistakes.map(name)).filter(Boolean);
  const finish = (): void => { let wrong = row.current?.post.wrong ?? null; for (const n of new Set(names)) wrong = flip(wrong, n, true); const f = followed(ts); put({ done: true, wrong, ...(f == null ? {} : { followed: f }) }); play('confirm'); };
  const to = (n: number): void => { clearTimeout(wait.current); if (n >= steps.length) finish(); si(Math.max(0, n)); }, next = (): void => to(i + 1), soon = (): void => { clearTimeout(wait.current); wait.current = window.setTimeout(next, 220); };
  const feel = (id: string): void => { if (!cur) return; play('toggle'); trade(cur.id, { emo_before: [id] }); if (cur.plan_followed != null) soon(); }, plan = (v: 0 | 1): void => { if (!cur) return; play('toggle'); trade(cur.id, { plan_followed: v }); if (cur.emo_before.length) soon(); };
  const blame = (id: string): void => { if (!guilty) return; play('toggle'); const on = guilty.mistakes.includes(id); trade(guilty.id, { mistakes: on ? guilty.mistakes.filter(x => x !== id) : [...guilty.mistakes, id] }); const still = !on || ts.some(t => t.id !== guilty.id && t.mistakes.includes(id)); put({ wrong: flip(row.current?.post.wrong, name(id), still) }); };
  const well = (x: string): void => { play('toggle'); put({ well: flip(row.current?.post.well, x) }); }, mood = (id: string): void => { play('toggle'); put({ emotions: [id] }); soon(); }, focus = (x: string): void => { play('toggle'); so(''); put({ tomorrow: x }); soon(); };
  const good = ts.length ? WELL : OUT, hints = suggest(names, checks), aims = [...hints, ...FOCUS.filter(x => !hints.includes(x))].slice(0, 8);
  useEffect(() => { const k = (e: KeyboardEvent): void => { if (!st || !post || typing(e) || e.metaKey || e.ctrlKey || e.altKey) return; if (e.key === 'Backspace') { e.preventDefault(); if (i) to(i - 1); return; } if (e.key === 'Enter' && !(e.target as HTMLElement).closest('button')) { e.preventDefault(); next(); return; } const n = +e.key - 1; if (!(n >= 0)) return; if (st.k === 'trade' && emo[n]) feel(emo[n]!.id); else if (st.k === 'mood' && emo[n]) mood(emo[n]!.id); else if (st.k === 'well' && good[n]) well(good[n]![0]); else if (st.k === 'focus' && aims[n]) focus(aims[n]!); else if (st.k === 'guilty' && mis[n]) blame(mis[n]!.id); }; addEventListener('keydown', k); return () => removeEventListener('keydown', k); });
  const close = (): void => modal(null), title = `Close the day, ${fday(d)}`;
  if (!post) return <Modal title={title} w={900} onClose={close}><div className="skel h-80" /></Modal>;
  if (!st) { const e = post.emotions?.[0]; return <Modal title="Day closed" w={560} onClose={close} foot={<><Btn onClick={() => { close(); go('journal', { id: d, tab: 'day' }); }}>Open Journal</Btn><Btn v="pri" onClick={close}>Close</Btn></>}><div className="flex items-center gap-6"><Candle look={lookOf(e ? name(e) : 'Calm')} h={132} /><div className="min-w-0 flex-1 space-y-2.5">{ts.length > 0 && <div><div className={cx('num text-[24px]', tone(m.net))}>{pl(m.net)}</div><div className="text-ink2">{rr(m.totalR)}, {plural(m.n, 'trade')}</div></div>}{([['Good', post.well], ['Guilty', post.wrong], ['Focus for tomorrow', post.tomorrow]] as const).map(([l, x]) => x && <div key={l}><div className="hint">{l}</div><b>{lines(x).join(', ')}</b></div>)}</div></div>{post.tomorrow && <p className="hint mt-4">MOG shows your focus on Home before the next session.</p>}</Modal>; }
  const Q: Record<Step['k'], string> = { result: 'That was your day', trade: 'Before you clicked, you were…', guilty: 'Any of these guilty?', well: ts.length ? 'What did you do well?' : 'No trades. What did you do instead?', mood: 'And how do you feel now?', focus: 'One thing for tomorrow' };
  const grid = (c: string, x: ReactNode): ReactNode => <div className={cx('grid gap-2', c)}>{x}</div>;
  return <Modal title={title} w={900} onClose={close} foot={<><Btn v="gho" icon={<ArrowLeft size={14} />} disabled={!i} onClick={() => to(i - 1)}>Back</Btn><span className="flex-1" /><Btn v="pri" icon={i === steps.length - 1 ? <Tick size={14} /> : undefined} onClick={next}>{i === steps.length - 1 ? 'Close the day' : 'Next'}</Btn></>}>
    <div className="flex gap-1" aria-label={`Step ${i + 1} of ${steps.length}`} role="img">{steps.map((_, k) => <span key={k} className="h-1 flex-1 -skew-x-12" style={{ background: k <= i ? 'var(--accent)' : 'var(--line2)' }} />)}</div>
    <div key={i} className="fadein min-h-[430px]">{cur && <div className="flex items-center gap-5 py-3 border-b"><div className="w-48 shrink-0"><div className="hint">Trade {ts.indexOf(cur) + 1} of {ts.length}</div><div className={cx('num text-[24px]', tone(cur.net_u))}>{pl(fromU(cur.net_u))}</div><div>{display(cur.contract_id)} {cur.direction === 1 ? 'long' : 'short'}, {tm(cur.entry_ts, false)}</div></div><Mini t={cur} /></div>}
      <h2 className="text-[20px] mt-4 mb-3">{Q[st.k]}</h2>
      {st.k === 'result' && <div className="grid grid-cols-2 gap-8"><div><div className={cx('num text-[34px] leading-tight', tone(m.net))}>{pl(m.net)}</div><div className="text-ink2 mb-4">{rr(m.totalR)}, {plural(m.n, 'trade')}{m.gross !== m.net && `, ${pl(m.gross)} before fees`}</div>{ts.map((t: Trade) => <div key={t.id} className="flex items-center gap-3 h-9 border-b last:border-0"><span className="text-ink2 w-12">{tm(t.entry_ts, false)}</span><span className="flex-1">{display(t.contract_id)} {t.direction === 1 ? 'long' : 'short'}</span><span className={tone(t.r)}>{rr(t.r)}</span><span className={cx('w-24 text-right', tone(t.net_u))}>{pl(fromU(t.net_u))}</span></div>)}</div>
        <div><b className="block mb-2">Your rules</b>{checks.length ? checks.map(c => <div key={c.rule.id} className="flex gap-2 py-1">{c.pass == null ? <Tip text="Not enough recorded to judge"><span className="w-3.5 text-mute text-center">?</span></Tip> : c.pass ? <Tick size={14} className="text-profit mt-0.5 shrink-0" /> : <X size={14} className="text-loss mt-0.5 shrink-0" />}<div>{c.rule.name}{c.why && <div className="hint">{c.why}</div>}</div></div>) : <p className="text-ink2">No active rules.</p>}</div></div>}
      {cur && <>{grid('grid-cols-7', emo.map((e, n) => <Pick key={e.id} l={e.name} n={n + 1} on={cur.emo_before.includes(e.id)} onClick={() => feel(e.id)}><Candle look={lookOf(e.name)} h={62} /></Pick>))}<div className="flex items-center gap-3 mt-4"><h2 className="text-[17px] flex-1">Did you follow your plan?</h2><div className="grid grid-cols-2 gap-2 w-80"><Pick l="Yes, like a pro" on={cur.plan_followed === 1} onClick={() => plan(1)}><Candle look={YES} h={62} /></Pick><Pick l="Nope, I freestyled" on={cur.plan_followed === 0} onClick={() => plan(0)}><Candle look={NO} h={62} /></Pick></div></div></>}
      {st.k === 'guilty' && guilty && <>{ts.length > 1 && <div className="flex flex-wrap gap-1.5 mb-3" role="group" aria-label="Trade">{ts.map((t, n) => <button key={t.id} type="button" className={cx('btn', t.id === guilty.id && 'border-accent! bg-[color-mix(in_srgb,var(--accent)_18%,var(--panel))]!')} aria-pressed={t.id === guilty.id} onClick={() => spk(t.id)}>Trade {n + 1} <span className={tone(t.net_u)}>{pl(fromU(t.net_u))}</span>{t.mistakes.length > 0 && <span className="text-ink2">{t.mistakes.length}</span>}</button>)}</div>}{grid('grid-cols-6', mis.map((x, n) => <Pick key={x.id} l={x.name} n={n + 1} on={guilty.mistakes.includes(x.id)} onClick={() => blame(x.id)}><Candle look={lookOf(x.name)} h={78} /></Pick>))}</>}
      {st.k === 'well' && grid(ts.length ? 'grid-cols-3' : 'grid-cols-4', good.map(([x, l], n) => <Pick key={x} l={x} n={n + 1} on={lines(post.well).includes(x)} onClick={() => well(x)}><Candle look={l} h={100} /></Pick>))}
      {st.k === 'mood' && grid('grid-cols-7', emo.map((e, n) => <Pick key={e.id} l={e.name} n={n + 1} on={post.emotions?.includes(e.id)} onClick={() => mood(e.id)}><Candle look={lookOf(e.name)} /></Pick>))}
      {st.k === 'focus' && <>{grid('grid-cols-4', aims.map((x, n) => <Pick key={x} l={x} n={n + 1} on={post.tomorrow === x} onClick={() => focus(x)}><Candle look={aim(x)} h={84} />{n < hints.length && <span className="hint absolute right-2 top-1.5">From today</span>}</Pick>))}<Inp className="mt-4" aria-label="Focus in your own words" placeholder="Or in your own words" value={own} onChange={e => { so(e.target.value); put({ tomorrow: e.target.value.trim() || null }); }} onKeyDown={e => { if (e.key === 'Enter') next(); }} /></>}
    </div></Modal>;
}
/** The open trading day without waiting for the end of trading, because someone asked for it. */
const openDay = async (): Promise<string | null> => closable(get().trades, new Set((await q(DONE)).map(x => x.day)), today(), Date.now(), 0);
/** Without a day it takes the open trading day first, then today or the last weekday. */
export function CloseModal({ day }: { day?: string | null }) { const [d, sd] = useState(day ?? null); useEffect(() => { if (!d) void openDay().then(x => { const t = today(), w = dow(t); sd(x ?? (w % 6 ? t : addDays(t, w === 0 ? -2 : -1))); }).catch(e => { toast(e, 'error'); modal(null); }); }, []); return d ? <Guided d={d} /> : null; }
