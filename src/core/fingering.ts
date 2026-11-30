import type { Note } from './types';

/**
 * Simple piano fingering (1 = thumb … 5 = little finger) found with dynamic programming.
 * Right hand: finger numbers grow with pitch. Left hand is mirrored (rank = 6 - finger).
 * Chords get a fixed spread over their notes. This is a teaching heuristic, not an editor's fingering.
 */
const BLACK = new Set([1, 3, 6, 8, 10]);
const isBlack = (m: number) => BLACK.has(((m % 12) + 12) % 12);

interface Ev { midis: number[]; ids: number[]; cands: number[][] }

function chordFingers(n: number, left: boolean): number[] {
  const asc = n === 1 ? [3] : n === 2 ? [1, 5] : n === 3 ? [1, 3, 5] : n === 4 ? [1, 2, 3, 5] : [1, 2, 3, 4, 5];
  const f = asc.slice(0, 5);
  while (f.length < n) f.push(5); // more than 5 notes: the extras are resolved by separateSounding
  return left ? [...f].reverse() : f; // ascending pitch order
}

function cost(pa: number, fa: number, pb: number, fb: number, left: boolean): number {
  // use rank so that the right-hand model applies to both hands (left pitch is mirrored)
  const ra = left ? 6 - fa : fa, rb = left ? 6 - fb : fb;
  const dp = pb - pa; // pitch step; rank already mirrors the left hand
  const ideal = (rb - ra) * 1.7;
  let c = Math.abs(dp - ideal) * 0.9;
  if (dp === 0 && fa !== fb) c += 3; // repeated note: change finger only if needed
  if (dp !== 0 && fa === fb) c += Math.abs(dp) > 4 ? 1 : 5; // same finger on a new key is awkward
  if (rb === 1 && isBlack(pb)) c += 2.5; // thumb on a black key
  if (rb === 5 && isBlack(pb)) c += 0.8;
  // guide: the thumb passes under (or a finger over it) only with fingers 3 or 4; any other crossing is a stretch
  const crossing = (dp > 0 && rb < ra) || (dp < 0 && rb > ra);
  if (crossing) { const one = fa === 1 || fb === 1; const other = fa === 1 ? fb : fa; c += one && (other === 3 || other === 4) ? 0.8 : 6; }
  return c;
}

export function assignFingering(notes: (Pick<Note, 'id' | 'midi' | 'start'> & { dur?: number })[], hand: 'R' | 'L'): Map<number, number> {
  const left = hand === 'L';
  const sorted = [...notes].sort((a, b) => a.start - b.start || a.midi - b.midi);
  const evs: Ev[] = [];
  for (const n of sorted) {
    const last = evs[evs.length - 1];
    if (last && Math.abs((last as unknown as { s: number }).s - n.start) < 1e-6) { last.midis.push(n.midi); last.ids.push(n.id); }
    else { const e = { midis: [n.midi], ids: [n.id], cands: [] as number[][], s: n.start }; evs.push(e as Ev); }
  }
  for (const e of evs) {
    if (e.midis.length === 1) e.cands = [1, 2, 3, 4, 5].map((f) => [f]);
    else if (e.midis.length === 2 && e.midis[1] - e.midis[0] >= 11) {
      // Paul White: octaves use finger 5 on white keys and finger 4 on black keys (pinky side), thumb on the other note
      const pinkyNote = left ? e.midis[0] : e.midis[1];
      const pf = isBlack(pinkyNote) ? 4 : 5;
      e.cands = [left ? [pf, 1] : [1, pf]];
    } else e.cands = [chordFingers(e.midis.length, left)];
  }
  // reference note of an event for the cost model: the lowest note (thumb side for RH, little finger side for LH)
  const ref = (e: Ev, c: number[]) => (left ? { p: e.midis[e.midis.length - 1], f: c[c.length - 1] } : { p: e.midis[0], f: c[0] });
  const n = evs.length;
  if (!n) return new Map();
  const best: number[][] = evs.map((e) => new Array(e.cands.length).fill(0));
  const from: number[][] = evs.map((e) => new Array(e.cands.length).fill(0));
  for (let i = 1; i < n; i++) {
    for (let k = 0; k < evs[i].cands.length; k++) {
      const b = ref(evs[i], evs[i].cands[k]);
      let bc = Infinity, bj = 0;
      for (let j = 0; j < evs[i - 1].cands.length; j++) {
        const a = ref(evs[i - 1], evs[i - 1].cands[j]);
        const c = best[i - 1][j] + cost(a.p, a.f, b.p, b.f, left);
        if (c < bc) { bc = c; bj = j; }
      }
      best[i][k] = bc; from[i][k] = bj;
    }
  }
  let k = best[n - 1].indexOf(Math.min(...best[n - 1]));
  const out = new Map<number, number>();
  for (let i = n - 1; i >= 0; i--) {
    const c = evs[i].cands[k];
    evs[i].ids.forEach((id, idx) => out.set(id, c[idx]));
    k = from[i][k];
  }
  return separateSounding(notes, out, left);
}

/**
 * Two notes that sound together must never share a finger (a chord of 6 notes, or a note struck while
 * another is still held, could otherwise get the same finger twice). Held notes keep their finger;
 * each new note takes the free finger closest to its first choice that keeps the pitch order of the hand.
 */
function separateSounding(notes: (Pick<Note, 'id' | 'midi' | 'start'> & { dur?: number })[], fing: Map<number, number>, left: boolean): Map<number, number> {
  const sorted = [...notes].sort((a, b) => a.start - b.start || a.midi - b.midi);
  const held: { id: number; midi: number; end: number }[] = [];
  const rank = (f: number) => (left ? 6 - f : f); // rank grows with pitch in both hands
  let i = 0;
  while (i < sorted.length) {
    const s = sorted[i].start;
    const batch: typeof sorted = [];
    while (i < sorted.length && Math.abs(sorted[i].start - s) < 1e-6) batch.push(sorted[i++]);
    for (let h = held.length - 1; h >= 0; h--) if (held[h].end <= s + 1e-6) held.splice(h, 1);
    const used = new Set(held.map((h) => fing.get(h.id)!));
    for (const n of batch) {
      let f = fing.get(n.id) ?? 3;
      if (used.has(f)) {
        const low = held.filter((h) => h.midi < n.midi).map((h) => rank(fing.get(h.id)!));
        const high = held.filter((h) => h.midi > n.midi).map((h) => rank(fing.get(h.id)!));
        const lo = low.length ? Math.max(...low) : 0, hi = high.length ? Math.min(...high) : 6;
        let bestF = -1, bestD = Infinity;
        for (let c = 1; c <= 5; c++) {
          if (used.has(c)) continue;
          const r = rank(c);
          const d = Math.abs(c - f) + (r > lo && r < hi ? 0 : 10);
          if (d < bestD) { bestD = d; bestF = c; }
        }
        if (bestF > 0) { f = bestF; fing.set(n.id, f); }
      }
      used.add(f);
      held.push({ id: n.id, midi: n.midi, end: n.start + Math.max(0.05, n.dur ?? 0.25) });
    }
  }
  return fing;
}

/** Fingering for a whole piece: staff 1 = right hand, staff 2 = left hand. */
export function pieceFingering(notes: Note[]): Map<number, number> {
  const m = assignFingering(notes.filter((n) => n.staff === 1), 'R');
  for (const [k, v] of assignFingering(notes.filter((n) => n.staff === 2), 'L')) m.set(k, v);
  return m;
}
