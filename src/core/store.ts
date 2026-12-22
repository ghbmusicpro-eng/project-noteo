import { newProfile, type Profile } from './ranks';

const KEY = 'noteo.profile.v1';
const SETTINGS_KEY = 'noteo.settings.v1';

export interface Settings {
  voice: boolean;
  input: 'midi' | 'mic' | 'keyboard';
  metronome: boolean;
  showNames: boolean;
  midiDeviceId: string;
  micSensitivity: number;
  micDeviceId?: string;
  onboarded: boolean;
  instrument: 'piano' | 'rhodes' | 'guitar';
  mode: 'adult' | 'kid';
  showHands: boolean;
  metroSound: 'click' | 'cowbell' | 'pulse';
  slowRetry: boolean;
  slowAfter: number;
  slowPct: number;
  /** score view: Verovio engraving or the classic canvas drawing */
  engraver: 'verovio' | 'classic';
  palette: 'violet' | 'ocean' | 'forest' | 'sunset' | 'rose';
}

export const PALETTES = ['violet', 'ocean', 'forest', 'sunset', 'rose'] as const;

export const defaultSettings = (): Settings => ({ voice: true, input: 'midi', metronome: true, showNames: false, midiDeviceId: '', micSensitivity: 0.006, onboarded: false, instrument: 'piano', mode: 'adult', showHands: true, metroSound: 'click', slowRetry: true, slowAfter: 4, slowPct: 0.5, engraver: 'verovio', palette: 'violet' });

function read<T>(key: string, fallback: () => T): T {
  try {
    const raw = localStorage.getItem(key);
    if (raw) return { ...fallback(), ...JSON.parse(raw) } as T;
  } catch { /* ignore corrupt storage */ }
  return fallback();
}

export const loadProfile = (): Profile => read(KEY, newProfile);
export const saveProfile = (p: Profile): void => { try { localStorage.setItem(KEY, JSON.stringify(p)); } catch { /* quota */ } };
export const loadSettings = (): Settings => {
  const st = read(SETTINGS_KEY, defaultSettings);
  // the basic synth is gone: anything unknown (e.g. 'synth' from older versions) becomes the piano
  if (!['piano', 'rhodes', 'guitar'].includes(st.instrument as string)) st.instrument = 'piano';
  return st;
};
export const saveSettings = (s: Settings): void => { try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(s)); } catch { /* quota */ } };

export const today = (): string => new Date().toISOString().slice(0, 10);
