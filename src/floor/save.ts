/** What happens on the floor for fun: play money, high scores and what the staff remember. It is kept on this device, apart from the journal, and never touches a trade. */
export type Mem = { nick?:string; /** -5 enemy to 5 friend. */ rel: number; talks: number; last: string; day: string; bonus: number; rank: number; out?: boolean };
export type Save = { errand?:{owner:string;id:number;step:number}; watch?:number; suit?:number; cash: number; best: Record<string, number>; mem: Record<string, Mem>; won: string[]; outfit: number; radio: number; picks: { m: string; up: boolean; at: number; from: number }[]; seen: string };
export const FRESH = (): Save => ({ cash: 5000, best: {}, mem: {}, won: [], outfit: 0, radio: 0, picks: [], seen: '' });
const KEY = 'mog-floor'; let s: Save | null = null; const subs = new Set<() => void>();
export function floorSave(): Save { if (s) return s; s = FRESH();if(import.meta.env.VITE_FLOOR_CHECK==='1')return s; try { const x = JSON.parse(localStorage.getItem(KEY) ?? 'null'); if (x && typeof x === 'object') s = { ...s, ...x }; } catch { /* starts fresh */ } if (!Number.isFinite(s!.cash)) s!.cash = 5000; return s!; }
export function keep(f: (s: Save) => void): void { const x = floorSave(); f(x);if(import.meta.env.VITE_FLOOR_CHECK==='1')return; try { localStorage.setItem(KEY, JSON.stringify(x)); } catch { /* full or blocked: it still works until the app closes */ } subs.forEach(g => g()); }
export const onSave = (f: () => void): (() => void) => { subs.add(f); return () => { subs.delete(f); }; };
export const TROPHIES: Record<string, string> = { jack: 'Blackjack dealt', poker: 'Won a poker hand', straight: 'Straight or better', quiz: 'Ten right in a row', guess: 'Five candles called', duel: 'Won a trading duel', arcade: '1,000 in Candle Run', darts: '100 with three darts', hoop: 'Five baskets in a row', putt: 'Hole in one', range: 'Clean range round', coin: 'Three flips in a row', secret: 'Found the secret club', fight: 'Won a sparring match', reset: 'Broke it, fixed it', friend: 'Made a friend', caught: 'Caught by security', books: 'Read a whole book' };
/** True when it is new. */
export function trophy(id: string): boolean { if (floorSave().won.includes(id)) return false; keep(x => { x.won.push(id); x.cash += 500; }); return true; }
export const record = (id: string, v: number): boolean => { if (v <= (floorSave().best[id] ?? 0)) return false; keep(x => { x.best[id] = v; }); return true; };
export const cash = (n: number): string => `${n < 0 ? '−' : ''}${Math.abs(Math.round(n)).toLocaleString('en-US')} chips`;
