import type { Piece } from './types';

/**
 * Ids of the notes to light up as "play this now". The app tracks expected notes as MIDI PITCHES,
 * so matching by pitch alone would light every note of that pitch in the piece. This keeps only
 * the notes of those pitches that are due now:
 *  - while playing (playhead set): notes struck at the playhead (lit for at most half a beat);
 *  - in wait mode (no playhead): the earliest onset of the passage not yet played.
 */
export function dueNoteIds(
  piece: Piece,
  expectedNow: Set<number> | undefined,
  highlight: { startBeat: number; endBeat: number } | null | undefined,
  playhead: number | null | undefined,
  results?: Map<number, unknown>,
): Set<number> {
  const due = new Set<number>();
  if (!expectedNow?.size) return due;
  const inRegion = piece.notes.filter((n) => expectedNow.has(n.midi) && (!highlight || (n.start >= highlight.startBeat - 1e-9 && n.start < highlight.endBeat - 1e-9)));
  if (playhead !== null && playhead !== undefined) {
    // lit at the moment to strike it, for at most half a beat: a held chord is not "play now" for its whole length
    for (const n of inRegion) if (n.start <= playhead + 0.05 && playhead < n.start + Math.min(n.dur, 0.5)) due.add(n.id);
    return due;
  }
  const open = inRegion.filter((n) => !results?.has(n.id));
  if (!open.length) return due;
  const first = Math.min(...open.map((n) => n.start));
  for (const n of open) if (Math.abs(n.start - first) < 1e-6) due.add(n.id);
  return due;
}
