import type { Piece } from './types';

export interface Passage { index: number; firstMeasure: number; lastMeasure: number; startBeat: number; endBeat: number; label: string }

/**
 * Splits a piece into practice passages of `size` bars (2-4), the lessons of the learning path.
 * A short last passage (a single bar) is merged into the previous one; a pickup bar joins the first.
 */
export function splitPassages(piece: Piece, size = 4): Passage[] {
  const n = piece.measures.length;
  if (!n) return [];
  const s = Math.max(2, Math.min(4, size));
  const starts: number[] = [];
  const first = piece.measures[0].number === '0' && n > 1 ? 1 : 0; // pickup goes with bar 1
  for (let m = first; m < n; m += s) starts.push(m === first ? 0 : m);
  if (starts.length > 1 && n - starts[starts.length - 1] < 2) starts.pop();
  return starts.map((a, i) => {
    const b = (starts[i + 1] ?? n) - 1;
    const ma = piece.measures[a], mb = piece.measures[b];
    return { index: i, firstMeasure: a, lastMeasure: b, startBeat: ma.start, endBeat: mb.start + mb.length, label: `${ma.number}–${mb.number}` };
  });
}
