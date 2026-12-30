export const clock = (m: number): string => { const x = Math.round(m); return `${String(Math.floor(x / 60)).padStart(2, '0')}:${String(x % 60).padStart(2, '0')}`; };
export const price = (p: number): string => p.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const usd = (v: number, d = 2): string => (v < 0 ? '−' : v > 0 ? '+' : '') + '$' + Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
export const signed = (v: number, d: number, u = ''): string => (v < 0 ? '−' : v > 0 ? '+' : '') + Math.abs(v).toFixed(d) + u;
export const date = (d: string, long = false): string => new Date(d + 'T12:00:00Z').toLocaleDateString('en-GB', { timeZone: 'UTC', weekday: long ? 'long' : 'short', day: 'numeric', month: long ? 'long' : 'short' }).replace(',', '');
export const mins = (n: number): string => n < 60 ? `${n} min` : `${Math.floor(n / 60)} h ${n % 60} min`;
export const plural = (n: number, w: string): string => `${n} ${w}${n === 1 ? '' : 's'}`;
export const tone = (v: number): string => v < 0 ? 'neg' : v > 0 ? 'pos' : '';
