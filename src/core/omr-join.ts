/**
 * Joins the pieces recognised from runs of PDF pages into one Piece (Audiveris exports each run of
 * readable pages separately when some pages fail). Later parts are shifted in time and bar index,
 * ids are renumbered, and every gap left by skipped pages is marked on the score and in validation.
 */
import { SCHEMA_VERSION, pieceDurationBeats, type Note, type Piece, type ValidationIssue } from './types';

export interface OmrPart { piece: Piece; sheets: [number, number] }

export function joinOmrParts(parts: OmrPart[], skipped: number[] = []): Piece {
  if (!parts.length) throw new Error('No recognised pages to join.');
  const sorted = [...parts].sort((a, b) => a.sheets[0] - b.sheets[0]);
  const first = sorted[0].piece;
  const out: Piece = {
    ...first, schemaVersion: SCHEMA_VERSION, musicXml: undefined, notes: [], measures: [], rests: [], marks: [], pedals: [],
    keyChanges: [], timeChanges: [], absoluteTempo: [], tempoMap: [], suspect: [], validation: [],
  };
  let beat = 0, bar = 0, nextId = 0, nextRest = 0, prevLast = 0;
  for (const { piece, sheets } of sorted) {
    const missing = skipped.filter((p) => p > prevLast && p < sheets[0]);
    if (missing.length && out.measures.length) {
      const label = missing.length === 1 ? `page ${missing[0]}` : `pages ${missing.join(', ')}`;
      out.marks!.push({ beat, kind: 'text', text: `⚠ ${label} missing` });
      out.validation!.push({ code: 'structure', message: `PDF ${label} could not be read and is missing before bar ${bar + 1}.`, measure: bar, confidence: 1 });
    }
    prevLast = sheets[1];
    const ids = new Map<number, number>();
    for (const n of piece.notes) ids.set(n.id, nextId++);
    const remap = (xs?: number[]) => xs?.map((x) => ids.get(x)).filter((x): x is number => x !== undefined);
    for (const n of piece.notes) {
      const m: Note = { ...n, id: ids.get(n.id)!, start: n.start + beat, measure: n.measure + bar };
      if (n.tieIds) m.tieIds = remap(n.tieIds);
      if (n.slurIds) m.slurIds = remap(n.slurIds);
      out.notes.push(m);
    }
    for (const m of piece.measures) out.measures.push({ ...m, index: m.index + bar, start: m.start + beat });
    for (const r of piece.rests ?? []) out.rests!.push({ ...r, id: nextRest++, start: r.start + beat, measure: r.measure + bar });
    for (const x of piece.marks ?? []) out.marks!.push({ ...x, beat: x.beat + beat, end: x.end === undefined ? undefined : x.end + beat });
    for (const x of piece.pedals ?? []) out.pedals!.push({ start: x.start + beat, end: x.end + beat });
    for (const x of piece.keyChanges ?? []) out.keyChanges!.push({ ...x, beat: x.beat + beat });
    for (const x of piece.timeChanges ?? []) out.timeChanges!.push({ ...x, beat: x.beat + beat });
    for (const x of piece.absoluteTempo ?? []) out.absoluteTempo!.push({ ...x, beat: x.beat + beat });
    for (const x of piece.tempoMap ?? []) out.tempoMap!.push({ ...x, beat: x.beat + beat });
    for (const s of piece.suspect ?? []) out.suspect!.push(s + bar);
    for (const v of piece.validation ?? []) out.validation!.push({ ...v, measure: v.measure === undefined ? undefined : v.measure + bar, noteId: v.noteId === undefined ? undefined : ids.get(v.noteId) });
    beat += pieceDurationBeats(piece);
    bar += piece.measures.length;
  }
  // bar numbers run on across parts (each Audiveris export restarts at 1); a pickup keeps its "0"
  const pickup = out.measures[0]?.number === '0' ? 1 : 0;
  out.measures.forEach((m, i) => { m.number = i === 0 && pickup ? '0' : String(i + 1 - pickup); });
  out.notes.sort((a, b) => a.start - b.start || a.midi - b.midi);
  out.keyChanges = dedupe(out.keyChanges!, (k) => `${k.fifths}:${k.mode}`);
  out.timeChanges = dedupe(out.timeChanges!, (t) => t.signature.join('/'));
  for (const k of ['rests', 'marks', 'pedals', 'absoluteTempo', 'tempoMap', 'suspect', 'validation'] as const) {
    if (!(out[k] as unknown[]).length) delete out[k];
  }
  const issues = (out.validation ?? []).filter((v: ValidationIssue) => v.code !== 'structure').length + (out.suspect?.length ?? 0);
  out.confidence = Math.max(0, 1 - issues / Math.max(1, out.measures.length));
  return out;
}

/** Drops a change that only repeats the one before it (each part restates its key and meter). */
function dedupe<T extends { beat: number }>(xs: T[], sig: (x: T) => string): T[] {
  const r: T[] = [];
  for (const x of xs.sort((a, b) => a.beat - b.beat)) if (!r.length || sig(r[r.length - 1]) !== sig(x)) r.push(x);
  return r;
}
