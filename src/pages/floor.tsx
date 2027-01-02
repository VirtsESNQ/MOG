import {Terminal} from '../floor/Terminal';
import { useFriends, VisitPanel } from '../floor/Visit.tsx';
import { useVisit, visitBars } from '../lib/visit.ts';
import {PlayMenu} from '../floor/Play';
import type {Level} from '../floor/tower';
import { Menu, type Page } from '../floor/Menu.tsx';
import { Replay } from '../floor/Replay.tsx';
import { Wall,readWall,type Assignment } from '../floor/Wall.tsx';
/** 3D mode: the journal as a trading floor to walk through. Everything on the walls is real, and everything can be opened. */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, CandlestickChart, Footprints, Hand, Map as MapIcon, SlidersHorizontal, Smartphone, Users } from 'lucide-react';
import type { Bar, Trade } from '../core/types.ts';
import { TICKER, nameOf, type Quote } from '../core/markets.ts';
import { addDays, DAY, MIN, NY, dayOf } from '../core/time.ts';
import { pl } from '../lib/format.ts';
import { native, outside, q } from '../lib/db.ts';
import { tradeBars } from '../lib/journal.ts';
import { candles, kept, newest, price, quotes, useMarkets } from '../lib/markets.ts';
import { get, go, goBack, modal, onPhone, onWindows, openTrade, setSetting, today, useCounted, useStore } from '../lib/store.ts';
import { isGun, TOOLS, type ToolId } from '../floor/toys.ts';
import { untilOpen } from '../floor/clock.ts';
import { LiveTV } from '../floor/LiveTV.tsx';
import { crew } from '../floor/crew.ts';
import { Life, type Data, type Talk } from '../floor/life.ts';
import { DEPTS } from '../floor/plan.ts';
import { plain } from '../floor/boards.ts';
import { useItems } from '../lib/items.ts';
import * as S from '../floor/screens.ts';
import { World, type Ask } from '../floor/world.ts';
import { css } from '../ui/chart.tsx';
import { felt, moodOf } from '../ui/felt.tsx';
import { lookOf } from '../ui/moods.tsx';
import { Btn, Empty, Pop, Seg, Spin, Toggle, cx } from '../ui/kit.tsx';
import { MarketPanel } from './market.tsx';
import { tradeName } from './trade.tsx';
import { fromU } from '../core/money.ts';
/** Where you stood when you left through a page, so that Back brings you to the same spot. */
const initialInventory: ToolId[] = ['cigar', 'pistol', 'carbine', 'foam', 'paint', 'money', 'grav', 'freeze', 'bull', 'revolver','shotgun','rifle','coffee','whisky','foamer','horn'];
let spot: ReturnType<World['save']> | null = null;
export function Floor() {
  const [inventory,sortGear]=useState<ToolId[]>(()=>{
    try{const a=JSON.parse(localStorage.getItem('mog.gear')??'null');if(Array.isArray(a)&&a.length===initialInventory.length&&initialInventory.every(i=>a.includes(i)))return a;}catch{}
    return initialInventory;
  });
  const hotkeys=useRef(inventory);hotkeys.current=inventory;
  const [arrange,reorder]=useState(false),[selected,selectGear]=useState(-1);
  function swapGear(i:number,j:number){
    if(i<0||j<0||i>=inventory.length||j>=inventory.length)return;
    const a=inventory.slice();[a[i],a[j]]=[a[j]!,a[i]!];sortGear(a);selectGear(-1);
    try{localStorage.setItem('mog.gear',JSON.stringify(a));}catch{}
  }
  const cv = useRef<HTMLCanvasElement>(null), w = useRef<World | null>(null), life = useRef<Life | null>(null), tags = useRef<HTMLDivElement>(null), bar = useRef<HTMLElement>(null), [ready, sr] = useState(false), [bad, sb] = useState(''), [label, sl] = useState(''), [view, sv] = useState<'walk' | 'over'>('walk'), [mk, sm] = useState<{ s: string; slot: number | null } | null>(null), [talk, st] = useState<Talk | null>(null), [hint, sh] = useState(!spot), [keyed, sk] = useState(false), [hold, sHold] = useState<'on' | 'off' | 'no'>('off'), [held, sHeld] = useState(''), [phone, sPhone] = useState(false), [msg, sMsg] = useState<{ s: string; n: number } | null>(null), slot = useRef<number | null>(null);
  // At a friend's, every wall shows the journal of that friend. Nothing of it is stored.
  const own = useCounted(), guest = useVisit(v => v.mode === 'guest' && v.status === 'in'), shown = useVisit(v => v.trades), friend = useVisit(v => v.host), ts = guest ? shown : own, away = useRef(guest), [door, sDoor] = useState(false); away.current = guest;
  const rev = useStore(s => s.dataRev), hide = useStore(s => s.s.hideMoney), be = useStore(s => s.s.be), on = useStore(s => s.s.network), baseWall = useStore(s => s.s.floorWall), panel = useStore(s => s.panel), md = useStore(s => s.modal), dr = useStore(s => s.drill), labels = useStore(s => s.labels), gfx = useStore(s => s.s.floorGfx), tvs = useStore(s => s.s.floorTV), air = useStore(s => s.s.floorAir), speed = useStore(s => s.s.floorSpeed), fov = useStore(s => s.s.floorFov), invert = useStore(s => s.s.floorInvert), run = useStore(s => s.s.floorRun), sway = useStore(s => s.s.floorSway), [here, sHere] = useState(''), qs = useMarkets(s => s.quotes), mrev = useMarkets(s => s.rev), merr = useMarkets(s => s.error);
  const [terminal,setTerminal]=useState(false);
  const model=useStore(s=>s.s.ollama);
  useFriends(ready ? w.current : null, ready ? life.current : null, useCallback(s => sMsg({ s, n: performance.now() }), [])); useEffect(() => { if (life.current) life.current.away = guest; sAt(0); sTp(0); const d = shown[0]?.trading_date; if (guest && d) { sMonth(d.slice(0, 7)); w.current?.go('start'); } }, [guest, shown]);
  const [fun,setFun]=useState(false);
  const [menu,setMenu]=useState<Page|null>(()=>spot||matchMedia('(pointer:coarse)').matches?null:'menu');
  const [replay,setReplay]=useState(false);
  const [layout,setLayout]=useState<Assignment[]|null>(()=>readWall(3)),[studio,showStudio]=useState(false);
  const screens=useMemo(()=>layout??Array.from(new Set([...baseWall, ...TICKER, 'MSFT', 'AMD'])).slice(0, 12).map(symbol=>({symbol,span:'5M' as const})),[baseWall,layout]);
  const wall=useMemo(()=>screens.map(i=>i.symbol),[screens]);
  const [countdown, setCountdown] = useState(() => untilOpen(Date.now()));
  useEffect(() => {
    const t = setInterval(() => setCountdown(untilOpen(Date.now())), 1000);
    return () => clearInterval(t);
  }, []);
  useEffect(() => {
    w.current?.screens.countdown!.paint(g => {
      g.fillStyle = '#080d16'; g.fillRect(0, 0, 1200, 140);
      g.fillStyle = '#edc689'; g.font = 'bold 54px system-ui'; g.fillText('NY OPEN  /  09:30', 32, 90);
      g.fillStyle = '#fff'; g.font = 'bold 100px monospace'; g.fillText(countdown, 680, 104);
    });
  }, [ready, countdown]);
  const [month, sMonth] = useState(() => (ts.find(t => t.status === 'closed')?.trading_date ?? today()).slice(0, 7)), [at, sAt] = useState(0), [ev, sEv] = useState<S.Ev[]>([]), [old, sOld] = useState<S.Ev[]>([]), accounts = useStore(s => s.accounts), [tp, sTp] = useState(0), [cb, sCb] = useState<{ id: string; b: Bar[] }>({ id: '', b: [] }), [wrev, sW] = useState(0), touch = useMemo(() => matchMedia('(pointer:coarse)').matches || onPhone(), []);
  const done = useMemo(() => ts.filter(t => t.status === 'closed').sort((a, b) => b.entry_ts - a.entry_ts), [ts]), mates = useMemo(() => crew(ts, id => labels.find(x => x.id === id)?.name as string | undefined), [ts, labels]), last = done[0]?.trading_date ?? '', lastDay = useMemo(() => done.filter(t => t.trading_date === last), [done, last]), best = useMemo(() => [...lastDay].sort((a, b) => b.net_u - a.net_u)[0], [lastDay]), cur = done[Math.min(at, done.length - 1)], mood = (t?: Trade): string => t && felt(t) ? moodOf(t) : '';
  const replayRef=useRef(replay); replayRef.current=replay;
  const curR = useRef(cur); curR.current = cur; const close = useRef(() => {}), wallR = useRef(wall); wallR.current = wall; const talkR = useRef(talk); talkR.current = talk;
  const leave = useCallback(() => { spot = null; if (get().back.length) goBack(); else go('home'); }, []);
  /** Puts a trade on the wall for looking back and walks there. */
  const show = (id: string): void => { const i = done.findIndex(t => t.id === id); if (i >= 0) sAt(i); w.current?.go('review'); }, showR = useRef(show); showR.current = show;
  const [bag, setBag] = useState(false);
  const equip = (id: ToolId) => {
    const l = life.current;
    l?.phone(false); l?.bye(); w.current?.show('walk');
    l?.toys.take(l.toys.tool === id ? null : id);
    setBag(false); setTV(null); sh(false);
  };
  const [tv, setTV] = useState<number | null>(null);
  const watch = (i = 0, both = false) => {
    const x = w.current; x?.release(); life.current?.phone(false); life.current?.toys.drop(); x?.show('walk');
    if (both) x?.go(i >= 2 ? 'traders' : 'broadcast'); else if (x) {
      const o=x.broadcasts[i]!,a=o.rotation.y,d=(o.userData.tvWidth ?? 7.2)/7.2*Math.min(i<2?11:9,Math.max(4.5,6.1/x.cam.aspect));
      x.glide(o.position.x+Math.sin(a)*d,o.position.z+Math.cos(a)*d,a,0,o.position.y);
    }
    setTV(i); setBag(false); sh(false);
  };
  const act = useRef((_: string) => {}); act.current = id => { if (away.current && (id === 'journal' || id === 'add')) return sMsg({ s: 'You are visiting. Go home to write in your own journal.', n: performance.now() }); if(replay && /^m\d+$/.test(id))return; if (id.startsWith('broadcast')) return watch(+id.slice(-1)); if (life.current?.act(id)) return; if (/^m\d$/.test(id)) { slot.current = +id[1]!; life.current?.big(wallR.current[+id[1]!]!); } else if (id === 'markets') life.current?.big(wallR.current[0]!); else if (id === 'lift') w.current?.openLift(); else if (id === 'leave') leave(); else if (id === 'journal') modal('close'); else if (id === 'add') modal('entry'); };
  useEffect(() => {
    let x: World, l: Life; const me = get().trades.filter(t => t.status === 'closed').sort((a, b) => b.entry_ts - a.entry_ts)[0], C = { up: css('--profit'), down: css('--loss'), accent: css('--accent'), font: getComputedStyle(document.body).fontFamily };
    try {
      x = new World(cv.current!, C, lookOf(me && felt(me) ? moodOf(me) : 'Focused'), { label: sl, view: sv, moved: () => sh(false), keys: sk, hold: v => { sHold(v); if (v === 'on') sh(true); }, act: id => act.current(id), person: p => life.current?.meet(p), key: k => ask.current(k) });
      x.openLift=()=>ask.current('go');
      x.notice=s=>sMsg({s,n:performance.now()});
      l = life.current = new Life(x, C, { note: s => sMsg({ s, n: performance.now() }), talk: st, held: sHeld, power: (v, mark) => { if (bar.current) { bar.current.dataset.mark = mark ? '1' : ''; bar.current.style.setProperty('--p', String(v)); bar.current.hidden = v <= 0; } }, phone: sPhone, load: (s, span) => { if (get().s.network) void candles(s, span).then(() => life.current?.drawBig()).catch(() => 0); }, market: s => sm({ s, slot: slot.current }), review: id => showR.current(id), page: p => { if (p === 'leave') leave(); else if (p === 'overview') x.show('over'); else if (away.current) sMsg({ s: 'You are visiting. Go home to open your own journal.', n: performance.now() }); else if (p === 'journal') modal('close'); else if (p === 'add') modal('entry'); else go('review'); }, tags: () => tags.current }); x.space = () => l.space();
      x.deskFocus = (o, id) => {
        if(replayRef.current)return;
        const mine = offR.current; if (mine && /^m\d+$/.test(id)) { show(mine[Number(id.slice(1)) % mine.length]!.id); return; }
        const i = /^m\d+$/.test(id) ? Number(id.slice(1)) : -1;
        slot.current = i >= 0 && i < 6 ? i : null;
        l.inspect(o, wallR.current[i] ?? id);if(!touch)sMsg({s:'[ ] Switch monitor · Esc Lean back',n:performance.now()});
      };
    } catch (e) { console.error(e); sb('This device cannot show 3D graphics.'); return; }
    w.current = x;if(import.meta.env.VITE_FLOOR_CHECK==='1')(window as any).bench=x; if (spot) x.load(spot); if (import.meta.env.DEV) { (window as any).__floor = x; (window as any).__life = l; }
    const clock = setInterval(() => { if (!x.paused) l.second(); }, 1000);
    if (!spot) x.go('start'); sr(true); return () => { if (get().route.page !== 'floor' && get().back.at(-1)?.page === 'floor') spot = x.save(); clearInterval(clock); l.dispose(); x.dispose(); w.current = life.current = null; };
  }, []);
  // The traders and the screens
  useEffect(() => { if (ready) { w.current!.staff(mates.map((m, i) => ({ name: m.name, look: lookOf(m.name), roam: false }))); life.current!.mates(mates); st(null); } }, [ready, mates]);
  useEffect(() => { let live = true; if (!cur) return; if (guest) { sCb({ id: cur.id, b: visitBars(cur.id) }); return; } void tradeBars(cur).then(b => { if (live) sCb({ id: cur.id, b }); }).catch(() => 0); return () => { live = false; }; }, [cur, rev, guest]);
  useEffect(() => { void q('SELECT ts,name,importance FROM economic_events WHERE ts>?1 AND ts<?2 ORDER BY ts LIMIT 200', [Date.now() - 90 * MIN, Date.now() + 8 * DAY]).then(r => sEv(r as S.Ev[])).catch(() => 0); void q('SELECT ts,name,importance FROM economic_events WHERE ts<?1 ORDER BY ts DESC LIMIT 140', [Date.now()]).then(r => sOld(r as S.Ev[])).catch(() => 0); }, [rev]);
  useEffect(() => { const x = w.current; if (!ready || !x) return; const s = x.screens, C = { up: css('--profit'), down: css('--loss'), accent: css('--accent'), font: getComputedStyle(document.body).fontFamily }, cal = month;
    s.equity!.paint((g, a, h) => S.equity(g, a, h, C, done, () => w.current?.go('fame'))); s.calendar!.paint((g, a, h) => S.calendar(g, a, h, C, done, cal, today(), n => sMonth(m => addDays(m + (n > 0 ? '-28' : '-01'), n > 0 ? 5 : -1).slice(0, 7)), (_, l) => { if (l.length) show(l[0]!.id); }));
    s.trades!.paint((g, a, h) => S.trades(g, a, h, C, done.slice(tp * 9), tradeName, t => show(t.id), () => sTp(n => (n + 1) * 9 < done.length ? n + 1 : 0))); s.review!.paint((g, a, h) => S.review(g, a, h, C, cur, cb.id === cur?.id ? cb.b : [], tradeName, mood(cur), n => sAt(i => Math.max(0, Math.min(done.length - 1, i + n))), t => { if (!away.current) openTrade(t.id); }));
    s.board!.paint((g, a, h) => S.board(g, a, h, C, best, tradeName, mood(best), t => show(t.id))); s.wrapped!.paint((g, a, h) => S.wrapped(g, a, h, C, last, lastDay, () => w.current?.go('cinema'))); s.news!.paint((g, a, h) => S.news(g, a, h, C, ev, dayOf(Date.now(), NY), Date.now(), () => w.current?.go('arch')));
  }, [ready, done, month, cur, cb, best, last, lastDay, ev, hide, be, tp]);
  useEffect(() => { const x = w.current; if (!ready || !x) return; const C = { up: css('--profit'), down: css('--loss'), accent: css('--accent'), font: getComputedStyle(document.body).fontFamily }; if(replay)return; const late = wall.map((sy, i) => setTimeout(() => x.screens['m' + i]?.paint((g, a, h) => S.market(g, a, h, C, newest(qs[sy]), nameOf(sy)+' · '+screens[i]!.span, kept(sy, screens[i]!.span), on ? merr ? 'No connection to the prices' : 'Loading the chart' : 'Market data requests are off')), i * 40)); x.screens.band!.paint((g, a, h) => S.band(g, a, h, C, TICKER.map(k => newest(qs[k])!).filter(Boolean), done, tradeName)); /* one a frame, so that walking does not stutter */ return () => late.forEach(clearTimeout); }, [ready, mrev, wrev, wall, on, merr, done, hide,replay]);
  // Without live prices the market screens show your own latest trades instead of nothing
  const [past, sPast] = useState<Record<string, Bar[]>>({}), dozen = useMemo(() => done.slice(0, 12), [done]), offR = useRef<Trade[] | null>(null); offR.current = on || !dozen.length ? null : dozen;
  useEffect(() => { if (on || !ready) return; let live = true; void (async () => { const m: Record<string, Bar[]> = {}; for (const t of dozen) { m[t.id] = guest ? visitBars(t.id) : await tradeBars(t).catch(() => []); if (!live) return; } sPast(m); })(); return () => { live = false; }; }, [on, ready, dozen, guest, rev]);
  useEffect(() => { const x = w.current; if (!ready || !x || on || replay || !dozen.length) return; const C = { up: css('--profit'), down: css('--loss'), accent: css('--accent'), font: getComputedStyle(document.body).fontFamily }, late = wall.map((_, i) => setTimeout(() => { const t = dozen[i % dozen.length]!; x.screens['m' + i]?.paint((g, a, h) => { g.save(); g.scale(a / 1200, h / 675); const z = S.review(g, 1200, 675, C, t, past[t.id] ?? [], tradeName, mood(t), null, k => show(k.id)); g.restore(); return z.map(q => ({ ...q, x: q.x * a / 1200, y: q.y * h / 675, w: q.w * a / 1200, h: q.h * h / 675 })); }); }, 500 + i * 40)); return () => late.forEach(clearTimeout); }, [ready, on, dozen, past, wall, replay, hide]);
  // The journal wall in the departments
  const wrote = useItems<{ text: string }>('learning', 'created_at DESC, rowid DESC'), plans = useStore(s => s.strategies), stopPts = useStore(s => s.s.slPts), goal = useStore(s => s.s.tpPts);
  const book = useMemo<Data['book']>(() => { const names = new Map(labels.map(x => [x.id, String(x.name)])), ways = new Map(plans.map(x => [x.id, String(x.name)])); return { ts: done, name: tradeName, label: id => names.get(id) ?? '', plan: t => [ways.get(t.strategy_id ?? ''), t.setup].filter(Boolean).join(', '), lessons: guest ? [] : [...(wrote ?? []).map(x => ({ text: x.d.text, at: x.at })), ...done.filter(t => t.lessons && plain(t.lessons)).map(t => ({ text: plain(t.lessons!), at: t.exit_ts ?? t.entry_ts, trade: t.id }))].sort((a, b) => b.at - a.at), sl: stopPts, tp: goal, guest }; }, [done, labels, plans, wrote, stopPts, goal, guest]);
  // What the staff, the departments and the rooms know
  useEffect(() => { const l = life.current; if (!ready || !l) return; const Q: Record<string, Quote> = {}; for (const k in qs) { const x = newest(qs[k]); if (x) Q[k] = x; } const d = today(), limit = accounts.some(a => !a.archived && (a.rules?.dailyLoss ?? 0) > 0 && fromU(done.filter(t => t.account_id === a.id && t.trading_date === d).reduce((n, t) => n + t.net_u, 0)) <= -a.rules.dailyLoss!); const D: Data = { done, ev, old, quotes: Q, bars: kept, price, note: on ? merr ? 'No connection to the prices' : '' : 'Market data requests are off', money: v => pl(v), name: tradeName, tradeBars: cb.b, tradeName: cur ? tradeName(cur) : '', limit, lastNet: null, book }; l.data = D; l.fresh(); }, [ready, done, ev, old, mrev, wrev, on, merr, cb, accounts, hide, book]);
  // The model on the round table: the trade that is open in Chart Review, with its real prices
  useEffect(() => { const x = w.current; if (!ready || !x) return; const t = cur; if (!t?.exit_ts || t.avg_exit_u == null || cb.id !== t.id) { x.model([], null); return; } const pad = Math.max(12 * MIN, (t.exit_ts - t.entry_ts) * .3), raw = cb.b.filter(b => b.t >= t.entry_ts - pad && b.t < t.exit_ts! + pad), n = Math.max(1, Math.ceil(raw.length / 38)), bits = Array.from({ length: Math.ceil(raw.length / n) }, (_, i) => { const q = raw.slice(i * n, i * n + n); return { o: q[0]!.o, h: Math.max(...q.map(b => b.h)), l: Math.min(...q.map(b => b.l)), c: q.at(-1)!.c }; }), a = raw[0]?.t ?? 0, span = (raw.at(-1)?.t ?? 1) + MIN - a, X = (v: number): number => Math.max(0, Math.min(1, (v - a) / span)); x.model(bits, bits.length > 2 ? { x0: X(t.entry_ts), y0: fromU(t.avg_entry_u), x1: X(t.exit_ts), y1: fromU(t.avg_exit_u), won: t.net_u >= 0 } : null); x.screens.holo!.paint((g, a, h) => S.plate(g, a, h, { up: css('--profit'), down: css('--loss'), accent: css('--accent'), font: getComputedStyle(document.body).fontFamily }, t, tradeName)); }, [ready, cur, cb, hide]);
  useEffect(() => { if (ready) life.current?.weather(lastDay.length > 0 && lastDay.reduce((n, t) => n + t.net_u, 0) < 0); }, [ready, lastDay]);
  useEffect(() => { if (ready && w.current) w.current.gfx = gfx; }, [ready, gfx]); useEffect(() => { if (ready && w.current) w.current.tvMax = tvs; }, [ready, tvs]); useEffect(() => { if (ready && w.current) { w.current.sound.ambient = air; w.current.speed = speed; } }, [ready, air, speed]); useEffect(() => { const x = w.current; if (!ready || !x) return; x.invert = invert; x.alwaysRun = run; x.sway = sway; x.view0 = fov; x.size(); }, [ready, fov, invert, run, sway]);
  // Prices are only asked for while someone is here and looking
  useEffect(() => { if (!on) return; let live = true, soon: ReturnType<typeof setTimeout> | undefined; const pass = (): void => { if (document.hidden) return; void quotes(wallR.current); for (const {symbol:s,span} of screens) void candles(s, span).then(() => { if (!live) return; clearTimeout(soon); soon = setTimeout(() => sW(n => n + 1), 300); }).catch(() => 0); }; pass(); const t = setInterval(pass, 60_000); return () => { live = false; clearInterval(t); clearTimeout(soon); }; }, [on, wall]);
  // The departments ask for their candles one after the other, and only once somebody is there
  useEffect(() => { if (!on || !ready) return; let live = true, busy = false; const at = new Map<string, number>(), l = [...new Set([...DEPTS.flatMap(d => d.mk), '@ND.1', '@SP.1', '@GC.1', '@CL.1', 'BTC.CM=', 'NVDA'])]; const t = setInterval(() => { const x = w.current; if (busy || !x || x.paused || document.hidden || !(x.seen.has('desks') || x.seen.has('games') || Math.hypot(x.where.x + 9, x.where.z - 5) < 6)) return; const s = l.find(k => Date.now() - (at.get(k) ?? 0) > 300_000); if (!s) return; at.set(s, Date.now()); busy = true; void candles(s, '5M').catch(() => 0).finally(() => { busy = false; if (live && !l.some(k => !at.has(k))) sW(n => n + 1); else if (live && at.size % 8 === 0) sW(n => n + 1); }); }, 350); return () => { live = false; clearInterval(t); }; }, [on, ready]);
  const busy = !!(studio || mk || panel || md || dr || menu); useEffect(() => { w.current?.pause(busy); }, [busy, ready]);
  // Esc always goes one step back towards walking. It never leaves the floor.
  close.current = () => { const l = life.current; if (menu) resume(); else if (door) sDoor(false); else if(terminal)setTerminal(false);else if(fun)setFun(false);else if(studio)showStudio(false);else if (bag) setBag(false); else if (tv !== null) setTV(null); else if (mk) sm(null); else if(replay)setReplay(false); else if (phone) l?.phone(false); else if (talk) l?.bye(); else if (l?.toys.tool) l.toys.drop(); else if (view === 'over') w.current?.show('walk'); else if (l?.leaning) l.returnToDesk(); else if (w.current?.panels[w.current.game]) w.current.game = ''; else if (!touch) setMenu('menu'); };
  const resume = (): void => { setMenu(null); const x = w.current; x?.pause(false); void x?.hold().then(ok => { if (!ok && !x.no) setTimeout(() => void x.hold(), 1300); }); };
  const tidy = (): void => { const x = w.current; if (x?.play.mode !== 'Walk') x?.play.start('Walk'); life.current?.toys.drop(); life.current?.phone(false); life.current?.small(); setReplay(false); setTV(null); setBag(false); setFun(false); sh(false); setMenu(null); };
  const level = (l: Level): void => { tidy(); sHere(''); const x = w.current; x?.visit(l); x?.pause(false); void x?.hold(); };
  const place = (id: string): void => { tidy(); sHere(id); const x = w.current; if (!x) return; x.pause(false); if (x.tower) x.visit(); if (id === 'traders') return watch(4, true); if (id === 'broadcast') return watch(0, true); if (id === 'darts') life.current?.toys.startDarts('hall'); else if (id === 'hoop') life.current?.toys.startHoop('hall'); else x.go(id); };
  const ask = useRef((_: Ask): void => {}); ask.current = k => { const x = w.current, l = life.current; if (!x || !l) return;
    if (k === 'menu' || k === 'go' || k === 'help') { if (menu === k) return resume(); if (busy && !menu || tv !== null) return; x.pause(true); setMenu(k); }
    else if (k === 'back') close.current(); else if (menu) return; else if (k === 'phone') l.phone(!l.phoneOn); else if (k === 'bag') { x.release(); setBag(v => !v); }
    else { const t = l.toys.tool, i = t ? hotkeys.current.indexOf(t) : -1, n = hotkeys.current.length; if (i < 0 && !x.onPad) return; equip(hotkeys.current[((i < 0 ? 0 : i + (k === 'next' ? 1 : -1)) + n) % n]!); } };
  useEffect(() => {
    const top = (): boolean => !!(get().panel || get().modal || get().drill || document.querySelector('.dlg,.pop[role]'));
    const k = (e: KeyboardEvent): void => {
      if(w.current?.game==='foos'&&/^[rftgujik]$/i.test(e.key))return;
      if (top() || /^(INPUT|TEXTAREA|SELECT)$/.test((e.target as HTMLElement).tagName) || e.metaKey || e.ctrlKey || e.altKey) return; const l = life.current, c = talkR.current?.choices[+e.key - 1]; if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); if (w.current?.release()) { const x = w.current; if (!x.panels[x.game] && !l?.phoneOn && !talkR.current) ask.current('menu'); return; } close.current(); return; } if (!l || e.repeat) return; if (e.key === 'Tab' || /^[mh]$/i.test(e.key)) { e.preventDefault(); ask.current(/^h$/i.test(e.key) ? 'help' : 'go'); return; } if (w.current?.paused) return;
      const game = w.current?.panels[w.current.game]; if (game && /^[1-9]$/.test(e.key)) { const b = game.buttons[+e.key - 1]; if (b) { e.preventDefault(); b[1](); } return; }
      if((e.key==='['||e.key===']')&&l.cycleMonitor(e.key==='['?-1:1)){e.preventDefault();return;}
      if (!talkR.current && !l.phoneOn && /^[1-9]$/.test(e.key)) { e.preventDefault(); equip(hotkeys.current[+e.key-1]!); return; }
      if (/^r$/i.test(e.key) && l.toys.tool) { l.toys.reload(); return; }
      if (/^f$/i.test(e.key) && l.toys.tool) { l.toys.inspect(); return; }
      if (/^i$/i.test(e.key)) { w.current?.release(); setBag(v=>!v); return; }
      if (c && /^[1-9]$/.test(e.key)) { e.preventDefault(); c.run(); } else if (/^[pP]$/.test(e.key)) { e.preventDefault(); l.phone(!l.phoneOn); } else if (/^[qQ]$/.test(e.key)) l.toys.drop();
    }; addEventListener('keydown', k, true); return () => removeEventListener('keydown', k, true);
  }, []);
  useEffect(() => { if (!msg) return; const t = setTimeout(() => sMsg(null), 4200); return () => clearTimeout(t); }, [msg]);
  useEffect(() => { if (!here) return; let a: { x: number; z: number } | null = null; const s = setTimeout(() => { const p = w.current?.where; a = p ? { x: p.x, z: p.z } : null; }, 2000), t = setInterval(() => { const p = w.current?.where; if (a && p && Math.hypot(p.x - a.x, p.z - a.z) > .8) sHere(''); }, 300); return () => { clearTimeout(s); clearInterval(t); }; }, [here]);
  useEffect(() => { if (!hint) return; const t = setTimeout(() => sh(false), 9000); return () => clearTimeout(t); }, [hint]);
  const tip = view === 'over' ? '' : touch ? hint && 'Drag to look around, walk with the stick. Tap anything to use it.' : hold === 'on' ? hint && 'Tab to go somewhere. H shows all keys.' : hold === 'no' ? hint && 'Walk with W A S D, drag to look around. H shows all keys.' : 'Click to look around with the mouse';
  if (bad) return <Empty title="3D mode is not available" action={<Btn onClick={leave}>Back to MOG</Btn>}>{bad}</Empty>;
  return <div className="floor" data-native={native && !onPhone() && !onWindows() || undefined}>
    {ready && w.current && w.current.broadcasts.map((_,i) => <LiveTV key={i} slot={i} world={w.current!} online={on} open={tv === i} close={() => setTV(null)} switchTo={() => watch((i+1)%w.current!.broadcasts.length)} />)}
    <canvas ref={cv} aria-label="Trading floor. Use the buttons below to go to a place." />{!ready && <div className="absolute inset-0 grid place-items-center"><Spin /></div>}
    {!busy && tv === null && <span className="openclock">NY open <b>{countdown}</b></span>}
    {ready && w.current && w.current.blockedFeeds.size>0 && !busy && tv===null && <button className="startfeeds" onClick={()=>w.current?.blockedFeeds.forEach(start=>start())}>Start live TV · {w.current.blockedFeeds.size}</button>}
    {ready && w.current && !busy && tv===null && <GameControls w={w.current} />}
    <div hidden={!!w.current?.tower} ref={tags} className="floortags" aria-hidden="true" />
    {talk && !busy && <div className="floorsay" role="dialog" aria-label={talk.who}><p className="floorwho"><b>{talk.who}</b>{talk.role}</p><p role="status">{talk.text}</p>{talk.p?.g.userData.staff&&<form className="floorchat" onSubmit={e=>{e.preventDefault();const input=e.currentTarget.elements.namedItem('line') as HTMLInputElement;if((e.nativeEvent as SubmitEvent).submitter?.getAttribute('value')==='local')void life.current?.improvise(input.value,model);else life.current?.reply(input.value);input.value='';}}><input autoComplete="off" name="line" aria-label="Talk locally" placeholder="Local chat · ask about work, markets or a task" maxLength={180} onKeyDown={e=>{if(e.key==='Escape')life.current?.bye();}}/><button>Send</button>{native&&!onPhone()&&model&&!/cloud|[\/]/i.test(model)&&<button value="local" title="Only this message and character role go to your local model">Ollama</button>}</form>}<div className="floorpick">{talk.choices.map((c, i) => <button type="button" key={c.l + i} onClick={c.run}>{!touch && i < 9 && <kbd>{i + 1}</kbd>}{c.l}</button>)}</div></div>}
    {msg && !busy && <div className="floornote" data-low={phone || undefined} role="status" key={msg.n}>{msg.s}</div>}<i ref={bar} className="floorpower" hidden />
    <div style={tv !== null ? {display:"none"} : {}} className="floortop" data-tauri-drag-region><Btn icon={<ArrowLeft size={16} />} onClick={leave}><span className="floorword">Leave the trading floor</span><span className="floorshort">Leave</span></Btn><span className="flex-1 self-stretch" data-tauri-drag-region />{!on && !outside.f && <Btn onClick={() => setSetting('network', true)}>Turn on market data</Btn>}{guest && <span className="floorguest">At {friend}’s</span>}<Btn icon={<Users size={16} />} aria-pressed={door} onClick={() => { w.current?.release(); setTV(null); setBag(false); life.current?.phone(false); sDoor(!door); }}>Visit</Btn><Btn icon={<CandlestickChart size={16} />} onClick={() => { life.current?.phone(false); life.current?.big(wall[0]!); }}>Charts</Btn><Btn icon={<Smartphone size={16} />} onClick={() => life.current?.phone(!phone)}>{phone ? 'Put away' : 'Phone'}</Btn><Btn icon={view === 'walk' ? <MapIcon size={16} /> : <Footprints size={16} />} onClick={() => w.current?.show(view === 'walk' ? 'over' : 'walk')}>{view === 'walk' ? 'Overview' : 'Walk'}</Btn>
      <Pop w={300} align="end" trigger={<button className="btn ico" aria-label="Options for 3D mode"><SlidersHorizontal size={16} /></button>}><div className="font-medium mb-2">Picture</div><Seg label="Picture" value={gfx} onChange={v => setSetting('floorGfx', v)} options={[['auto', 'Auto'], ['high', 'Full'], ['light', 'Light']]} /><p className="hint mt-1.5 mb-3">Full has reflections and glow. Light saves battery. Auto switches when this device gets slow.</p><div className="font-medium mb-2">Live screens at once</div><Seg label="Live screens at once" value={String(tvs)} onChange={v => setSetting('floorTV', +v)} options={[['1', 'One'], ['3', 'Three'], ['8', 'All']]} /><p className="hint mt-1.5 mb-3">The screens you look at play, the others rest. A screen with sound keeps playing. All of them at once needs a fast computer.</p><Toggle label="Sound of the room" hint="Keyboards, voices and the rain" on={air} onChange={v => setSetting('floorAir', v)} />{!touch && <label className="block mt-3"><span className="flex"><span className="flex-1">Mouse speed</span><span className="num text-ink2">{Math.round(speed * 100)}%</span></span><input type="range" className="w-full" min={.4} max={2} step={.1} value={speed} onChange={e => setSetting('floorSpeed', +e.target.value)} /></label>}<p className="hint mt-3">It rains outside when your last trading day was red.</p></Pop></div>
    {replay && w.current && <Replay w={w.current} trades={done} close={()=>setReplay(false)}/>}
    {door && !busy && <VisitPanel close={() => sDoor(false)} />}
    {terminal&&life.current&&<Terminal life={life.current} online={on} close={()=>setTerminal(false)}/>}
    {fun && w.current && <PlayMenu play={w.current.play} close={()=>setFun(false)}/>}
    {menu && ready && w.current && !md && !panel && !dr && <Menu page={menu} set={setMenu} w={w.current} resume={resume} leave={leave} desk={() => { tidy(); w.current?.pause(false); w.current?.go('desk'); }} place={place} level={level} events={ev.filter(x => x.ts > Date.now())} />}
    {studio && w.current && life.current && <Wall world={w.current} life={life.current} wall={screens} set={a=>{setLayout(a);try{localStorage.setItem('mog.wall.3',JSON.stringify(a));}catch{}}} close={()=>showStudio(false)}/>}
    {bag && !busy && <div className="floorbag" role="group" aria-label="Inventory">
      <button aria-pressed={arrange} onClick={()=>{reorder(!arrange);selectGear(-1);}}>{arrange?'Done':'Reorder'}</button>
      {inventory.map((id,i)=><button key={id} draggable onDragStart={e=>e.dataTransfer.setData('application/x-mog-slot',String(i))} onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();const v=e.dataTransfer.getData('application/x-mog-slot');if(/^\d+$/.test(v))swapGear(+v,i);}} aria-pressed={arrange?selected===i:life.current?.toys.tool===id} onClick={()=>arrange?(selected<0?selectGear(i):swapGear(selected,i)):equip(id)}><kbd>{i<9?i+1:'·'}</kbd>{TOOLS[id].l}</button>)}
      <button onClick={()=>{life.current?.toys.collect();setBag(false);}}>Collect gear</button>
      <button onClick={()=>{life.current?.toys.drop();setBag(false);}}>Empty hands</button>
    </div>}
    {held && !busy && !bag && <div className="floorheld"><span>{held}</span>
      <div className="gearActions"><button onClick={()=>life.current?.toys.inspect()}>Inspect{!touch && ' · F'}</button>
      {isGun(life.current?.toys.tool??null) && <button onClick={()=>life.current?.toys.reload()}>Reload{!touch && ' · R'}</button>}</div>
      <button onClick={()=>life.current?.toys.placeHere()}>Set down</button>
      <button type="button" onClick={() => life.current?.toys.drop()}><Hand size={15} />Put away{!touch && <kbd>Q</kbd>}</button></div>}
    {tv === null && !busy && !talk && !bag && !w.current?.game && !['chess','poker'].includes(here) && (label ? <div className="floorhint" data-act="1">{(keyed || hold === 'on' || w.current?.onPad) && <kbd>{w.current?.onPad ? 'X' : 'E'}</kbd>}{label}</div> : tip && !held && !phone && <div className="floorhint">{tip}</div>)}
    {(keyed || hold === 'on' || w.current?.onPad) && view === 'walk' && !busy && <i className="floordot" data-on={!!label} />}
    {touch && view === 'walk' && !busy && <Stick move={(x, y) => { if (w.current) w.current.stick = [x, y]; if (x || y) sh(false); }} />}
    {touch && view === 'walk' && !busy && <div className="floortouch"><button onPointerDown={() => w.current?.jump()} onPointerUp={() => w.current?.leap.let()}>Jump</button><button onClick={() => w.current?.duck(!w.current.low)}>Crouch</button></div>}
    <nav className="floorbar" data-away={hold === 'on' || undefined} aria-label="Places on the floor"><button onClick={()=>ask.current('go')}>Go somewhere{!touch && ' · Tab'}</button><button aria-pressed={bag} onClick={()=>{if(w.current?.tower)w.current.visit();w.current?.release();setBag(v=>!v);}}>Inventory{!touch && ' · I'}</button><button onClick={()=>{w.current?.release();setTV(null);setBag(false);showStudio(true);}}>Studio</button><button onClick={()=>{const x=w.current;if(!x)return;x.release();if(x.tower)x.visit();setTV(null);setBag(false);life.current?.toys.drop();life.current?.phone(false);setFun(true);}}>Play</button><button aria-pressed={replay} onClick={()=>{w.current?.release();setTV(null);setBag(false);life.current?.toys.drop();life.current?.small();if(!replay)w.current?.go('markets');setReplay(!replay);}}>Replay</button><button onClick={()=>{w.current?.release();setTerminal(true);}}>Terminal</button>{!touch && <button onClick={()=>ask.current('help')}>Controls · H</button>}</nav>
    {mk && <><div className="ovl absolute! z-20!" onClick={() => sm(null)} /><MarketPanel symbol={mk.s} slot={mk.slot} pick={s => sm(m => ({ s, slot: m?.slot ?? null }))} onClose={() => sm(null)} /></>}</div>;
}
/** The thumb stick on iPhone and iPad. It moves to where the thumb lands, so nobody has to look for it. */
function GameControls({w}:{w:World}){
  const [,refresh]=useState(0);
  useEffect(()=>{const t=setInterval(()=>refresh(i=>i+1),180);return ()=>clearInterval(t);},[]);
  const panel=w.panels[w.game];
  if(!panel)return null;
  return <div className="gamecontrols" data-table={w.game}>
    <strong>{panel.title}</strong><span>{panel.state()}</span>
    {panel.buttons.map(([label,run],i)=><button key={label} onClick={run}>{i<9&&matchMedia('(any-pointer:fine)').matches&&<kbd>{i+1}</kbd>}{label}</button>)}
    <button aria-label="Leave game" onClick={()=>{w.game='';}}>×</button>
  </div>;
}
function Stick({ move }: { move: (x: number, y: number) => void }) {
  const [p, sp] = useState<[number, number] | null>(null), [c, sc] = useState<[number, number]>([0, 0]), id = useRef(-1), mid = useRef([0, 0]), R = 52;
  const at = (e: React.PointerEvent): void => { const x = (e.clientX - mid.current[0]!) / R, y = (e.clientY - mid.current[1]!) / R, n = Math.hypot(x, y) || 1, m = Math.min(1, n), k = m < .1 ? 0 : ((m - .1) / .9) ** 1.3; sp([x / n * m, y / n * m]); move(x / n * k, y / n * k); };
  const end = (e: React.PointerEvent): void => { if (e.pointerId !== id.current) return; id.current = -1; sp(null); sc([0, 0]); move(0, 0); };
  useEffect(() => () => move(0, 0), []);
  return <div className="floorstick" aria-hidden="true" onPointerDown={e => { if (id.current !== -1) return; id.current = e.pointerId; e.currentTarget.setPointerCapture(e.pointerId); const b = e.currentTarget.getBoundingClientRect(); mid.current = [e.clientX, e.clientY]; sc([e.clientX - b.left - b.width / 2, e.clientY - b.top - b.height / 2]); at(e); }} onPointerMove={e => { if (e.pointerId === id.current) at(e); }} onPointerUp={end} onPointerCancel={end}><span style={{ transform: `translate(${c[0]}px,${c[1]}px)` }}><i style={{ transform: `translate(${(p?.[0] ?? 0) * 36}px,${(p?.[1] ?? 0) * 36}px)` }} /></span></div>;
}
