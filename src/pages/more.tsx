import { RefreshCw, Search, Sparkles } from 'lucide-react';
import { PAGES } from '../lib/keys.ts';
import { go, modal, noFloor, setSetting, useStore } from '../lib/store.ts';
import { syncPass, useSync } from '../lib/sync.ts';
import { dt } from '../lib/format.ts';
import { Btn, Page, Spin, Toggle, cx, useNarrow } from '../ui/kit.tsx';
import { TABS } from '../ui/narrow.tsx';
import { MenuIcon } from '../ui/menuicon.tsx';
/** Every page that is not in the menu, sorted by what you want to do, each with one line that says what it is for. */
export function More() {
  const slim = useNarrow(), hide = useStore(s => s.s.hideMoney), full = useStore(s => s.s.full), sy = useSync();
  return <Page title="More" right={!slim && <Btn icon={<Search size={14} />} onClick={() => modal('palette')}>Search everything</Btn>}><div>{slim && <button type="button" className="btn w-full justify-start! text-ink2! mb-3" onClick={() => modal('palette')}><Search size={17} />Search trades, notes and pages</button>}
    <div className="panel hub">{(slim ? [{ ...PAGES[0]!, items: PAGES[0]!.items.filter(x => !TABS.some(t => t[0] === x[0])) }, ...PAGES.slice(1)] : PAGES.slice(1)).map(g => <section key={g.group}><h2 className="text-[15px] px-2.5 pt-1.5 pb-1.5">{g.group}</h2>{g.items.filter(x => x[0] !== 'floor' || !noFloor()).map(([id, l, what]) => <button key={id} type="button" className="hubrow" onClick={() => go(id)}><MenuIcon id={id} h={46} /><span className="min-w-0"><b className="block font-medium">{l}</b><span className="block text-ink2">{what}</span></span></button>)}</section>)}</div>
    <section className="panel mt-(--gap) px-5 py-3 flex items-center gap-4"><Sparkles size={18} className="text-accent shrink-0" /><div className="flex-1 min-w-0"><b className="block">Give everything to your AI</b><span className="text-ink2">Every trade, note and candle in one export, or connect ChatGPT.</span></div><Btn onClick={() => go('data', { tab: 'ai' })}>Export</Btn></section>
    {slim && <section className="panel mt-(--gap) px-5 py-3 space-y-2"><Toggle on={hide} onChange={v => setSetting('hideMoney', v)} label="Hide monetary values" />{full && <div className="flex items-center gap-3"><div className={cx('flex-1', sy.error ? 'text-warn' : 'text-ink2')}>{sy.error || (sy.busy ? sy.note || 'Syncing' : sy.at ? `Up to date, ${dt(sy.at)}` : 'Not synced yet')}</div><Btn disabled={sy.busy} aria-label="Sync now" icon={sy.busy ? <Spin /> : <RefreshCw size={17} />} onClick={() => void syncPass({ now: true })} /></div>}</section>}</div></Page>;
}
