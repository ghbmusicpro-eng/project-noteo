import type { Chunk, Piece } from './types';
import { pieceDurationBeats } from './types';

/** Size of a practice section, in bars. `auto` lets Noteo pick 1 or 2 bars from the local difficulty. */
export type ChunkSize = 'auto' | 0.5 | 1 | 2 | 3 | 4;

export interface PlanStep {
  type: 'learn' | 'combine';
  chunkIds: string[];
  startBeat: number;
  endBeat: number;
  label: string;
}

/** How demanding a bar is: onset density plus polyphony. */
export function measureLoad(piece: Piece, measureIndex: number): number {
  const m = piece.measures[measureIndex];
  if (!m) return 0;
  const ns = piece.notes.filter((n) => n.measure === measureIndex);
  if (!ns.length) return 0;
  const onsets = new Set(ns.map((n) => n.start)).size;
  const density = ns.length / Math.max(1, m.length);
  const poly = Math.max(...ns.map((n) => ns.filter((o) => o.start <= n.start + 1e-6 && o.start + o.dur > n.start + 1e-6).length));
  return density * 0.7 + onsets / Math.max(1, m.length) * 0.3 + poly * 0.4;
}

/** Default recommendation: 1 bar when it is busy, otherwise 2 bars. */
export function recommendSize(piece: Piece, fromMeasure = 0): 1 | 2 {
  const a = measureLoad(piece, fromMeasure);
  const b = measureLoad(piece, fromMeasure + 1);
  return a > 3.2 || b > 3.2 ? 1 : 2;
}

export function makeChunk(piece: Piece, startBeat: number, endBeat: number, index: number): Chunk {
  const first = piece.measures.findIndex((m) => m.start + m.length > startBeat + 1e-6);
  let last = first;
  piece.measures.forEach((m, i) => { if (m.start < endBeat - 1e-6) last = i; });
  const f = piece.measures[Math.max(0, first)];
  const l = piece.measures[Math.max(0, last)];
  const label = first === last
    ? (endBeat - startBeat < f.length - 1e-6 ? `Bar ${f.number} (${startBeat - f.start < 1e-6 ? 'first' : 'second'} half)` : `Bar ${f.number}`)
    : `Bars ${f.number}–${l.number}`;
  return { id: `c${index}`, startBeat, endBeat, firstMeasure: Math.max(0, first), lastMeasure: Math.max(0, last), label };
}

/** Split the piece (or a bar range) into practice sections. */
export function makeChunks(
  piece: Piece,
  size: ChunkSize = 'auto',
  range?: { startMeasure: number; endMeasure: number },
): Chunk[] {
  const first = range?.startMeasure ?? 0;
  const last = Math.min(piece.measures.length - 1, range?.endMeasure ?? piece.measures.length - 1);
  const out: Chunk[] = [];
  const push = (a: number, b: number) => out.push(makeChunk(piece, a, b, out.length));

  if (size === 0.5) {
    for (let i = first; i <= last; i++) {
      const m = piece.measures[i];
      push(m.start, m.start + m.length / 2);
      push(m.start + m.length / 2, m.start + m.length);
    }
    return out;
  }
  let i = first;
  while (i <= last) {
    const n = size === 'auto' ? recommendSize(piece, i) : size;
    const endIdx = Math.min(last, i + n - 1);
    const a = piece.measures[i].start;
    const b = piece.measures[endIdx].start + piece.measures[endIdx].length;
    push(a, b);
    i = endIdx + 1;
  }
  return out;
}

/** A single user-selected passage becomes one chunk. */
export function chunkFromSelection(piece: Piece, startMeasure: number, endMeasure: number): Chunk {
  const lo = Math.max(0, Math.min(startMeasure, endMeasure));
  const hi = Math.min(piece.measures.length - 1, Math.max(startMeasure, endMeasure));
  return makeChunk(piece, piece.measures[lo].start, piece.measures[hi].start + piece.measures[hi].length, 0);
}

/**
 * Learning plan: learn each chunk, glue it to the previous one, and periodically
 * play everything learned so far from the start.
 */
export function buildPlan(chunks: Chunk[]): PlanStep[] {
  const steps: PlanStep[] = [];
  chunks.forEach((c, i) => {
    steps.push({ type: 'learn', chunkIds: [c.id], startBeat: c.startBeat, endBeat: c.endBeat, label: c.label });
    if (i >= 1) {
      const p = chunks[i - 1];
      steps.push({ type: 'combine', chunkIds: [p.id, c.id], startBeat: p.startBeat, endBeat: c.endBeat, label: `${p.label} + ${c.label}` });
    }
    const n = i + 1;
    if (n >= 4 && (n % 4 === 0 || n === chunks.length) && n > 2) {
      steps.push({ type: 'combine', chunkIds: chunks.slice(0, n).map((x) => x.id), startBeat: chunks[0].startBeat, endBeat: c.endBeat, label: `From the start to ${c.label}` });
    }
  });
  return steps;
}

export function totalBeats(piece: Piece): number {
  return pieceDurationBeats(piece);
}
