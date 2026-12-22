import { SPEECH_LANG, getLang } from '../i18n/strings';

let enabled = true;
export const setVoiceEnabled = (v: boolean) => { enabled = v; if (!v) stopSpeaking(); };

import { audio } from './audio';

let clipSrc: AudioBufferSourceNode | null = null;
let clipToken = 0;
const clipCache = new Map<string, Promise<AudioBuffer | null>>();

function loadClip(lang: string, id: string): Promise<AudioBuffer | null> {
  const key = lang + '/' + id;
  let p = clipCache.get(key);
  if (!p) {
    p = new Promise<ArrayBuffer>((resolve, reject) => {
      const x = new XMLHttpRequest();
      const extension = id.startsWith('scales/') ? 'wav' : 'opus';
      x.open('GET', `./voices/${lang}/${id.split('/').map(encodeURIComponent).join('/')}.${extension}`);
      x.responseType = 'arraybuffer';
      x.onload = () => ((x.status === 200 || x.status === 0) && x.response && (x.response as ArrayBuffer).byteLength ? resolve(x.response as ArrayBuffer) : reject(new Error('missing')));
      x.onerror = () => reject(new Error('network'));
      x.send();
    }).then((b) => audio().decodeAudioData(b)).catch(() => null);
    clipCache.set(key, p);
  }
  return p;
}

export const stopSpeaking = () => {
  clipToken++;
  try { clipSrc?.stop(); } catch { /* already stopped */ }
  clipSrc = null;
  try { window.speechSynthesis?.cancel(); } catch { /* unsupported */ }
};

/**
 * Speaks a sequence of pre-recorded neural-voice clips (numbers are clips too).
 * Falls back to the system voice with `fallbackText` if any clip is missing.
 */
export async function sayClips(ids: string[], fallbackText: string): Promise<void> {
  if (!enabled) return;
  stopSpeaking();
  const token = clipToken;
  const lang = getLang();
  if (lang === 'en' && ids.some((id) => id.startsWith('warm_'))) return;
  const bufs = await Promise.all(ids.map((id) => loadClip(lang, id)));
  if (token !== clipToken) return;
  if (bufs.some((b) => !b)) {
    if (ids.some((id) => id.startsWith('scales/'))) return;
    return say(fallbackText);
  }
  const ctx = audio();
  let t = ctx.currentTime + 0.05;
  let last: AudioBufferSourceNode | null = null;
  for (const b of bufs as AudioBuffer[]) {
    const src = ctx.createBufferSource();
    src.buffer = b;
    const g = ctx.createGain(); g.gain.value = 1.15;
    src.connect(g).connect(ctx.destination);
    src.start(t);
    t += b.duration + 0.12;
    last = src;
  }
  clipSrc = last;
  await new Promise<void>((res) => { if (last) last.onended = () => res(); else res(); setTimeout(res, Math.ceil((t - ctx.currentTime) * 1000) + 500); });
}

export function say(text: string): Promise<void> {
  return new Promise((resolve) => {
    if (!enabled || !('speechSynthesis' in window)) return resolve();
    try {
      stopSpeaking();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = SPEECH_LANG[getLang()];
      const voices = window.speechSynthesis.getVoices();
      const v = voices.find((x) => x.lang === u.lang) ?? voices.find((x) => x.lang.startsWith(u.lang.slice(0, 2)));
      if (v) u.voice = v;
      u.rate = 0.98;
      u.onend = () => resolve();
      u.onerror = () => resolve();
      window.speechSynthesis.speak(u);
      setTimeout(resolve, Math.min(30000, 1500 + text.length * 90)); // never hang
    } catch { resolve(); }
  });
}
