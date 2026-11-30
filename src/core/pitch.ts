/** Monophonic pitch detection (YIN) and a note tracker that turns pitch frames into note events. */

export const freqToMidiFloat = (f: number): number => 69 + 12 * Math.log2(f / 440);
export const midiToFreq = (m: number): number => 440 * Math.pow(2, (m - 69) / 12);

export function rms(buf: Float32Array): number {
  let s = 0;
  for (let i = 0; i < buf.length; i++) s += buf[i] * buf[i];
  return Math.sqrt(s / buf.length);
}

export function detectPitch(buf: Float32Array, sampleRate: number, minHz = 50, maxHz = 2000, threshold = 0.15): { freq: number; prob: number } | null {
  const half = Math.floor(buf.length / 2);
  const minTau = Math.max(2, Math.floor(sampleRate / maxHz));
  const maxTau = Math.min(half - 1, Math.floor(sampleRate / minHz));
  if (maxTau <= minTau + 2) return null;
  const d = new Float32Array(maxTau + 1);
  for (let tau = 1; tau <= maxTau; tau++) {
    let sum = 0;
    for (let i = 0; i < half; i++) {
      const diff = buf[i] - buf[i + tau];
      sum += diff * diff;
    }
    d[tau] = sum;
  }
  // cumulative mean normalized difference
  const cm = new Float32Array(maxTau + 1);
  cm[0] = 1;
  let run = 0;
  for (let tau = 1; tau <= maxTau; tau++) {
    run += d[tau];
    cm[tau] = run === 0 ? 1 : (d[tau] * tau) / run;
  }
  let tau = -1;
  for (let t = minTau; t <= maxTau; t++) {
    if (cm[t] < threshold) {
      while (t + 1 <= maxTau && cm[t + 1] < cm[t]) t++;
      tau = t;
      break;
    }
  }
  if (tau < 0) return null;
  // parabolic interpolation
  const x0 = tau > 1 ? tau - 1 : tau;
  const x2 = tau + 1 <= maxTau ? tau + 1 : tau;
  let better = tau;
  if (x0 !== tau && x2 !== tau) {
    const s0 = cm[x0], s1 = cm[tau], s2 = cm[x2];
    const den = 2 * (2 * s1 - s2 - s0);
    if (den !== 0) better = tau + (s2 - s0) / den;
  }
  return { freq: sampleRate / better, prob: 1 - cm[tau] };
}

export interface PitchFrame {
  /** ms */
  time: number;
  rms: number;
  /** detected frequency or null */
  freq: number | null;
}

export interface TrackedNote { midi: number; time: number; cents: number; freq: number }

/**
 * Debounces a stream of pitch frames: a note starts when the same semitone is seen on
 * `confirmFrames` consecutive frames, and ends when the signal drops.
 */
export class NoteTracker {
  private current: number | null = null;
  private cand: number | null = null;
  private candCount = 0;
  private candFirstTime = 0;
  private quiet = 0;
  private lastRms = 0;
  private hist: number[] = [];
  private candOnsetOk = false;
  private candCents: number[] = [];

  constructor(
    private opts: { minRms: number; confirmFrames: number; releaseFrames: number; reattackRatio: number; onsetRatio?: number; maxCentsSpread?: number } = { minRms: 0.01, confirmFrames: 3, releaseFrames: 3, reattackRatio: 1.8 },
  ) {}

  push(f: PitchFrame): { on?: TrackedNote; off?: number } {
    const out: { on?: TrackedNote; off?: number } = {};
    const prevMin = this.hist.length ? Math.min(...this.hist) : 0;
    this.hist.push(f.rms); if (this.hist.length > 8) this.hist.shift();
    const loud = f.rms >= this.opts.minRms && f.freq !== null;
    if (!loud) {
      this.quiet++;
      this.cand = null; this.candCount = 0;
      if (this.current !== null && this.quiet >= this.opts.releaseFrames) {
        out.off = this.current;
        this.current = null;
      }
      this.lastRms = f.rms;
      return out;
    }
    this.quiet = 0;
    const mf = freqToMidiFloat(f.freq!);
    const m = Math.round(mf);
    const reattack = this.current === m && f.rms > this.lastRms * this.opts.reattackRatio && this.lastRms > 0;
    if (m === this.current && !reattack) {
      this.lastRms = f.rms;
      return out;
    }
    if (this.cand === m) this.candCount++;
    else {
      this.cand = m; this.candCount = 1; this.candFirstTime = f.time; this.candCents = [];
      // A struck piano key starts with a sharp rise in level; speech and singing swell gradually.
      const ratio = this.opts.onsetRatio ?? 0;
      this.candOnsetOk = ratio <= 0 || this.hist.length < 2 || (f.rms >= prevMin * ratio && f.rms >= this.opts.minRms * 1.5) || this.current !== null;
    }
    this.candCents.push((mf - m) * 100);
    const spread = this.candCents.length ? Math.max(...this.candCents) - Math.min(...this.candCents) : 0;
    const stable = spread <= (this.opts.maxCentsSpread ?? 1e9);
    if (!stable) { this.cand = null; this.candCount = 0; this.lastRms = f.rms; return out; }
    if (this.candCount >= this.opts.confirmFrames && !this.candOnsetOk) { this.lastRms = f.rms; return out; }
    if (this.candCount >= this.opts.confirmFrames || reattack) {
      if (this.current !== null && this.current !== m) out.off = this.current;
      this.current = m;
      out.on = { midi: m, time: reattack ? f.time : this.candFirstTime, cents: (mf - m) * 100, freq: f.freq! };
      this.cand = null; this.candCount = 0;
    }
    this.lastRms = f.rms;
    return out;
  }
}
