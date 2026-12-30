import './phone.css';
import { createRoot } from 'react-dom/client';
import { App } from './app.tsx';
import { start } from './state.ts';
createRoot(document.getElementById('root')!).render(<App />); void start();
if (import.meta.env.PROD && 'serviceWorker' in navigator) void navigator.serviceWorker.register('/sw.js');
