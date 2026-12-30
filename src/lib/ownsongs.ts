import { b64, call, uid, unb64 } from './db.ts';
import { get, setSetting } from './store.ts';
import { listen, type Heard } from '../film/listen.ts';
/** A song of your own for the Wrapped film. The file is copied into MOG, so it is still there when the original is moved. */
export type OwnSong = { id: string; name: string; path: string; bytes: number; /** The second you picked instead of the best part. */ at?: number };
export const MAX = 100e6;
const buffers = new Map<string, Promise<AudioBuffer>>();
const decode = async (b: ArrayBuffer): Promise<AudioBuffer> => { const c = new AudioContext(); try { return await c.decodeAudioData(b); } finally { void c.close(); } };
/** Only the last song stays in memory, decoded audio is large. */
const keep = (id: string, p: Promise<AudioBuffer>): Promise<AudioBuffer> => { buffers.clear(); buffers.set(id, p); p.catch(() => { if (buffers.get(id) === p) buffers.delete(id); }); return p; };
export const ownBuffer = (s: OwnSong): Promise<AudioBuffer> => buffers.get(s.id) ?? keep(s.id, call<string>('file_read', { rel: s.path }).catch(() => { throw new Error(`“${s.name}” is no longer stored in MOG. Add it again`); }).then(x => decode(unb64(x).slice().buffer as ArrayBuffer)));
export async function addSong(f: File): Promise<void> {
  if (f.size > MAX) throw new Error('This song is larger than 100 MB. Try an MP3 or M4A');
  const name = f.name.replace(/\.\w{1,5}$/, '') || f.name, had = get().s.songs.find(s => s.name === name && s.bytes === f.size), raw = await f.arrayBuffer(), data = new Uint8Array(raw.slice(0));
  let b: AudioBuffer; try { b = await decode(raw); } catch { throw new Error('This file has no sound MOG can read. Try MP3, M4A or WAV'); }
  const id = had?.id ?? uid(), path = had?.path ?? `Songs/${id}.${/\.(\w{1,5})$/.exec(f.name)?.[1]?.toLowerCase() ?? 'audio'}`; await call('file_write', { rel: path, data: b64(data) }); void keep(id, Promise.resolve(b));
  if (!had) setSetting('songs', [...get().s.songs, { id, name, path, bytes: f.size }]); setSetting('song', id);
}
export async function removeSong(s: OwnSong): Promise<void> { if (get().s.song === s.id) setSetting('song', ''); setSetting('songs', get().s.songs.filter(x => x.id !== s.id)); buffers.delete(s.id); await call('song_delete', { rel: s.path }); }
const heard = new Map<string, Promise<Heard | null>>();
/** Beat, bars and best parts of a song. Worked out once, here on the device. */
export const heardOf = (id: string, b: AudioBuffer): Promise<Heard | null> => { let p = heard.get(id); if (!p) heard.set(id, p = listen(Array.from({ length: Math.min(2, b.numberOfChannels) }, (_, i) => b.getChannelData(i)), b.sampleRate, () => new Promise(r => setTimeout(r, 0)))); return p; };
export const setPart = (id: string, at: number | undefined): void => setSetting('songs', get().s.songs.map(s => { if (s.id !== id) return s; const { at: _, ...x } = s; return at == null ? x : { ...x, at }; }));
