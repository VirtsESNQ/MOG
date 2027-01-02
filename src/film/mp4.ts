import { ArrayBufferTarget, Muxer } from 'mp4-muxer';
import type { Film } from './story.ts';
import { makeLens } from './lens.ts';
/** AAC-LC, 48 kHz, two channels. WebKit hands over a longer description that players cannot read, so it is written out here. */
const LC: EncodedAudioChunkMetadata = { decoderConfig: { codec: 'mp4a.40.2', sampleRate: 48000, numberOfChannels: 2, description: new Uint8Array([0x11, 0x90]) } };
/** Lets the window breathe. Timers are slowed down while a window is hidden, messages are not, so the export keeps its speed behind other windows. */
const breathe = (): Promise<void> => new Promise(r => { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); r(); }; c.port2.postMessage(0); });
class TooBig extends Error {}
/** Discord refuses files over 20 MB. The aim stays below that, because an encoder does not hit its bitrate exactly. */
/** The sound encoder of macOS and iOS puts 2112 silent samples first. Without its first two packets the sound sits on the picture again. */
const LEAD = /Mac|iPhone|iPad/.test(typeof navigator === 'undefined' ? '' : navigator.userAgent) ? Math.floor(2048 / 48000 * 1e6) : 0;
export const DISCORD = 20e6, AIM = 18e6;
/** The bitrate for the picture that fills the aim, after the sound (192 kbit/s) and a little for the container. */
export const rateFor = (dur: number, aim = AIM): number => Math.max(3e5, Math.min(14e6, Math.floor(aim * 8 / dur - 192000 - 40000)));
/** The film under a size limit: 30 pictures a second, so each one gets twice the data. If the encoder still overshoots, it starts again with less. */
export async function toFit(f: Film, sound: AudioBuffer | null, o: { max?: number; step?: (k: number) => void; stop?: () => boolean } = {}): Promise<Uint8Array | null> {
  const max = o.max ?? DISCORD; let rate = rateFor(f.dur, max * AIM / DISCORD);
  for (let i = 0; i < 5; i++) try { return await toMp4(f, sound, { ...o, max, fps: 30, rate }); } catch (e) { if (!(e instanceof TooBig)) throw e; rate = Math.round(rate * .7); }
  throw Error('This film does not fit into 20 MB. Choose a shorter period');
}
/** Draws the film picture by picture and packs it with its sound into an MP4. H.264 and AAC, so it plays everywhere. All of it happens on this Mac. */
export async function toMp4(f: Film, sound: AudioBuffer | null, o: { fps?: number; rate?: number; /** Give up once the file is certain to be larger, in bytes. */ max?: number; step?: (k: number) => void; stop?: () => boolean } = {}): Promise<Uint8Array | null> {
  if (typeof VideoEncoder === 'undefined') throw Error('This version of the system cannot create videos inside apps. Update it and try again'); const fps = o.fps ?? 60, W = f.w, H = f.h, src = document.createElement('canvas'), dst = document.createElement('canvas'); src.width = dst.width = W; src.height = dst.height = H; const g = src.getContext('2d')!, lens = makeLens(dst);
  let bad: unknown = null, sent = 0, back = 0, size = 0; const video = { codec: 'avc1.64002a', width: W, height: H, bitrate: o.rate ?? 14e6, framerate: fps }, audio = { codec: 'mp4a.40.2', sampleRate: 48000, numberOfChannels: 2, bitrate: 192000 }, hear = !!sound && typeof AudioEncoder !== 'undefined' && !!(await AudioEncoder.isConfigSupported(audio)).supported; if (sound && !hear) throw Error('This device cannot add sound to the video. Choose no music to save it without sound');
  if (!(await VideoEncoder.isConfigSupported(video)).supported) throw Error('This device cannot create a video of this size'); const target = new ArrayBufferTarget(), mux = new Muxer({ target, video: { codec: 'avc', width: W, height: H, frameRate: fps }, ...(hear ? { audio: { codec: 'aac', sampleRate: 48000, numberOfChannels: 2 } } : {}), fastStart: 'in-memory', firstTimestampBehavior: 'offset' });
  const ve = new VideoEncoder({ output: (c, m) => { back++; size += c.byteLength; if (o.max && size > o.max) bad ??= new TooBig(); mux.addVideoChunk(c, m); }, error: e => { bad = e; } }); ve.configure({ ...video, latencyMode: 'realtime' }); let ae: AudioEncoder | null = null;
  // WebKit never answers in quality mode. In realtime mode with a generous bitrate the picture is just as clean.
  const done = async (e: { flush: () => Promise<void> }, what: string): Promise<void> => { let k: ReturnType<typeof setTimeout>; await Promise.race([e.flush(), new Promise<void>((_, no) => { k = setTimeout(() => no(Error(`${what} could not be finished. Please try again`)), 30000); })]).finally(() => clearTimeout(k)); };
  try {
    if (hear && sound) { ae = new AudioEncoder({ output: c => { const at = c.timestamp - LEAD; if (at < 0) return; size += c.byteLength; mux.addAudioChunk(c, LC, at); }, error: e => { bad = e; } }); ae.configure(audio); const n = Math.min(sound.length, Math.round(f.dur * 48000)), L = sound.getChannelData(0), R = sound.getChannelData(1), S = 4800; for (let i = 0; i < n; i += S) { const k = Math.min(S, n - i), d = new Float32Array(k * 2); d.set(L.subarray(i, i + k), 0); d.set(R.subarray(i, i + k), k); const a = new AudioData({ format: 'f32-planar', sampleRate: 48000, numberOfFrames: k, numberOfChannels: 2, timestamp: Math.round(i / 48000 * 1e6), data: d }); ae.encode(a); a.close(); } await done(ae, 'The sound'); }
    const N = Math.round(f.dur * fps); let seen = performance.now(); for (let i = 0; i < N; i++) { if (bad) throw bad; if (o.stop?.()) return null; const t = i / fps, fx = f.draw(g, t); lens.draw(src, fx, t, 1); const v = new VideoFrame(dst, { timestamp: Math.round(i * 1e6 / fps), duration: Math.round(1e6 / fps) }); ve.encode(v, { keyFrame: i % (fps * 2) === 0 }); v.close(); sent++; while (sent - back > 24 && !bad) await breathe(); if (performance.now() - seen > 60) { o.step?.(i / N); await breathe(); seen = performance.now(); } }
    await done(ve, 'The picture'); if (bad) throw bad; mux.finalize(); if (o.max && target.buffer.byteLength > o.max) throw new TooBig(); o.step?.(1); return new Uint8Array(target.buffer);
  } finally { if (ve.state !== 'closed') ve.close(); if (ae && ae.state !== 'closed') ae.close(); lens.free(); }
}
