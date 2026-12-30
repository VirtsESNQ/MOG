import { expect, test } from 'vitest';
import { cut } from '../src/core/text.ts';
test('a long name is cut to fit and always ends', () => { expect(cut('Core CPI', t => t.length < 20)).toBe('Core CPI'); expect(cut('S&P/CS HPI Composite-20', t => t.length <= 8)).toBe('S&P/CS…'); expect(cut('Anything', () => false)).toBe('A…'); });
