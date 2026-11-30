import type { Note, Piece } from '../../src/core/types';

export interface Metrics { notes: number; matched: number; precision: number; recall: number; f1: number; durationAccuracy: number; rhythmAccuracy: number; measureCountMatch: boolean; keyMatch: boolean; timeMatch: boolean; clefAccuracy: number | null; perMeasure: { measure: number; recall: number }[] }
export function compare(actual: Piece, expected: Piece): Metrics {
  const used = new Set<number>(); let matched = 0, durations = 0, rhythms = 0;
  const perMeasure = actual.measures.map((m) => ({ measure: m.index, expected: expected.notes.filter((n) => n.measure === m.index).length, matched: 0 }));
  for (const a of actual.notes) {
    let best = -1, err = Infinity;
    expected.notes.forEach((e, i) => {
      if (used.has(i) || e.midi !== a.midi) return;
      const d = Math.abs(e.start - a.start);
      if (d <= .25 && d < err) { best = i; err = d; }
    });
    if (best >= 0) {
      used.add(best); matched++;
      const e = expected.notes[best];
      if (Math.abs(e.dur - a.dur) <= .125) durations++;
      if (err <= .06) rhythms++;
      const m = actual.measures.findIndex((m) => a.start >= m.start && a.start < m.start + m.length);
      if (m >= 0 && perMeasure[m]) perMeasure[m].matched++;
    }
  }
  return { notes: actual.notes.length, matched, precision: matched / Math.max(1, actual.notes.length), recall: matched / Math.max(1, expected.notes.length), f1: 2 * matched / Math.max(1, actual.notes.length + expected.notes.length), durationAccuracy: durations / Math.max(1, expected.notes.length), rhythmAccuracy: rhythms / Math.max(1, expected.notes.length), measureCountMatch: actual.measures.length === expected.measures.length, keyMatch: actual.keyFifths === expected.keyFifths && actual.mode === expected.mode, timeMatch: actual.timeSig[0] === expected.timeSig[0] && actual.timeSig[1] === expected.timeSig[1], clefAccuracy: null, perMeasure: perMeasure.map((m) => ({ measure: m.measure, recall: m.matched / Math.max(1, m.expected) })) };
}
export const noteSignature = (n: Note) => `${n.midi}:${n.start.toFixed(4)}:${n.dur.toFixed(4)}`;
