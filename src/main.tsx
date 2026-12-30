import { createRoot } from 'react-dom/client';
import './app.css';
import './panes.css';
import './narrow.css';
import './pad.css';
import './floor.css';
import { App } from './app.tsx';
if(import.meta.env.VITE_FLOOR_CHECK==='1')void import('./floor/check').then(m=>m.check());
else createRoot(document.getElementById('root')!).render(<App />);
import { get, go, set, setSetting } from './lib/store.ts';
/** Handle for the visual test runs. Removed from production builds. */
if (import.meta.env.DEV) (window as any).mog = { go, get, set, setSetting };
