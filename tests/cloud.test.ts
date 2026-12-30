import { expect, test } from 'vitest';
import { cloudState, type Cloud } from '../src/core/cloud.ts';
const c = (p: Partial<Cloud>): Cloud => ({ options: [{ id: 'icloud', name: 'iCloud Drive' }], on: 'icloud', last: 1, error: null, file: { cloud: true, uploaded: true, error: null }, copies: [], ...p });
test('says uploaded only when the system confirms it', () => {
  expect(cloudState(c({}))).toEqual({ tone: 'ok', text: 'Uploaded' });
  expect(cloudState(c({ file: { cloud: true, uploaded: false, error: null } })).tone).toBe('wait');
  expect(cloudState(c({ on: 'GoogleDrive-x', file: { cloud: null, uploaded: null, error: null } })).text).not.toContain('Uploaded');
});
test('problems come first', () => {
  expect(cloudState(c({ error: 'No access' }))).toEqual({ tone: 'bad', text: 'No access' });
  expect(cloudState(c({ file: { cloud: false, uploaded: null, error: null } })).tone).toBe('bad');
  expect(cloudState(c({ file: { cloud: true, uploaded: false, error: 'Storage is full' } })).text).toContain('Storage is full');
  expect(cloudState(c({ last: null, file: null })).tone).toBe('wait');
});
