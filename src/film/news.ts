import { gammaFor, type Ev, type Gamma } from '../core/daydata.ts';
import { MIN, NY, dayOf, hhmm } from '../core/time.ts';
/** What else happened on the day of a film: the headline, the numbers that came out, what the market did, and what was special about your own day. Only stored numbers and one sourced headline, nothing is made up. */
export type Fact = { kind: 'news' | 'event' | 'market' | 'gamma' | 'you'; /** A word or two above it. */ head: string; text: string; /** Who says so. */ src: string };
export type Half = { t: number; h: number; l: number; o: number; c: number };
const GRIM = /\b(kill|dead|death|die[sd]?\b|dying|murder|massacre|wound|injur|rape|suicide|bomb|strike|shoot|shot\b|crash|abus|assault|attack|war\b|missile|drone|terror|hostage|famine|earthquake|flood|typhoon|hurricane|cyclone|wildfire|explo|collapse|outbreak|virus|fatal|genocid|behead|execut(?:ed|ion)|convict|sentenced|arrest)/i, MONEY = /\b(fed\b|federal reserve|interest rate|inflation|tariff|trade|stock|nasdaq|wall street|dow jones|s&p|oil|gold|bitcoin|crypto|bank|billion|trillion|merger|acqui|nvidia|openai|apple|microsoft|google|alphabet|tesla|amazon|meta\b|chip|semiconductor|ai\b|artificial intelligence|economy|treasury|dollar|export|import|shares|ipo|spacex|nasa|rocket)/i;
const ORDER = ['Business and economy', 'Science and technology', 'Arts and culture', 'Sports', 'International relations', 'Politics and elections'];
/** Plain words from a line of Wikipedia. */
const plain = (s: string): string => s.replace(/<ref[^>]*>.*?<\/ref>|<[^>]+>|\{\{[^{}]*\}\}/g, '').replace(/\[https?:[^\]]*\]/g, '').replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, '$1').replace(/'{2,}/g, '').replace(/&nbsp;/g, ' ').replace(/^[*:\s]+/, '').replace(/\s+/g, ' ').replace(/\s+([.,;])/g, '$1').trim();
/** The best headline of a day from Wikipedia's page of current events: money first, short, and nobody dies in it. */
export function headline(raw: string, max = 150): string | null {
  let at = ''; const o: { s: string; n: number }[] = [];
  for (const l of raw.split('\n')) { const h = /^'''(.+?)'''/.exec(l.trim()); if (h) { at = h[1]!; continue; } if (!l.startsWith('*') || !/\[https?:/.test(l)) continue; const s = plain(l).split(/(?<=[a-z]{3}[.!?]) (?=[A-Z])/)[0]!, k = ORDER.indexOf(at); if (k < 0 || s.length < 30 || s.length > max || !/[.!?”"]$/.test(s) || /[[\]{}|]/.test(s) || GRIM.test(s)) continue; o.push({ s, n: (MONEY.test(s) ? 10 : 0) - k - s.length / 100 }); }
  return o.sort((a, b) => b.n - a.n)[0]?.s ?? null;
}
const pts = (n: number): string => Math.round(n).toLocaleString('en-US'), HALF = 30 * MIN;
/** day: the day it is about. halves: half-hour candles of about four weeks up to that day. */
export function factsOf(o: { day: string; name: string; events: Ev[]; gamma: Gamma[]; halves: Half[]; days: { day: string; r: number }[]; news: string | null }): Fact[] {
  const f: Fact[] = []; if (o.news) f.push({ kind: 'news', head: 'In the news', text: o.news, src: 'Wikipedia' });
  const by = new Map<string, Half[]>(); for (const b of o.halves) { const h = hhmm(b.t, NY); if (h < '09:30' || h >= '16:00') continue; const d = dayOf(b.t, NY), l = by.get(d); if (l) l.push(b); else by.set(d, [b]); }
  const all = [...by].filter(x => x[1].length >= 7).map(([d, l]) => ({ d, l, r: Math.max(...l.map(b => b.h)) - Math.min(...l.map(b => b.l)) })), now = all.find(x => x.d === o.day), past = all.filter(x => x.d < o.day).slice(-20);
  if (now) {
    const n = past.length, wide = n >= 10 && past.every(x => x.r < now.r), calm = n >= 10 && past.every(x => x.r > now.r), wild = now.l.reduce((a, b) => b.h - b.l > a.h - a.l ? b : a), way = now.l.at(-1)!.c - now.l[0]!.o;
    f.push({ kind: 'market', head: wide ? 'Wildest day in weeks' : calm ? 'Quietest day in weeks' : 'The market', text: wide ? `${o.name} moved ${pts(now.r)} points, more than on any of the ${n} days before.` : calm ? `${o.name} moved only ${pts(now.r)} points, less than on any of the ${n} days before.` : `${o.name} ${way >= 0 ? 'gained' : 'lost'} ${pts(Math.abs(way))} points from the open to the close.`, src: 'Your candles' });
    f.push({ kind: 'market', head: 'Wildest half hour', text: `From ${hhmm(wild.t, NY)} to ${hhmm(wild.t + HALF, NY)}, ${o.name} swung ${pts(wild.h - wild.l)} points.`, src: 'Your candles' });
  }
  const ev = o.events.filter(e => e.currency === 'USD' && dayOf(e.ts, NY) === o.day && e.importance >= 2).sort((a, b) => b.importance - a.importance || +!!b.actual - +!!a.actual || a.ts - b.ts)[0];
  if (ev) f.push({ kind: 'event', head: `On the calendar, ${hhmm(ev.ts, NY)}`, text: ev.actual ? `${ev.name}: ${ev.actual}${ev.forecast ? `, ${ev.forecast} was expected` : ev.previous ? `, ${ev.previous} before` : ''}.` : `${ev.name}.`, src: 'Calendar' });
  const ds = o.days.filter(d => d.day <= o.day).sort((a, b) => a.day.localeCompare(b.day)), me = ds.at(-1);
  if (me?.day === o.day && ds.length > 3) {
    const back = ds.slice(0, -1).reverse(), run = 1 + (back.findIndex(d => Math.sign(d.r) !== Math.sign(me.r)) + 1 || back.length + 1) - 1, best = back.findIndex(d => d.r >= me.r), worst = back.findIndex(d => d.r <= me.r), you = (head: string, text: string): void => { f.push({ kind: 'you', head, text, src: 'Your journal' }); };
    if (me.r > 0 && best < 0) you('Your record', `Your best day so far, out of ${ds.length}.`); else if (me.r > 0 && best >= 5) you('Your record', `Your best day in ${best + 1} trading days.`); else if (me.r > 0 && run > 2) you('Your streak', `Green day number ${run} in a row.`); else if (me.r < 0 && worst < 0) you('A hard one', `Your hardest day so far, out of ${ds.length}.`); else if (me.r < 0 && worst >= 5) you('A hard one', `Your hardest day in ${worst + 1} trading days.`);
  }
  const g = gammaFor(o.gamma, o.day).before; if (g) f.push({ kind: 'gamma', head: 'Gamma', text: g.gex >= 0 ? 'Gamma was positive before the open. That often calms the market.' : 'Gamma was negative before the open. That often makes moves bigger.', src: g.symbol === 'NDX' ? 'Nasdaq-100' : 'S&P 500' });
  // One of each kind first, the strongest in front.
  const seen = new Set<string>(), W = { news: 0, you: 1, event: 2, market: 3, gamma: 4 }; return f.map(x => { const again = seen.has(x.kind); seen.add(x.kind); return { x, n: W[x.kind] + (again ? 10 : 0) }; }).sort((a, b) => a.n - b.n).map(q => q.x);
}
