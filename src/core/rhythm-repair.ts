/**
 * Rhythm repair for recognised scores (OMR). When a bar's written durations do not add up to the time
 * signature, the usual causes are a missed beam (eighths read for sixteenths: the voice is twice too
 * long), a missed tuplet (1.5x too long) or a missed dot / duration (too short, so the notes "rush").
 * For each faulty voice of a suspect bar we rescale its onsets and durations so it fills the bar
 * exactly, snap them to a fine grid, set the bar back to its nominal length and move everything after
 * it accordingly. Voices that already fit are left alone. Each change is recorded in validation.
 */
import type { Note, Piece, Rest, ValidationIssue } from './types';

const GRID = 24; // per quarter: 32nds (3), sixteenth triplets (4), eighth triplets (8)
const EPS = 1e-3;
const snap = (x: number) => Math.round(x * GRID) / GRID;

interface Item { kind: 'note' | 'rest'; ref: Note | Rest; rel: number; dur: number; tiedOut: boolean }

export interface RepairResult { piece: Piece; repaired: number[] }

export function repairRhythm(p: Piece): RepairResult {
  const suspects = new Set(p.suspect ?? []);
  if (!suspects.size) return { piece: p, repaired: [] };
  const oldStart = p.measures.map((m) => m.start);
  const oldLen = p.measures.map((m) => m.length);
  const newLen = [...oldLen];
  const nominal = p.measures.map((m) => (m.timeSig[0] * 4) / m.timeSig[1]);
  // new relative positions of the items we rescale
  const moved = new Map<Note | Rest, { rel: number; dur: number }>();
  const repaired: number[] = [];
  const issues: ValidationIssue[] = [];

  const notesBy = p.measures.map(() => [] as Note[]);
  for (const n of p.notes) notesBy[n.measure]?.push(n);
  const restsBy = p.measures.map(() => [] as Rest[]);
  for (const r of p.rests ?? []) restsBy[r.measure]?.push(r);

  for (const i of [...suspects].sort((a, b) => a - b)) {
    const m = p.measures[i];
    if (!m) continue;
    const N = nominal[i];
    const streams = new Map<string, Item[]>();
    const add = (key: string, it: Item) => (streams.get(key) ?? streams.set(key, []).get(key)!).push(it);
    for (const n of notesBy[i]) {
      const rel = n.start - m.start;
      // a tie merged into this note may run past the bar: its in-bar length is unknown
      add(`${n.staff}:${n.voice}`, { kind: 'note', ref: n, rel, dur: n.dur, tiedOut: !!n.tieIds && rel + n.dur > oldLen[i] + EPS });
    }
    for (const r of restsBy[i]) add(`${r.staff}:${r.voice}`, { kind: 'rest', ref: r, rel: r.start - m.start, dur: r.dur, tiedOut: false });
    let changed = false, factor = 1;
    for (const items of streams.values()) {
      items.sort((a, b) => a.rel - b.rel);
      const onsets = [...new Set(items.map((x) => +x.rel.toFixed(4)))];
      const last = items.filter((x) => Math.abs(x.rel - onsets[onsets.length - 1]) < EPS);
      let end: number;
      if (last.some((x) => x.tiedOut)) {
        // estimate the tied note's in-bar part from the spacing before it
        const gap = onsets.length > 1 ? onsets[onsets.length - 1] - onsets[onsets.length - 2] : N - onsets[0];
        end = onsets[onsets.length - 1] + Math.max(gap, 1 / GRID);
        if (end <= N + EPS) continue; // cannot tell it is wrong
      } else end = Math.max(...items.map((x) => x.rel + x.dur));
      const contiguous = onsets[0] < EPS && items.every((x) => items.some((y) => Math.abs(y.rel + y.dur - x.rel) < EPS) || x.rel < EPS);
      const over = end > N + EPS;
      const under = end < N - EPS && contiguous && end >= N * 0.5;
      if (!over && !under) continue;
      const f = N / end;
      for (const x of items) {
        const rel = snap(x.rel * f);
        const dur = x.tiedOut ? x.dur - (oldLen[i] - x.rel) + (N - rel) : Math.max(1 / GRID, snap(x.dur * f));
        moved.set(x.ref, { rel, dur });
      }
      changed = true;
      factor = f;
    }
    if (changed) {
      // the bar goes back to its nominal length only if nothing left in it runs past that length
      const fits = [...streams.values()].flat().every((x) => {
        const mv = moved.get(x.ref);
        return x.tiedOut || (mv ? mv.rel : x.rel) < N - EPS;
      });
      if (fits) newLen[i] = N;
      repaired.push(i);
      issues.push({ code: 'duration', message: `Bar ${m.number}: rhythm adjusted (×${factor.toFixed(2)}) to fit ${m.timeSig[0]}/${m.timeSig[1]}.`, measure: i, confidence: 0.5 });
    }
  }
  if (!repaired.length && newLen.every((l, i) => l === oldLen[i])) return { piece: p, repaired: [] };

  // rebuild the time line
  const newStart: number[] = [];
  newLen.reduce((acc, l, i) => { newStart[i] = acc; return acc + l; }, 0);
  const barAt = (t: number) => {
    let lo = 0, hi = oldStart.length - 1;
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (oldStart[mid] <= t + EPS) lo = mid; else hi = mid - 1; }
    return lo;
  };
  const mapT = (t: number) => {
    const j = barAt(t);
    const rel = t - oldStart[j];
    return newStart[j] + (oldLen[j] > newLen[j] ? rel * (newLen[j] / oldLen[j]) : rel);
  };
  const notes = p.notes.map((n) => {
    const mv = moved.get(n);
    if (mv) return { ...n, start: newStart[n.measure] + mv.rel, dur: mv.dur };
    return { ...n, start: newStart[n.measure] + (n.start - oldStart[n.measure]) };
  }).sort((a, b) => a.start - b.start || a.midi - b.midi);
  const rests = p.rests?.map((r) => {
    const mv = moved.get(r);
    return mv ? { ...r, start: newStart[r.measure] + mv.rel, dur: mv.dur } : { ...r, start: newStart[r.measure] + (r.start - oldStart[r.measure]) };
  });
  const out: Piece = {
    ...p,
    notes,
    rests,
    measures: p.measures.map((m, i) => ({ ...m, start: newStart[i], length: newLen[i] })),
    marks: p.marks?.map((x) => ({ ...x, beat: mapT(x.beat), end: x.end === undefined ? undefined : mapT(x.end) })),
    pedals: p.pedals?.map((x) => ({ start: mapT(x.start), end: mapT(x.end) })),
    keyChanges: p.keyChanges?.map((x) => ({ ...x, beat: mapT(x.beat) })),
    timeChanges: p.timeChanges?.map((x) => ({ ...x, beat: mapT(x.beat) })),
    absoluteTempo: p.absoluteTempo?.map((x) => ({ ...x, beat: mapT(x.beat) })),
    tempoMap: p.tempoMap?.map((x) => ({ ...x, beat: mapT(x.beat) })),
    suspect: (p.suspect ?? []).filter((s) => !repaired.includes(s)),
    validation: [...(p.validation ?? []).filter((v) => !(v.code === 'duration' && v.measure !== undefined && repaired.includes(v.measure))), ...issues],
  };
  if (!out.suspect!.length) delete out.suspect;
  return { piece: out, repaired };
}
