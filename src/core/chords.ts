import { midiToFreq, rms } from './pitch';

export interface ChordTone { midi: number; confidence: number }
export interface ChordResult { tones: ChordTone[]; root: number; quality: string; confidence: number }
export const pitchClasses = (midis: number[]): number[] => [...new Set(midis.map((m) => ((m % 12) + 12) % 12))].sort((a, b) => a - b);
export function chordMatches(played: number[], expected: number[], requireInversion = false): boolean {
  const a = pitchClasses(played), b = pitchClasses(expected);
  return a.length === b.length && a.every((x) => b.includes(x)) && (!requireInversion || Math.min(...played) % 12 === Math.min(...expected) % 12);
}
export function chordDescription(midis: number[]): string {
  const c = identifyChord(midis);
  return c ? ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'][c.root] + c.quality : '';
}
export function identifyChord(midis: number[]): ChordResult | null {
  const pcs = pitchClasses(midis);
  const defs: [number[], string][] = [[[0, 4, 7, 11], 'maj7'], [[0, 3, 7, 10], 'm7'], [[0, 4, 7, 10], '7'], [[0, 3, 6, 10], 'm7b5'], [[0, 3, 6, 9], 'dim7'], [[0, 4, 8, 11], 'augmaj7'], [[0, 4, 8, 10], 'aug7'], [[0, 4, 7], ''], [[0, 3, 7], 'm'], [[0, 3, 6], 'dim'], [[0, 4, 8], 'aug'], [[0, 5, 7], 'sus4'], [[0, 2, 7], 'sus2']];
  for (const root of pcs) for (const [shape, quality] of defs) {
    const want = shape.map((x) => (root + x) % 12).sort((a, b) => a - b);
    if (pcs.length === want.length && pcs.every((x) => want.includes(x))) return { root, quality, tones: midis.map((midi) => ({ midi, confidence: 1 })), confidence: 1 };
  }
  return null;
}

function fft(re: Float64Array, im: Float64Array): void {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = -2 * Math.PI / len;
    for (let i = 0; i < n; i += len) for (let j = 0; j < len / 2; j++) {
      const c = Math.cos(ang * j), s = Math.sin(ang * j), k = i + j, l = k + len / 2;
      const tr = re[l] * c - im[l] * s, ti = re[l] * s + im[l] * c;
      re[l] = re[k] - tr; im[l] = im[k] - ti; re[k] += tr; im[k] += ti;
    }
  }
}

/** Offline harmonic-salience detector for steady piano-like spectra. Not a neural transcriber. */
export function detectChord(samples: Float32Array, sampleRate: number, opts: { threshold?: number; tuning?: number } = {}): ChordTone[] {
  let n = 2; while (n < samples.length && n < 16384) n <<= 1;
  if (n < 4096 || rms(samples) < .002) return [];
  const re = new Float64Array(n), im = new Float64Array(n), mag = new Float64Array(n / 2);
  const off = Math.max(0, Math.floor((samples.length - n) / 2));
  for (let i = 0; i < n; i++) re[i] = (samples[off + i] ?? 0) * (.5 - .5 * Math.cos(2 * Math.PI * i / (n - 1)));
  fft(re, im);
  for (let k = 0; k < mag.length; k++) mag[k] = Math.hypot(re[k], im[k]) / n;
  const tuning = opts.tuning ?? 440;
  const at = (hz: number) => {
    const x = hz * n / sampleRate;
    return x < 1 || x >= mag.length - 1 ? 0 : mag[Math.floor(x)] * (1 - x % 1) + mag[Math.ceil(x)] * (x % 1);
  };
  const candidates: ChordTone[] = [];
  for (let midi = 21; midi <= 108; midi++) {
    const f = midiToFreq(midi) * tuning / 440;
    let score = 0;
    for (let h = 1; h <= 6; h++) score += at(f * h * Math.sqrt(1 + .00025 * h * h)) / h;
    const peak = at(f);
    if (peak < (opts.threshold ?? .0015)) continue;
    candidates.push({ midi, confidence: score });
  }
  candidates.sort((a, b) => b.confidence - a.confidence);
  const selected: ChordTone[] = [];
  for (const c of candidates) {
    const explained = selected.some((s) => {
      const ratio = midiToFreq(c.midi) / midiToFreq(s.midi);
      return Math.abs(ratio - Math.round(ratio)) < .018 && s.confidence > c.confidence * 1.5;
    });
    if (!explained) selected.push(c);
    if (selected.length >= 8) break;
  }
  const max = selected[0]?.confidence ?? 1;
  return selected.filter((c) => c.confidence >= max * .12).map((c) => ({ ...c, confidence: Math.min(1, c.confidence / max) })).sort((a, b) => a.midi - b.midi);
}

/** Robust piano tuning from near-equal-tempered partials; null means insufficient evidence. */
export function estimateTuning(freqs: number[]): number | null {
  const vals = freqs.filter((f) => f > 25 && f < 4500).map((f) => 440 * Math.pow(2, (69 + 12 * Math.log2(f / 440) - Math.round(69 + 12 * Math.log2(f / 440))) / 12));
  return vals.length >= 2 ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
}

export function looksLikeSpeech(samples: Float32Array, sampleRate: number): boolean {
  if (rms(samples) < .002) return false;
  let z = 0;
  for (let i = 1; i < samples.length; i++) if ((samples[i] >= 0) !== (samples[i - 1] >= 0)) z++;
  const zcr = z * sampleRate / (2 * samples.length);
  return zcr > 900 && zcr < 3500;
}
