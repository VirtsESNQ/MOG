import { useEffect, useRef, useState } from 'react';
import { ShaderMaterial } from 'three';
import { Volume2, VolumeX, X, Play, Maximize, Minimize } from 'lucide-react';
import { call } from '../lib/db.ts';
import { setSetting } from '../lib/store.ts';
import type { World } from './world.ts';
import { defaultChannel, standbyChannel, stations, tvTransform, volumeAt } from './broadcast.ts';

export function LiveTV({ world, online, open, close, slot, switchTo }: { slot: number; switchTo: () => void; world: World; online: boolean; open: boolean; close: () => void }) {
  const compact=navigator.maxTouchPoints>0 || slot>=2;
  const frame = useRef<HTMLIFrameElement>(null);
  const [index, select] = useState(() => {
    try { const i = stations.findIndex(([id]) => id === localStorage.getItem('mog.channel.' + slot)); return i < 0 ? defaultChannel(slot) : i; } catch { return defaultChannel(slot); }
  }), [channel, name] = stations[index]!;
  const [run, start] = useState(0), [url, setUrl] = useState(''), [status, say] = useState('');
  const [backup, setBackup] = useState('');
  const [large, expand] = useState(false), [muted, mute] = useState(true);
  const big = open && large;
  const [awake, wake] = useState(false), rest = useRef(true); rest.current = !awake;
  useEffect(() => world.tvJoin(slot, wake), [world, slot]);
  useEffect(() => { if (online && run && (open || !muted)) world.tvKeep.add(slot); else world.tvKeep.delete(slot); return () => { world.tvKeep.delete(slot); }; }, [world, slot, online, open, muted, run]);
  // After a minute unseen the player is closed, which gives its memory back.
  useEffect(() => { if (awake || !run) return; const t = setTimeout(stop, 60000); return () => clearTimeout(t); }, [awake, run]);
  const stop = () => { start(0); setBackup(''); setUrl(''); say(''); expand(false); };
  const tune = (i: number) => {
    try { localStorage.setItem('mog.channel.' + slot, stations[i]![0]); } catch {}
    setBackup(''); setUrl(''); select(i); say('Connecting…'); start(n => n + 1);
    try { mute(localStorage.getItem('mog.tv.' + stations[i]![0]) !== 'sound'); } catch { mute(true); }
  };
  useEffect(() => {
    if (!online) { stop(); return; }
    if (!run) {
      if (!awake) return;
      const t = setTimeout(() => { if (!document.hidden) tune(index); }, status ? 30000 : (slot % 3) * (navigator.maxTouchPoints?1900:550));
      return () => clearTimeout(t);
    }
    let active = true, retry: ReturnType<typeof setTimeout>;
    const fallback = standbyChannel(index);
    async function resolve(playingBackup = false) {
      if (!active || document.hidden) return;
      try {
        const src = await call<string>('broadcast', { channel });
        if (active) { setBackup(''); setUrl(src); say('Connecting…'); }
        return;
      } catch {
        if (!active) return;
      }
      if (fallback !== undefined) {
        if (!playingBackup) {
          const [id, label] = stations[fallback]!;
          try {
            const src = await call<string>('broadcast', { channel: id });
            if (!active) return;
            setBackup(label); setUrl(src);
          } catch {
            if (active) { stop(); say('Live feed unavailable. Retrying…'); }
            return;
          }
        }
        retry = setTimeout(() => void resolve(true), 120000);
      } else { stop(); say('Live feed unavailable. Retrying…'); }
    }
    void resolve();
    return () => { active = false; clearTimeout(retry); };
  }, [online, channel, run, !!status && !run, !run && awake]);
  useEffect(() => {
    if (!open) expand(false); else if (status.startsWith('Press play')) expand(true);
  }, [open, status]);
  useEffect(() => {
    const hide = () => { if (!document.hidden && online && !rest.current) tune(index); };
    document.addEventListener('visibilitychange', hide);
    return () => document.removeEventListener('visibilitychange', hide);
  }, [online, index]);
  useEffect(() => {
    world.screens['station' + slot]?.paint((g,w,h) => {
      g.fillStyle = '#080f19'; g.fillRect(0,0,w,h);
      g.font = 'bold 38px system-ui'; g.fillStyle = '#fff';
      g.fillText(name,24,49,390);
      g.textAlign = 'right'; g.fillStyle = backup ? '#ffcf83' : world.ink.accent;
      g.fillText(!online ? 'Offline' : status || (!awake ? 'Look here to watch' : '') || (backup ? 'Standby · '+backup : url ? 'On air' : 'Connecting…'), w-24,49,500);
    });
    world.screens['broadcast' + slot]!.paint((g, w, h) => {
      const bg = g.createLinearGradient(0, h, w, 0);
      bg.addColorStop(0, '#050911'); bg.addColorStop(1, '#203954');
      g.fillStyle = bg; g.fillRect(0, 0, w, h);
      g.fillStyle = world.ink.accent;
      for (let i = 0; i < 42; i++) {
        const height = 50 + (1 + Math.cos(i * .42)) * 70 + i * 7;
        g.globalAlpha = .14 + i / 90; g.fillRect(550 + i * 18, h - height, 12, height);
      }
      g.globalAlpha = 1; g.font = 'bold 42px system-ui'; g.fillText('MOG   /   LIVE TV', 72, 105);
      g.fillStyle = '#fff'; g.font = 'bold 108px system-ui'; g.fillText(name, 68, 340, w - 136);
      g.font = '44px system-ui'; g.fillText(index>=10 ? 'A trader, live' : 'Market news, live', 72, 420);
      g.font = 'bold 36px system-ui'; g.fillText(!online ? 'Live TV is off. Click to turn it on' : status || (awake ? 'Connecting…' : 'Plays when you look at it'), 72, 620);
    });
  }, [world, online, status, slot, name, backup, url, awake, index]);

  const audio = useRef(muted); audio.current = muted;
  const enlarged = useRef(big); enlarged.current = big;
  useEffect(() => {
    const el = frame.current;
    if (!url || !el) return;
    const origin = new URL(url, location.href).origin, mesh = world.broadcasts[slot]!, poster = mesh.material;
    const hole = new ShaderMaterial({
      vertexShader: 'void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: 'void main(){gl_FragColor=vec4(0.);}',
    });
    let ready = false, started=false, previous = '', last = 0, drawn = '';
    const send = (play = false) => {
      const volume = enlarged.current ? 100 : volumeAt(world.cam.position.distanceTo(mesh.position));
      const mute = !started || audio.current || !!world.tower || !volume || world.view !== 'walk';
      const key = mute + '/' + volume + '/' + rest.current;
      if (!ready || (!play && previous === key)) return;
      previous = key;
      el.contentWindow?.postMessage({ mute, volume, play, rest: rest.current }, origin);
    };
    const timeout = setTimeout(() => { stop(); if (!rest.current) say('Player unavailable. Try again.'); }, 20000);
    const receive = (e: MessageEvent) => {
      if (e.source !== el.contentWindow || e.origin !== origin) return;
      switch (e.data?.broadcast) {
        case 'ready': ready = true; send(); break;
        case 'playing': started=true;clearTimeout(timeout);world.blockedFeeds.delete(slot);say('');send();break;
        case 'paused': started=false;world.blockedFeeds.set(slot,()=>send(true));break;
        case 'blocked': if(started)break;clearTimeout(timeout);world.blockedFeeds.set(slot,()=>send(true));expand(true); say('Press play in the player'); break;
        case 'ended': tune(index); break;
        case 'error': stop(); say('Broadcast unavailable or ended.'); break;
      }
    };
    window.addEventListener('message', receive);
    world.projectTV.set(slot, () => {
      const now = performance.now();
      if (now - last > 150) { send(); last = now; }
      const show = !rest.current && started && !world.tower && !enlarged.current && world.view === 'walk' && world.zones.hall.visible;
      mesh.material = show ? hole : poster;
      if (enlarged.current) { if (drawn !== 'big') { drawn = 'big'; el.style.visibility = 'visible'; el.style.opacity = '1'; el.style.zIndex = ''; } return; }
      // A player that is still connecting has to stay "visible" to start, but must never shine through the opening of another screen.
      if (!show) { if (drawn !== 'off') { drawn = 'off'; el.style.opacity = '.001'; } const v = started ? 'hidden' : 'visible'; if (el.style.visibility !== v) el.style.visibility = v; return; }
      world.cam.updateMatrixWorld(); mesh.updateMatrixWorld();
      const cv = world.r.domElement;
      const at = tvTransform(world.cam, mesh.matrixWorld, cv.clientWidth, cv.clientHeight, mesh.userData.tvWidth)+(compact?' scale(2)':''); if (at !== drawn) { if (!drawn || drawn === 'big' || drawn === 'off') { el.style.visibility = 'visible'; el.style.opacity = '1'; } drawn = el.style.transform = at; }
      // Where two pictures overlap, the nearer screen is the one you see.
      if (now === last) el.style.zIndex = String(-Math.round(world.cam.position.distanceTo(mesh.position) * 10) - 1);
    });
    return () => {
      clearTimeout(timeout); window.removeEventListener('message', receive);
      world.blockedFeeds.delete(slot);world.projectTV.delete(slot); mesh.material = poster; hole.dispose();
    };
  }, [url, world, slot]);
  return <>
    {online && url && <iframe key={url} ref={frame} style={big?undefined:compact?{width:640,height:360,opacity:.001}:{opacity:.001}} className={big ? 'broadcast large' : 'broadcast'} src={url} title={backup || name}
      allow="autoplay; fullscreen; encrypted-media" referrerPolicy="no-referrer" tabIndex={big ? 0 : -1} />}
    {open && <div className="tvbar">
      {online ? <>
        <button onClick={switchTo} aria-label="Switch screen">TV {slot + 1} ⇄</button>
        <select aria-label="Channel" value={index} onChange={e => tune(Number(e.target.value))}>
          {stations.map(([id, label], i) => <option key={id} value={i}>{label}</option>)}
        </select>
        {run ? <>
          <button aria-label={muted ? 'Unmute' : 'Mute'} onClick={() => {
            mute(!muted); try { localStorage.setItem('mog.tv.' + channel, muted ? 'sound' : 'mute'); } catch {}
          }}>{muted ? <VolumeX /> : <Volume2 />}</button>
          <button disabled={!url} aria-label={big ? 'Back to wall' : 'Enlarge player'} onClick={() => expand(!big)}>{big ? <Minimize /> : <Maximize />}</button>

        </> : <button onClick={() => tune(index)}><Play />Watch</button>}
      </> : <><span>Live TV and prices are off.</span><button onClick={() => setSetting('network', true)}>Turn on</button></>}
      <button aria-label="Close controls" onClick={close}><X /></button>
      {online && backup && !status && <small role="status">Waiting for {name} · Showing {backup}</small>}
      {online && (status || !run) && <small role="status">{status || 'Reconnecting to YouTube…'}</small>}
    </div>}
  </>;
}
