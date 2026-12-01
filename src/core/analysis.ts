import type { Mode, Note, Piece } from './types';
import { pieceDurationBeats } from './types';

const clamp = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x));

/** Sharps/flats count for a tonic pitch class. */
export function pcToFifths(pc: number, mode: Mode): number {
  const majorPc = mode === 'major' ? pc : (pc + 3) % 12;
  let f = (majorPc * 7) % 12;
  if (f > 6) f -= 12;
  return f;
}

export function fifthsToTonicPc(fifths: number, mode: Mode): number {
  const majorPc = (((fifths * 7) % 12) + 12) % 12;
  return mode === 'major' ? majorPc : (majorPc + 9) % 12;
}

const SHARP_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const FLAT_NAMES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];

export function noteName(pc: number, fifths: number): string {
  return (fifths < 0 ? FLAT_NAMES : SHARP_NAMES)[((pc % 12) + 12) % 12];
}

export function keyName(fifths: number, mode: Mode): string {
  return `${noteName(fifthsToTonicPc(fifths, mode), fifths)} ${mode}`;
}

// Krumhansl-Kessler key profiles
const KK_MAJOR = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
const KK_MINOR = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];

function corr(a: number[], b: number[]): number {
  const n = a.length;
  const ma = a.reduce((s, v) => s + v, 0) / n;
  const mb = b.reduce((s, v) => s + v, 0) / n;
  let num = 0, da = 0, db = 0;
  for (let i = 0; i < n; i++) {
    num += (a[i] - ma) * (b[i] - mb);
    da += (a[i] - ma) ** 2;
    db += (b[i] - mb) ** 2;
  }
  return da && db ? num / Math.sqrt(da * db) : 0;
}

/**
 * Major or relative minor for a known key signature (a file with <fifths> but no <mode>, e.g. OMR output).
 * Compares the Krumhansl-Kessler profiles of the two candidate tonics, then lets the bass of the first and
 * last bars (usually the tonic) tip the balance.
 */
export function modeForSignature(notes: Pick<Note, 'midi' | 'dur' | 'measure'>[], fifths: number): Mode {
  if (!notes.length) return 'major';
  const hist = new Array(12).fill(0);
  for (const n of notes) hist[n.midi % 12] += Math.max(0.25, n.dur);
  const majPc = fifthsToTonicPc(fifths, 'major'), minPc = (majPc + 9) % 12;
  const rot = (arr: readonly number[], pc: number) => arr.map((_, i) => arr[(i - pc + 12) % 12]);
  let major = corr(hist, rot(KK_MAJOR, majPc)), minor = corr(hist, rot(KK_MINOR, minPc));
  const lastBar = Math.max(...notes.map((n) => n.measure));
  for (const [bar, weight] of [[0, 0.1], [lastBar, 0.15]] as const) {
    const ns = notes.filter((n) => n.measure === bar);
    if (!ns.length) continue;
    const low = Math.min(...ns.map((n) => n.midi)) % 12;
    if (low === majPc) major += weight;
    if (low === minPc) minor += weight;
  }
  return minor > major ? 'minor' : 'major';
}

/** Estimate the key from note content (used when a file carries no key signature). */
export function detectKey(notes: Pick<Note, 'midi' | 'dur'>[]): { fifths: number; mode: Mode } {
  const hist = new Array(12).fill(0);
  for (const n of notes) hist[n.midi % 12] += Math.max(0.25, n.dur);
  let best = { score: -2, pc: 0, mode: 'major' as Mode };
  for (let pc = 0; pc < 12; pc++) {
    const rot = (arr: number[]) => arr.map((_, i) => arr[(i - pc + 12) % 12]);
    for (const [prof, mode] of [[KK_MAJOR, 'major'], [KK_MINOR, 'minor']] as const) {
      const s = corr(hist, rot(prof as number[]));
      if (s > best.score) best = { score: s, pc, mode };
    }
  }
  return { fifths: pcToFifths(best.pc, best.mode), mode: best.mode };
}

export type MinorType = 'natural' | 'harmonic';

/** Ascending scale (one or more octaves) for the key, starting near middle C. */
export function scaleNotes(fifths: number, mode: Mode, octaves = 1, minorType: MinorType = 'natural'): number[] {
  const pc = fifthsToTonicPc(fifths, mode);
  let start = 60 + pc;
  if (start > 66) start -= 12;
  const steps =
    mode === 'major'
      ? [0, 2, 4, 5, 7, 9, 11]
      : minorType === 'harmonic'
        ? [0, 2, 3, 5, 7, 8, 11]
        : [0, 2, 3, 5, 7, 8, 10];
  const out: number[] = [];
  for (let o = 0; o < octaves; o++) for (const s of steps) out.push(start + 12 * o + s);
  out.push(start + 12 * octaves);
  return out;
}

export function scaleName(fifths: number, mode: Mode): string {
  return keyName(fifths, mode) + ' scale';
}

