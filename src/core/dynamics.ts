import type { Measure, Note, ScoreMark } from './types';

/** Loudness level names, softest first, with the upper velocity bound (0..1) of each. */
const LEVELS: [string, number][] = [['pp', 0.3], ['p', 0.43], ['mp', 0.55], ['mf', 0.68], ['f', 0.82], ['ff', 1.01]];

const levelOf = (v: number) => LEVELS.findIndex(([, hi]) => v < hi);

/**
 * Dynamics marks deduced from MIDI velocities (a MIDI file has loudness but no printed dynamics).
 * Bar loudness = mean velocity of the bar's attacks, smoothed over its neighbours. A mark is printed
 * at the first bar and wherever the level changes and holds for at least two bars. Files whose
 * velocities are all (nearly) the same carry no dynamics information, so nothing is printed.
 */
export function inferDynamics(notes: Pick<Note, 'vel' | 'measure'>[], measures: Pick<Measure, 'start'>[]): ScoreMark[] {
  const vs = notes.map((n) => n.vel).filter((v): v is number => typeof v === 'number');
  if (vs.length < 8) return [];
  const mean = vs.reduce((a, b) => a + b, 0) / vs.length;
  const sd = Math.sqrt(vs.reduce((a, b) => a + (b - mean) ** 2, 0) / vs.length);
  if (sd < 0.03) return [];
  const sum = measures.map(() => 0), cnt = measures.map(() => 0);
  for (const n of notes) if (typeof n.vel === 'number' && sum[n.measure] !== undefined) { sum[n.measure] += n.vel; cnt[n.measure]++; }
  const raw = sum.map((s, i) => (cnt[i] ? s / cnt[i] : NaN));
  const smooth = raw.map((v, i) => {
    const xs = [raw[i - 1], v, v, raw[i + 1]].filter((x) => x !== undefined && !Number.isNaN(x)) as number[];
    return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN;
  });
  const marks: ScoreMark[] = [];
  let current = -1;
  for (let i = 0; i < smooth.length; i++) {
    if (Number.isNaN(smooth[i])) continue;
    const lv = levelOf(smooth[i]);
    if (lv === current) continue;
    const next = smooth.slice(i + 1).find((x) => !Number.isNaN(x));
    if (current !== -1 && next !== undefined && levelOf(next) !== lv) continue; // a one-bar blip
    current = lv;
    marks.push({ beat: measures[i].start, kind: 'dyn', text: LEVELS[lv][0] });
  }
  return marks;
}
