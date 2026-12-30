/** Small expression language for calculated fields. It parses to closures and never evaluates code. */
type V = number | string | boolean | null; type F = (g: (n: string) => V) => V;
const FN: Record<string, (...a: V[]) => V> = { abs: x => x == null ? null : Math.abs(+x), min: (...a) => a.some(x => x == null) ? null : Math.min(...a.map(Number)), max: (...a) => a.some(x => x == null) ? null : Math.max(...a.map(Number)), round: (x, d = 0) => x == null ? null : Math.round(+x * 10 ** +d!) / 10 ** +d!, sqrt: x => x == null || +x < 0 ? null : Math.sqrt(+x), coalesce: (...a) => a.find(x => x != null) ?? null };
export function compile(src: string): F {
  const tk = src.match(/\s*(?:(\d+\.?\d*|\.\d+)|"([^"]*)"|\[([^\]]+)\]|([A-Za-z_]\w*)|(<=|>=|!=|==|[-+*/()<>,=^%]))/gy) ?? []; if (tk.join('').length !== src.trimEnd().length) throw Error(`Unexpected character near “${src.slice(tk.join('').length, tk.join('').length + 8)}”`);
  const t = tk.map(x => x.trim()); let i = 0; const eat = (x: string): boolean => t[i]?.toLowerCase() === x ? (i++, true) : false, need = (x: string): void => { if (!eat(x)) throw Error(`Expected “${x}”`); };
  const num = (a: F, b: F, f: (x: number, y: number) => V): F => g => { const x = a(g), y = b(g); return x == null || y == null ? null : f(+x, +y); };
  const or = (): F => { let a = and(); while (eat('or')) { const l = a, r = and(); a = g => !!l(g) || !!r(g); } return a; };
  const and = (): F => { let a = cmp(); while (eat('and')) { const l = a, r = cmp(); a = g => !!l(g) && !!r(g); } return a; };
  const cmp = (): F => { const a = add(); for (const [o, f] of [['<=', (x: any, y: any) => x <= y], ['>=', (x: any, y: any) => x >= y], ['!=', (x: any, y: any) => x !== y], ['==', (x: any, y: any) => x === y], ['=', (x: any, y: any) => x === y], ['<', (x: any, y: any) => x < y], ['>', (x: any, y: any) => x > y]] as [string, (x: V, y: V) => boolean][]) if (eat(o)) { const b = add(); return g => { const x = a(g), y = b(g); return x == null || y == null ? null : f(x, y); }; } return a; };
  const add = (): F => { let a = mul(); for (;;) { if (eat('+')) a = num(a, mul(), (x, y) => x + y); else if (eat('-')) a = num(a, mul(), (x, y) => x - y); else return a; } };
  const mul = (): F => { let a = pow(); for (;;) { if (eat('*')) a = num(a, pow(), (x, y) => x * y); else if (eat('/')) a = num(a, pow(), (x, y) => y ? x / y : null); else if (eat('%')) a = num(a, pow(), (x, y) => y ? x % y : null); else return a; } };
  const pow = (): F => { const a = un(); return eat('^') ? num(a, pow(), (x, y) => x ** y) : a; };
  const un = (): F => { if (eat('-')) { const a = un(); return g => { const x = a(g); return x == null ? null : -x; }; } if (eat('not')) { const a = un(); return g => !a(g); } return at(); };
  const at = (): F => { const x = t[i++]; if (x == null) throw Error('The formula ends too early'); if (/^[\d.]/.test(x)) return () => +x; if (x[0] === '"') return () => x.slice(1, -1); if (x === '(') { const a = or(); need(')'); return a; } const l = x.toLowerCase(); if (l === 'true' || l === 'false') return () => l === 'true';
    if (x[0] === '[') return g => g(x.slice(1, -1)); if (!/^[A-Za-z_]/.test(x)) throw Error(`Unexpected “${x}”`);
    if (eat('(')) { const a: F[] = []; if (!eat(')')) { do a.push(or()); while (eat(',')); need(')'); } if (l === 'if') { if (a.length !== 3) throw Error('if needs a condition and two values'); return g => a[0]!(g) ? a[1]!(g) : a[2]!(g); } const f = Object.hasOwn(FN, l) ? FN[l] : null; if (!f) throw Error(`Unknown function “${x}”`); return g => f(...a.map(q => q(g))); } return g => g(x); };
  const r = or(); if (i < t.length) throw Error(`Unexpected “${t[i]}”`); return g => { const v = r(g); return typeof v === 'number' && !Number.isFinite(v) ? null : v; };
}