/** Pitch classes that belong to the key's diatonic scale (natural minor for minor keys). */
export function diatonicPcs(fifths: number, mode: Mode): Set<number> {
  const tonic = fifthsToTonicPc(fifths, mode);
  const steps = mode === 'major' ? [0, 2, 4, 5, 7, 9, 11] : [0, 2, 3, 5, 7, 8, 10];
  const s = new Set(steps.map((x) => (tonic + x) % 12));
  if (mode === 'minor') s.add((tonic + 11) % 12); // leading tone is idiomatic
  return s;
}

export interface PieceStats {
  noteCount: number;
  measureCount: number;
  durationBeats: number;
  durationSec: number;
  avgNotesPerSecond: number;
  peakNotesPerSecond: number;
  maxPolyphony: number;
  avgPolyphony: number;
  range: [number, number];
  accidentalRatio: number;
  avgLeap: number;
  bothHands: boolean;
}

export function pieceStats(p: Piece): PieceStats {
  const notes = p.notes;
  const beats = pieceDurationBeats(p);
  const sec = (beats * 60) / p.bpm;
  if (!notes.length) {
    return { noteCount: 0, measureCount: p.measures.length, durationBeats: beats, durationSec: sec, avgNotesPerSecond: 0, peakNotesPerSecond: 0, maxPolyphony: 0, avgPolyphony: 0, range: [60, 60], accidentalRatio: 0, avgLeap: 0, bothHands: false };
  }
  // polyphony: sweep over onsets
  const onsets = [...new Set(notes.map((n) => n.start))].sort((a, b) => a - b);
  let maxPoly = 0, polySum = 0;
  for (const t of onsets) {
    const c = notes.filter((n) => n.start <= t + 1e-6 && n.start + n.dur > t + 1e-6).length;
    maxPoly = Math.max(maxPoly, c);
    polySum += c;
  }
  // peak density in a 2-beat window
  const sorted = [...notes].sort((a, b) => a.start - b.start);
  let peak = 0;
  for (let i = 0, j = 0; i < sorted.length; i++) {
    while (sorted[i].start - sorted[j].start > 2) j++;
    peak = Math.max(peak, i - j + 1);
  }
  const peakNps = peak / ((2 * 60) / p.bpm);
  const dia = diatonicPcs(p.keyFifths, p.mode);
  const acc = notes.filter((n) => !dia.has(n.midi % 12)).length / notes.length;
  // melodic leaps per staff
  let leapSum = 0, leapN = 0;
  for (const st of [1, 2] as const) {
    const line = sorted.filter((n) => n.staff === st);
    let prevStart = -1, prevTop = 0;
    for (const n of line) {
      if (n.start !== prevStart) {
        if (prevStart >= 0) { leapSum += Math.abs(n.midi - prevTop); leapN++; }
        prevStart = n.start; prevTop = n.midi;
      } else prevTop = Math.max(prevTop, n.midi);
    }
  }
  const s1 = notes.filter((n) => n.staff === 1).length;
  const s2 = notes.length - s1;
  return {
    noteCount: notes.length,
    measureCount: p.measures.length,
    durationBeats: beats,
    durationSec: sec,
    avgNotesPerSecond: notes.length / Math.max(1, sec),
    peakNotesPerSecond: peakNps,
    maxPolyphony: maxPoly,
    avgPolyphony: polySum / onsets.length,
    range: [Math.min(...notes.map((n) => n.midi)), Math.max(...notes.map((n) => n.midi))],
    accidentalRatio: acc,
    avgLeap: leapN ? leapSum / leapN : 0,
    bothHands: Math.min(s1, s2) / notes.length >= 0.2,
  };
}

/**
 * Heuristic difficulty from 1 (first lessons) to 10 (concert repertoire).
 * It is deliberately simple and tunable; the weights are documented below.
 */
export function difficulty(p: Piece): number {
  const st = pieceStats(p);
  if (!st.noteCount) return 1;
  const speed = clamp((st.peakNotesPerSecond - 1.5) / 9);
  const poly = clamp((st.maxPolyphony - 1) / 5) * 0.6 + clamp((st.avgPolyphony - 1) / 3) * 0.4;
  const acc = clamp(st.accidentalRatio / 0.3);
  const key = clamp(Math.abs(p.keyFifths) / 6);
  const leaps = clamp(st.avgLeap / 7);
  const length = clamp(Math.log(st.noteCount / 20) / Math.log(120));
  const hands = st.bothHands ? 1 : 0;
  const w = 0.28 * speed + 0.18 * poly + 0.14 * acc + 0.08 * key + 0.1 * leaps + 0.08 * length + 0.07 * hands;
  return Math.round((1 + 9 * Math.pow(clamp(w / 1.0), 1.25)) * 10) / 10;
}

export function difficultyLabel(d: number): 'beginner' | 'easy' | 'intermediate' | 'advanced' | 'expert' | 'virtuoso' {
  if (d < 2.5) return 'beginner';
  if (d < 4) return 'easy';
  if (d < 6) return 'intermediate';
  if (d < 7.5) return 'advanced';
  if (d < 9) return 'expert';
  return 'virtuoso';
}
