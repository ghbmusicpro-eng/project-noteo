/** Core data model. Time is expressed in quarter-note beats; pitch as MIDI numbers. */

export type Staff = 1 | 2; // 1 = right hand / treble, 2 = left hand / bass
export type Mode = 'major' | 'minor';
export type Lang = 'en' | 'fr' | 'es';

export interface Note {
  id: number;
  midi: number;
  /** start position in quarter-note beats from the beginning of the piece */
  start: number;
  /** duration in quarter-note beats */
  dur: number;
  staff: Staff;
  voice: number;
  /** zero-based measure index */
  measure: number;
  /** playback loudness 0..1 from dynamics (pp..ff) and accents */
  vel?: number;
  /** shortened playback for staccato marks */
  stac?: boolean;
  /** fraction of the written duration that sounds (staccatissimo .25, staccato .5, portato .75, legato/tenuto 1, fermata longer) */
  len?: number;
  /** ornaments for playback only (see core/ornaments.ts) */
  trill?: boolean;
  turn?: boolean;
  upper?: number;
  lower?: number;
  grace?: number[];
  inv?: boolean;
  mord?: 1 | -1;
  trem?: number;
  arp?: boolean;
  /** printed marks for the score view: accent, stac, stacc2 (staccatissimo), tenuto, marcato, fermata */
  art?: string[];
  spelling?: { step: string; alter: number; octave: number };
  accidental?: 'sharp' | 'flat' | 'natural';
  tieIds?: number[];
  slurIds?: number[];
  tuplet?: { actual: number; normal: number; id: string };
  fingering?: number;
  clef?: string;
  ottava?: 8 | -8;
}

export interface Measure {
  index: number;
  /** printed measure number (may be "0" for pickups) */
  number: string;
  start: number;
  length: number;
  timeSig: [number, number];
}

export interface ScoreMark { beat: number; kind: 'dyn' | 'text' | 'wedge'; text?: string; end?: number; cres?: boolean }
export interface KeyChange { beat: number; fifths: number; mode: Mode | 'dorian' | 'phrygian' | 'lydian' | 'mixolydian' | 'aeolian' | 'locrian'; confidence: number }
export interface TimeChange { beat: number; signature: [number, number]; pickup?: boolean }
export interface Rest { id: number; start: number; dur: number; staff: Staff; voice: number; measure: number }
export interface ValidationIssue { code: 'duration' | 'accidental' | 'range' | 'tie' | 'structure'; message: string; measure?: number; noteId?: number; confidence: number }

/** Bumped when the stored Piece shape changes; older saved imports are migrated by migratePiece. */
export const SCHEMA_VERSION = 3;

export interface Piece {
  /** shape version of this object (absent = version 1, before this field existed) */
  schemaVersion?: number;
  id: string;
  title: string;
  composer: string;
  source: 'midi' | 'musicxml' | 'builtin';
  notes: Note[];
  measures: Measure[];
  /** default tempo in quarter notes per minute */
  bpm: number;
  /** key signature as number of sharps (positive) or flats (negative) */
  keyFifths: number;
  mode: Mode;
  timeSig: [number, number];
  /** original MusicXML text, when available (used by the score view) */
  musicXml?: string;
  /** sustain-pedal ranges in quarter-note beats */
  pedals?: { start: number; end: number }[];
  /** printed directions for the score view (dynamics, hairpins, words such as rit. / dolce) */
  marks?: ScoreMark[];
  /** indices of measures whose written durations do not add up to the time signature (usually a recognition error) */
  suspect?: number[];
  /** tempo curve from rit./rall./accel./a tempo: speed multiplier at each beat (linear in between) */
  tempoMap?: { beat: number; mult: number }[];
  license?: string;
  arranger?: string;
  keyChanges?: KeyChange[];
  timeChanges?: TimeChange[];
  absoluteTempo?: { beat: number; bpm: number; words?: string }[];
  rests?: Rest[];
  repeats?: { jumps: { from: number; to: number; id: string }[] };
  validation?: ValidationIssue[];
  confidence?: number;
  sourcePdf?: string;
  corrections?: Record<number, Note[]>;
  measureSources?: Record<number, { page: number; x: number; y: number; width: number; height: number }>;
}

export interface PlayedEvent {
  midi: number;
  /** milliseconds on any monotonic clock (same clock as the evaluator's t0) */
  time: number;
  velocity?: number;
}

export interface Chunk {
  id: string;
  startBeat: number;
  endBeat: number;
  firstMeasure: number;
  lastMeasure: number;
  label: string;
}

export const pieceDurationBeats = (p: Piece): number => {
  const last = p.measures[p.measures.length - 1];
  return last ? last.start + last.length : 0;
};

/**
 * Brings a saved Piece (e.g. from localStorage) up to SCHEMA_VERSION. Returns null when the object is
 * too broken to use, so a bad entry cannot crash the app. Never mutates the input.
 */
export function migratePiece(x: unknown): Piece | null {
  const p = x as Piece;
  if (!p || typeof p !== 'object' || typeof p.id !== 'string' || !Array.isArray(p.notes) || !Array.isArray(p.measures) || !p.measures.length) return null;
  const notes = p.notes.filter((n) => n && Number.isFinite(n.midi) && Number.isFinite(n.start) && Number.isFinite(n.dur) && n.dur > 0 && (n.staff === 1 || n.staff === 2));
  notes.sort((a, b) => a.start - b.start || a.midi - b.midi);
  // keep the version it was built with: App.upgradeImports rebuilds older ones from their original file
  const out: Piece = { ...p, notes, schemaVersion: p.schemaVersion ?? 1 };
  // v1 -> v2: piece-level key/time are the initial ones; make sure change lists exist
  if (!out.keyChanges?.length) out.keyChanges = [{ beat: 0, fifths: out.keyFifths ?? 0, mode: out.mode ?? 'major', confidence: 0.5 }];
  if (!out.timeChanges?.length) out.timeChanges = [{ beat: 0, signature: out.timeSig ?? [4, 4] }];
  return out;
}

/** Turns ordered pedal events (down/up/change) into ranges. */
export function pedalRanges(events: { beat: number; type: 'down' | 'up' | 'change' }[], endBeat: number): { start: number; end: number }[] {
  const out: { start: number; end: number }[] = [];
  let open: number | null = null;
  const seen = new Set<string>();
  for (const e of [...events].sort((a, b) => a.beat - b.beat)) {
    const key = e.type + ':' + e.beat.toFixed(3);
    if (seen.has(key)) continue;
    seen.add(key);
    if (e.type === 'down') { if (open === null) open = e.beat; }
    else if (e.type === 'up') { if (open !== null) { if (e.beat > open) out.push({ start: open, end: e.beat }); open = null; } }
    else { if (open !== null && e.beat > open) out.push({ start: open, end: e.beat }); open = e.beat; }
  }
  if (open !== null && endBeat > open) out.push({ start: open, end: endBeat });
  return out;
}
