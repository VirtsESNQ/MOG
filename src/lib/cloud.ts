import { create } from 'zustand';
import { call } from './db.ts';
import { toast, onPhone } from './store.ts';
import type { Cloud } from '../core/cloud.ts';
export { cloudName, cloudState, type Cloud, type Copy } from '../core/cloud.ts';
export const useCloud = create<{ c: Cloud | null }>(() => ({ c: null }));
export const loadCloud = async (): Promise<Cloud> => { const c = await call<Cloud>('cloud_status'); useCloud.setState({ c }); return c; };
export const setCloud = async (provider: string | null): Promise<Cloud> => { const c = await call<Cloud>('cloud_set', { provider }); useCloud.setState({ c }); return c; };
let told = '';
/** Runs every minute. The native side skips it when nothing changed or the last copy is under five minutes old. */
export async function cloudPass(force = false): Promise<void> { if (onPhone()) return; try { const done = await call<boolean>('cloud_save', { force }); told = ''; if (done || force || !useCloud.getState().c || useCloud.getState().c?.file?.uploaded === false) await loadCloud(); } catch (e) { const t = String(e); await loadCloud().catch(() => 0); if (force || t !== told) toast(`Saving to the cloud failed: ${t}`, 'error'); told = t; } }
