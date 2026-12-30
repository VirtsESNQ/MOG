import { getStore } from '@netlify/blobs';
import { handle, type Box } from '../../api.ts';
export default async (q: Request): Promise<Response> => {
  const s = getStore({ name: 'mog', consistency: 'strong' }), ab = (v: Uint8Array): ArrayBuffer => v.buffer.slice(v.byteOffset, v.byteOffset + v.byteLength) as ArrayBuffer;
  const box: Box = { get: async k => { const b = await s.get(k, { type: 'arrayBuffer' }); return b ? new Uint8Array(b) : null; }, set: async (k, v) => { await s.set(k, ab(v)); }, claim: async (k, v) => (await s.set(k, ab(v), { onlyIfNew: true })).modified, del: k => s.delete(k), list: async prefix => (await s.list({ prefix })).blobs.map(b => b.key) };
  try { return await handle(q, box); } catch (e) { console.error(e instanceof Error ? e.message : 'error'); return new Response(null, { status: 500 }); }
};
export const config = { path: '/api/sync' };
