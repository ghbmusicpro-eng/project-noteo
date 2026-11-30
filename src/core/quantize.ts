/**
 * Adaptive quantization for performed (unquantized) MIDI: finds the underlying pulse (the shortest common note value),
 * follows tempo drift/rubato with a phase-locked loop and maps every time to a clean binary grid.
 */
export interface TimeMap {
  /** Length of the written quarter note, in input beats (1 = the file's beat is already a quarter). */
  quarter: number;
  /** Maps an input time (beats) to a score beat on the pulse grid. */
  toBeat: (t: number) => number;
  /** Pulse in output beats (0.25 = sixteenth). */
  pulse: number;
  /** Share of onsets that landed within 25 % of a pulse of the grid (before snapping). */
  fit: number;
  /** Time (input beats) of the first onset, i.e. the downbeat. */
  origin: number;
}

/** Most common spacing between successive different onsets (kernel mode, 0.06–0.6 beat). */
export function estimatePulse(starts: number[]): number | null {
  const s = Array.from(new Set(starts.map((x) => Math.round(x * 1000) / 1000))).sort((a, b) => a - b);
  const iois: number[] = [];
  for (let i = 1; i < s.length; i++) { const d = s[i] - s[i - 1]; if (d >= 0.05 && d <= 0.7) iois.push(d); }
  if (iois.length < 20) return null;
  let best = 0, bestScore = 0;
  for (let p = 0.07; p <= 0.6; p += 0.002) {
    let sc = 0;
    for (const d of iois) {
      const m = Math.max(1, Math.round(d / p));
      if (m > 8) continue;
      const e = Math.abs(d - m * p) / p;
      if (e < 0.18) sc += (1 - e / 0.18) / Math.sqrt(m);
    }
    // prefer the larger pulse among near-equal scores only when it explains the data (avoid sub-harmonics)
    sc *= 1 + p * 0.08;
    if (sc > bestScore) { bestScore = sc; best = p; }
  }
  // refine: mean of IOIs that equal a single pulse
  const near = iois.filter((d) => Math.abs(d - best) / best < 0.2);
  return near.length ? near.reduce((a, b) => a + b, 0) / near.length : best;
}

export function buildTimeMap(starts: number[], rawEnds: number[] = []): TimeMap | null {
  const P = estimatePulse(starts);
  if (!P) return null;
  const sorted = Array.from(new Set(starts.map((x) => Math.round(x * 1000) / 1000))).sort((a, b) => a - b);
  const origin = sorted[0];
  // 16th pulse when the file's beat is not a quarter (e.g. performance recorded against a wrong tempo)
  const binary = [0.0625, 0.125, 0.25, 0.5, 1].some((b) => Math.abs(P - b) / b < 0.08);
  const pulseOut = P < 0.35 ? 0.25 : 0.5;
  const quarter = binary ? 1 : P / pulseOut;
  const period0 = binary ? (P < 0.35 ? 0.25 : 0.5) : P;
  // PLL over onsets
  let period = period0, ref = origin, refIdx = 0, near = 0;
  const anchors: { t: number; k: number }[] = [{ t: origin, k: 0 }];
  for (let i = 1; i < sorted.length; i++) {
    const t = sorted[i];
    const kf = refIdx + (t - ref) / period;
    const k = Math.round(kf);
    const err = (kf - k) * period; // time error
    if (Math.abs(kf - k) < 0.25) near++;
    if (k <= anchors[anchors.length - 1].k) { anchors.push({ t, k: anchors[anchors.length - 1].k + 1e-6 }); continue; }
    const dk = k - refIdx;
    // adapt the period slowly, the phase quickly
    if (dk > 0 && Math.abs(kf - k) < 0.35) { period += (err / dk) * -0.15; period = Math.min(period0 * 1.35, Math.max(period0 * 0.7, period)); }
    ref = t - err * 0.0; refIdx = k;
    anchors.push({ t, k });
  }
  void rawEnds;
  const ks = anchors.map((a) => a.k), ts = anchors.map((a) => a.t);
  const toBeat = (t: number) => {
    let lo = 0, hi = ts.length - 1;
    if (t <= ts[0]) return (ks[0] + (t - ts[0]) / period0) * pulseOut;
    if (t >= ts[hi]) return (ks[hi] + (t - ts[hi]) / period) * pulseOut;
    while (lo < hi - 1) { const mid = (lo + hi) >> 1; if (ts[mid] <= t) lo = mid; else hi = mid; }
    const f = (t - ts[lo]) / Math.max(1e-9, ts[hi] - ts[lo]);
    return (ks[lo] + f * (ks[hi] - ks[lo])) * pulseOut;
  };
  return { quarter, toBeat, pulse: pulseOut, fit: near / Math.max(1, sorted.length - 1), origin };
}
