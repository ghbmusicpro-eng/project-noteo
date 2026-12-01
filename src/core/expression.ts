/**
 * Judging expression in a practice attempt: dynamics (pp..ff) and the sustain pedal.
 *
 * Dynamics are judged RELATIVELY: keyboards and touch differ, so instead of asking for a fixed
 * velocity we check that passages marked louder are played louder than passages marked softer
 * (pairwise order of each dynamic section's mean velocity). Without velocity information
 * (computer keyboard, microphone: every note at the same velocity) nothing is judged.
 *
 * Pedal: for every marked pedal range in the passage, the pedal must be down for most of it, and
 * between two adjacent ranges it must be lifted and pressed again (a "pedal change").
 */
import type { Piece } from './types';
import type { NoteResult } from './evaluator';

export const DYN_ORDER = ['ppp', 'pp', 'p', 'mp', 'mf', 'f', 'ff', 'fff'];

export interface DynamicsFault { measure: number; level: string; issue: 'louder' | 'softer'; than: string }
export interface DynamicsReport { score: number; sections: { measure: number; level: string; mean: number }[]; faults: DynamicsFault[] }
export interface PedalFault { measure: number; issue: 'missing' | 'change' }
export interface PedalReport { score: number; ranges: number; faults: PedalFault[] }
export interface ExpressionReport { dynamics: DynamicsReport | null; pedal: PedalReport | null }

/** Dynamic level (index in DYN_ORDER) in force at a beat, from the score's printed marks. */
export function dynamicAt(piece: Piece, beat: number): number | null {
  let lv: number | null = null;
  for (const m of piece.marks ?? []) {
    if (m.kind !== 'dyn' || m.beat > beat + 1e-6 || !m.text) continue;
    const i = DYN_ORDER.indexOf(m.text);
    if (i >= 0) lv = i;
  }
  return lv;
}

export function judgeDynamics(piece: Piece, results: NoteResult[]): DynamicsReport | null {
  const played = results.filter((r) => typeof r.velocity === 'number' && r.status !== 'wrong' && r.status !== 'missed');
  if (played.length < 4) return null;
  const vs = played.map((r) => r.velocity!);
  if (Math.max(...vs) - Math.min(...vs) < 0.02) return null; // no velocity information
  // consecutive notes under the same mark form a section
  const sections: { measure: number; level: number; vels: number[] }[] = [];
  for (const r of [...played].sort((a, b) => a.note.start - b.note.start)) {
    const lv = dynamicAt(piece, r.note.start);
    if (lv === null) continue;
    const last = sections[sections.length - 1];
    if (last && last.level === lv) last.vels.push(r.velocity!);
    else sections.push({ measure: r.note.measure, level: lv, vels: [r.velocity!] });
  }
  const usable = sections.filter((s) => s.vels.length >= 2).map((s) => ({ ...s, mean: s.vels.reduce((a, b) => a + b, 0) / s.vels.length }));
  if (new Set(usable.map((s) => s.level)).size < 2) return null;
  let pairs = 0, right = 0;
  const faults: DynamicsFault[] = [];
  for (let i = 0; i < usable.length; i++) {
    for (let j = i + 1; j < usable.length; j++) {
      const a = usable[i], b = usable[j];
      if (a.level === b.level) continue;
      pairs++;
      const [soft, loud] = a.level < b.level ? [a, b] : [b, a];
      if (loud.mean > soft.mean + 0.03) { right++; continue; }
      // blame the later section (the one the player just got wrong)
      const later = j > i ? b : a, other = later === a ? b : a;
      if (!faults.some((f) => f.measure === later.measure)) {
        faults.push({ measure: later.measure, level: DYN_ORDER[later.level], issue: later === loud ? 'louder' : 'softer', than: DYN_ORDER[other.level] });
      }
    }
  }
  return { score: pairs ? right / pairs : 1, sections: usable.map((s) => ({ measure: s.measure, level: DYN_ORDER[s.level], mean: s.mean })), faults };
}

export function judgePedal(
  piece: Piece,
  pedalEvents: { time: number; down: boolean }[],
  o: { bpm: number; t0: number; regionStartBeat: number; regionEndBeat: number },
): PedalReport | null {
  const ranges = (piece.pedals ?? [])
    .map((p) => ({ start: Math.max(p.start, o.regionStartBeat), end: Math.min(p.end, o.regionEndBeat) }))
    .filter((p) => p.end - p.start > 0.25);
  if (!ranges.length) return null;
  const beatOf = (t: number) => o.regionStartBeat + ((t - o.t0) * o.bpm) / 60000;
  const ev = [...pedalEvents].sort((a, b) => a.time - b.time).map((e) => ({ beat: beatOf(e.time), down: e.down }));
  const downAt = (b: number) => { let d = false; for (const e of ev) { if (e.beat > b) break; d = e.down; } return d; };
  const measureOf = (b: number) => Math.max(0, piece.measures.findIndex((m) => b >= m.start - 1e-6 && b < m.start + m.length));
  const faults: PedalFault[] = [];
  let total = 0;
  ranges.forEach((r, i) => {
    // coverage sampled every 1/8 beat
    let on = 0, n = 0;
    for (let b = r.start; b < r.end; b += 0.125) { n++; if (downAt(b)) on++; }
    let s = n ? on / n : 0;
    if (s < 0.6) faults.push({ measure: measureOf(r.start), issue: 'missing' });
    // a change is needed where this range starts right after the previous one
    const prev = ranges[i - 1];
    if (prev && r.start - prev.end < 0.5 && s >= 0.6) {
      const lifted = ev.some((e) => !e.down && e.beat > prev.end - 0.75 && e.beat < r.start + 0.5);
      if (!lifted) { s *= 0.5; faults.push({ measure: measureOf(r.start), issue: 'change' }); }
    }
    total += Math.min(1, s / 0.85);
  });
  return { score: total / ranges.length, ranges: ranges.length, faults };
}
