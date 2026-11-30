import type { Note, Piece, ValidationIssue } from './types';

/** Written duration per independent voice (simultaneous chord tones count once). */
export function voiceDuration(notes: Note[]): number {
  const end = new Map<string, number>();
  for (const n of notes) {
    const k = String(n.voice) + ':' + n.staff;
    end.set(k, Math.max(end.get(k) ?? 0, n.start + n.dur));
  }
  return Math.max(0, ...end.values());
}

export function validatePiece(p: Piece): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const add = (code: ValidationIssue['code'], message: string, measure?: number, noteId?: number) => issues.push({ code, message, measure, noteId, confidence: code === 'range' ? .75 : .55 });
  for (const m of p.measures) {
    const inBar = p.notes.filter((n) => n.measure === m.index);
    const voices = new Set(inBar.map((n) => n.voice + ':' + n.staff));
    for (const v of voices) {
      const ns = inBar.filter((n) => n.voice + ':' + n.staff === v);
      const first = Math.min(...ns.map((n) => n.start));
      const last = Math.max(...ns.map((n) => n.start + n.dur));
      const onset = new Map<string, number>();
      for (const n of ns) {
        const k = (n.start - first).toFixed(6);
        onset.set(k, Math.max(onset.get(k) ?? 0, n.dur));
      }
      const filled = [...onset.values()].reduce((a, b) => a + b, 0);
      const expected = m.length - (first - m.start);
      if (Math.abs(filled - expected) > 1e-3 || Math.abs(last - (m.start + m.length)) > 1e-3 && m.index !== p.measures.length - 1) {
        add('duration', `Bar ${m.number}, voice ${v}: ${filled.toFixed(3)} beats instead of ${expected.toFixed(3)}`, m.index);
      }
    }
  }
  for (const n of p.notes) {
    if (n.midi < 21 || n.midi > 108) add('range', `MIDI ${n.midi} is outside the 88-key piano range`, n.measure, n.id);
    if (!(n.dur > 0)) add('duration', 'Non-positive note duration', n.measure, n.id);
    for (const tie of n.tieIds ?? []) {
      const other = p.notes.find((x) => x.id === tie);
      if (!other || other.midi !== n.midi) add('tie', 'Tie does not connect the same pitch', n.measure, n.id);
      else if (Math.abs(other.start - (n.start + n.dur)) > 1e-3 && Math.abs(n.start - (other.start + other.dur)) > 1e-3) add('tie', 'Tied notes are not contiguous', n.measure, n.id);
    }
    if (n.accidental && n.spelling) {
      const alter = n.accidental === 'sharp' ? 1 : n.accidental === 'flat' ? -1 : 0;
      const sig = [...(p.keyChanges ?? [])].reverse().find((k) => k.beat <= n.start)?.fifths ?? p.keyFifths;
      const sharps = 'FCGDAEB', flats = 'BEADGCF';
      const keyAlter = sig > 0 && sharps.slice(0, sig).includes(n.spelling.step) ? 1 : sig < 0 && flats.slice(0, -sig).includes(n.spelling.step) ? -1 : 0;
      if (Math.abs(alter - keyAlter) > 1) add('accidental', `Suspicious ${n.accidental} against the key signature`, n.measure, n.id);
    }
  }
  return issues;
}

export function pieceConfidence(p: Piece): number {
  const bad = new Set([...(p.suspect ?? []), ...(p.validation ?? []).map((v) => v.measure)]);
  return p.measures.length ? Math.max(0, 1 - bad.size / p.measures.length) : 0;
}

export function transposePiece(p: Piece, semitones: number): Piece {
  if (!Number.isInteger(semitones) || Math.abs(semitones) > 24) throw new Error('Transposition must be an integer between -24 and 24 semitones.');
  return { ...p, keyFifths: Math.max(-7, Math.min(7, p.keyFifths + Math.round(semitones * 7 / 12))), notes: p.notes.map((n) => ({ ...n, midi: n.midi + semitones, grace: n.grace?.map((m) => m + semitones), upper: n.upper === undefined ? undefined : n.upper + semitones, lower: n.lower === undefined ? undefined : n.lower + semitones, spelling: undefined })) };
}

export interface RepeatJump { from: number; to: number; id: string }
/** Conservative written-repeat expansion; ambiguous jumps remain visible rather than guessed. */
export function unrollRepeats(p: Piece): Piece {
  const jumps = [...(p.repeats?.jumps ?? [])].sort((a, b) => a.from - b.from);
  if (!jumps.length) return p;
  const notes = [...p.notes], measures = p.measures.map((m) => ({ ...m }));
  let offset = 0, nextId = Math.max(-1, ...notes.map((n) => n.id)) + 1;
  for (const j of jumps) {
    const from = measures.findIndex((m) => m.start >= j.from - 1e-6);
    const to = measures.findIndex((m) => m.start >= j.to - 1e-6);
    if (from < 0 || to < 0 || from <= to) continue;
    const copy = measures.slice(to, from);
    if (!copy.length) continue;
    const length = copy[copy.length - 1].start + copy[copy.length - 1].length - copy[0].start;
    const insertAt = measures.findIndex((m) => m.start >= j.from - 1e-6);
    const at = measures[insertAt].start;
    const added = copy.map((m, i) => ({ ...m, index: insertAt + i, number: m.number + ' (repeat)', start: m.start - copy[0].start + at }));
    measures.splice(insertAt, 0, ...added);
    for (const n of p.notes.filter((n) => n.start >= copy[0].start && n.start < copy[copy.length - 1].start + copy[copy.length - 1].length)) {
      notes.push({ ...n, id: nextId++, start: n.start - copy[0].start + at, measure: insertAt + (n.measure - to), tieIds: undefined, slurIds: undefined });
    }
    offset += length;
    for (let i = insertAt + added.length; i < measures.length; i++) measures[i] = { ...measures[i], start: measures[i].start + offset };
  }
  measures.forEach((m, i) => { m.index = i; });
  notes.sort((a, b) => a.start - b.start || a.midi - b.midi);
  notes.forEach((n) => { n.measure = measures.findIndex((m) => n.start >= m.start && n.start < m.start + m.length); });
  return { ...p, notes, measures, repeats: undefined };
}

export function applyCorrection(p: Piece, measure: number, notes: Note[]): Piece {
  if (!p.measures[measure] || !notes.length && !confirmEmpty()) throw new Error('Choose an existing bar; a bar cannot be emptied by accident.');
  const ordered = notes.map((n, i) => ({ ...n, id: i, measure, staff: n.staff === 2 ? 2 : 1 as 1 | 2 }));
  const kept = p.notes.filter((n) => n.measure !== measure);
  const nextId = Math.max(-1, ...kept.map((n) => n.id)) + 1;
  ordered.forEach((n, i) => { n.id = nextId + i; });
  const out = { ...p, notes: [...kept, ...ordered].sort((a, b) => a.start - b.start || a.midi - b.midi), corrections: { ...(p.corrections ?? {}), [measure]: ordered } };
  const validation = validatePiece(out);
  return { ...out, validation, suspect: [...new Set(validation.map((v) => v.measure).filter((x): x is number => x !== undefined))] };
}
const confirmEmpty = () => false;
