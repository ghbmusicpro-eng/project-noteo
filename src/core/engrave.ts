/**
 * Engraving rules (Gould "Behind Bars", Ross "The Art of Music Engraving") as pure functions.
 * Positions are staff half-spaces counted up from the bottom line (0 = bottom line, 4 = middle line, 8 = top line);
 * y values are canvas pixels (grow downwards) and `sp` is one staff space.
 */

/** Stem direction for a chord or beamed group: the note furthest from the middle line decides; a tie goes stems-down. */
export function stemUp(positions: number[]): boolean {
  let far = 0;
  for (const p of positions) if (Math.abs(p - 4) > Math.abs(far) || (Math.abs(p - 4) === Math.abs(far) && p > 4)) far = p - 4;
  return far < 0;
}

/** Stem tip for a single stem: 3.5 spaces, but long enough to reach the middle line when the note is far outside the staff. */
export function stemTip(noteY: number, up: boolean, sp: number, midY: number): number {
  return up ? Math.min(noteY - sp * 3.5, midY) : Math.max(noteY + sp * 3.5, midY);
}

/**
 * Beam line through a group. `xs` are stem x positions, `ext` the y of the notehead nearest the beam for each stem.
 * Returns the beam y at xs[0] and the slope (dy/dx).
 *  - the slope follows the contour of the end notes but is flat when an inner note is more extreme than the ends,
 *  - it is limited (about 1.25 spaces of rise over the group, less for short groups) and snapped to quarter spaces,
 *  - every stem is at least 3 spaces long (3.5 where the beam is level) and the beam reaches the middle line.
 */
export function beamLine(xs: number[], ext: number[], up: boolean, sp: number, midY: number): { b0: number; slope: number } {
  const n = xs.length, dir = up ? -1 : 1;
  const width = Math.max(1, xs[n - 1] - xs[0]);
  const first = ext[0], last = ext[n - 1];
  let rise = last - first;
  // inner note beyond the line joining the outer ones (toward the beam) -> level beam
  for (let k = 1; k < n - 1; k++) {
    const lineAt = first + (rise * (xs[k] - xs[0])) / width;
    if (dir * (ext[k] - lineAt) > 0.01) { rise = 0; break; }
  }
  const cap = Math.min(sp * 1.25, sp * 0.4 * (n - 1) + sp * 0.25);
  rise = Math.max(-cap, Math.min(cap, rise));
  // small rises (under half a space) look like mistakes: flatten them
  if (Math.abs(rise) < sp * 0.5) rise = 0;
  rise = Math.round(rise / (sp * 0.25)) * sp * 0.25;
  const slope = rise / width;
  // start 3.5 spaces beyond the extreme notehead, then push out until every stem is long enough
  let b0 = (up ? Math.min(...ext) : Math.max(...ext)) + dir * sp * 3.5 - slope * 0; // refined below
  const at = (k: number, base: number) => base + slope * (xs[k] - xs[0]);
  // anchor so that the stem of the most extreme note is exactly 3.5 spaces
  let need = -Infinity;
  for (let k = 0; k < n; k++) {
    const target = ext[k] + dir * sp * (rise === 0 ? 3.5 : 3.0);
    const base = target - slope * (xs[k] - xs[0]);
    need = up ? Math.max(need === -Infinity ? -Infinity : need, -Infinity) : need;
    b0 = k === 0 ? base : up ? Math.min(b0, base) : Math.max(b0, base);
  }
  // the beam must reach the middle line (stems of notes far from the staff)
  const mid = up ? Math.min(at(0, b0), at(n - 1, b0)) : Math.max(at(0, b0), at(n - 1, b0));
  if (up ? mid > midY : mid < midY) b0 += midY - mid;
  void need;
  return { b0, slope };
}

/** Beats where a group may break: 4/4 beams by the beat, compound metres (x/8, x divisible by 3) by the dotted quarter. */
export function beamBeatLength(num: number, den: number): number {
  return den === 8 && num % 3 === 0 ? 1.5 : 1;
}

/**
 * Notes of one chord that sit a second apart cannot share a side of the stem: the upper note of a stem-up chord
 * (the lower note of a stem-down chord) of each adjacent pair is moved to the other side. Returns the set of displaced indexes.
 */
export function displacedHeads(positions: number[], up: boolean): Set<number> {
  const order = positions.map((p, i) => ({ p, i })).sort((a, b) => (up ? a.p - b.p : b.p - a.p));
  const out = new Set<number>();
  for (let k = 1; k < order.length; k++) {
    const prev = order[k - 1], cur = order[k];
    if (Math.abs(cur.p - prev.p) === 1 && !out.has(prev.i)) out.add(cur.i);
  }
  return out;
}
