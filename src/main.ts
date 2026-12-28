import './ui/style.css';
import './ui/theme.css';
import { App } from './ui/app';

const root = document.getElementById('app')!;
const app = new App(root);
// handy for automated checks
(window as unknown as { noteo: App }).noteo = app;
import { sampler } from './io/sampler';
import { audio, masterNode } from './io/audio';
(window as unknown as { noteoDebug: unknown }).noteoDebug = { sampler, audio, masterNode };
// installed on a phone, Noteo opens without network (see public/sw.js)
if ('serviceWorker' in navigator && location.protocol === 'https:') void navigator.serviceWorker.register('./sw.js').catch(() => undefined);
