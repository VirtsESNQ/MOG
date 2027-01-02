import type { Film, Style } from './cut.ts';
import type { M } from './kit.ts';
import { bits } from './bits.ts';
import { piter } from './piter.ts';
/** Two more looks for the film, each one cut after a video and played to its music. They show the same facts as the original. */
export const STYLES: Record<Exclude<Style, 'mog'>, (m: M, val: number, cash: boolean) => Film> = { bits, piter };
