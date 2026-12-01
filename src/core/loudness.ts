/**
 * Balanced playback loudness from the printed dynamics.
 *
 * Levels sit on an even scale (equal steps from ppp to fff) so a new marking never jumps far above
 * the previous one. Accents written as dynamics (sf, sfz, fz, rfz, sfp, fp) touch ONLY the notes at
 * that spot, then the current level resumes. Hairpins move smoothly towards the next printed
 * dynamic (or one step when none follows) and never overshoot it. Articulation accents add a fixed,
 * capped boost instead of multiplying. Pieces without dynamics keep their own velocities (a MIDI
 * performance), so this only shapes scores that print dynamics.
 */
import type { Note, Piece } from './types';

export const LEVEL: Record<string, number> = { ppp: 0.3, pp: 0.38, p: 0.47, mp: 0.56, mf: 0.64, f: 0.73, ff: 0.82, fff: 0.9 };
const ACCENT: Record<string, { bump: number; after?: string }> = { sf: { bump: 0.14 }, sfz: { bump: 0.14 }, fz: { bump: 0.14 }, rfz: { bump: 0.12 }, sffz: { bump: 0.18 }, sfp: { bump: 0.14, after: 'p' }, fp: { bump: 0.12, after: 'p' } };
const STEP = 0.09;
const MAX = 0.95;
const clamp = (v: number) => Math.max(LEVEL.ppp - 0.04, Math.min(MAX, v));

export function balanceDynamics(piece: Piece): Piece {
  const marks = (piece.marks ?? []).filter((m) => m.text && (m.kind === 'dyn'));
  const levels = marks.filter((m) => LEVEL[m.text!] !== undefined || ACCENT[m.text!]?.after).sort((a, b) => a.beat - b.beat);
  if (!levels.length && !marks.some((m) => ACCENT[m.text!])) return piece;
  const levelEvents = levels.map((m) => ({ beat: m.beat, v: LEVEL[m.text!] ?? LEVEL[ACCENT[m.text!].after!] }));
  const accents = marks.filter((m) => ACCENT[m.text!]).map((m) => ({ beat: m.beat, bump: ACCENT[m.text!].bump }));
  const wedges = (piece.marks ?? []).filter((m) => m.kind === 'wedge' && m.end !== undefined && m.end > m.beat);
  const base = (beat: number) => { let v = LEVEL.mf; for (const e of levelEvents) { if (e.beat > beat + 1e-6) break; v = e.v; } return v; };

  const notes: Note[] = piece.notes.map((n) => {
    let v = base(n.start);
    // hairpin: interpolate towards the next printed level, else one step, never past it
    for (const w of wedges) {
      if (n.start < w.beat - 1e-6 || n.start >= w.end! - 1e-6) continue;
      const from = base(w.beat);
      const next = levelEvents.find((e) => e.beat >= w.end! - 0.5 && e.beat <= w.end! + 2);
      let to = next ? next.v : from + (w.cres ? STEP : -STEP);
      if (w.cres && to < from) to = from + STEP;
      if (!w.cres && to > from) to = from - STEP;
      v = from + (to - from) * ((n.start - w.beat) / (w.end! - w.beat));
    }
    // accent dynamics (sf...) only on the notes struck at that spot
    for (const a of accents) if (Math.abs(n.start - a.beat) < 0.02) v += a.bump;
    // articulation accents: a fixed boost, the strongest one only
    const art = n.art ?? [];
    v += art.includes('marcato') ? 0.11 : art.includes('accent') ? 0.08 : 0;
    return { ...n, vel: clamp(v) };
  });
  return { ...piece, notes };
}

/**
 * Gain for a note struck together with n-1 others: several notes add up, so each is a little
 * softer (n=1: 1, n=3: ~0.82, n=6: ~0.72) and a dense chord does not jump out of the texture.
 */
export const chordGain = (n: number) => Math.pow(Math.max(1, n), -0.18);
