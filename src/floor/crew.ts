import type { Trade } from '../core/types.ts';
import { fromU } from '../core/money.ts';
/** Who works on the Trading Floor: one trader for every feeling you wrote down, with its real result. */
export type Mate = { name: string; ts: Trade[]; net: number; won: number };
const FILL = ['Calm', 'Focused', 'Anxious', 'Greedy', 'Angry', 'Tired', 'FOMO', 'Overconfident', 'Distracted', 'Confident'];
export function crew(ts: Trade[], name: (id: string) => string | undefined, most = 10): Mate[] {
  const m = new Map<string, Trade[]>(); for (const t of ts) if (t.status === 'closed') for (const n of new Set([...t.emo_before, ...t.emo_during, ...t.emo_after].map(name))) if (n) m.set(n, [...m.get(n) ?? [], t]);
  const l = [...m].map(([name, ts]) => ({ name, ts, net: fromU(ts.reduce((s, t) => s + t.net_u, 0)), won: ts.filter(t => t.net_u > 0).length })).sort((a, b) => b.ts.length - a.ts.length || a.name.localeCompare(b.name)).slice(0, most);
  for (const n of FILL) if (l.length < most && !m.has(n)) l.push({ name: n, ts: [], net: 0, won: 0 }); return l;
}
const SAY: Record<string, string[]> = {
  Calm: ['No rush. The market opens again tomorrow.', 'I set the stop and made tea.'], Focused: ['One setup. One screen. That is it.', 'Do not talk to me before 11.'], Confident: ['I knew it. I also have a stop.', 'Plan first, shades second.'], Neutral: ['It is a chart. It goes up or down.'], Anxious: ['Is that a wick or the end of the world?', 'I checked the P&L 40 times. Since 9:31.'], Frustrated: ['It hit my stop and then my target. Of course.'], Angry: ['The market did this to me personally.', 'I am not shouting. This is my entry voice.'], Excited: ['It is green! It is green! It is red.'], Greedy: ['One more contract. What could go wrong.', 'Targets are for people without vision.'],
  Fearful: ['I closed it at plus two ticks. Safe.'], Impatient: ['Why is this candle taking a whole minute?'], Tired: ['Wake me at 9:30.', 'I traded Asia. And London. And regret it.'], Distracted: ['Sorry, what? Was that my entry?'], Overconfident: ['Stops are for people who are wrong.', 'I might start a course.'], Stressed: ['Everything is fine. The smoke is normal.'], Hesitant: ['I will enter on the next one. Or the next one.'], FOMO: ['It is moving without me!', 'I bought the top so you do not have to.'], 'Revenge trading': ['I will win it back. All of it. Now.'], Overtrading: ['That was trade 23. The day is young.'] };
export const quip = (n: string, k: number): string => { const l = SAY[n] ?? ['Motion over genius.']; return l[k % l.length]!; };
