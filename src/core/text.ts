/** Shortens a text until it fits, with an ellipsis. Always ends. */
export const cut = (s: string, fits: (t: string) => boolean): string => { let t = s; for (let n = s.length - 1; n > 0 && !fits(t); n--) t = s.slice(0, n).trimEnd() + '…'; return t; };
