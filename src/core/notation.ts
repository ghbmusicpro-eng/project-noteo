/**
 * Notation layer: turns the *sounding* notes of a Piece into *written* measures that follow
 * common-practice engraving rules (Gould, "Behind Bars"):
 *   - durations split at barlines and at the metric boundaries of the time signature, joined by ties;
 *   - rests generated in every gap and grouped by beat (whole-bar rest for an empty bar);
 *   - pitches spelled from the key (line of fifths) unless the source gave an explicit spelling;
 *   - accidentals shown only when needed, remembered for the rest of the bar (courtesy naturals);
 *   - simultaneous notes of different lengths separated into voices;
 *   - triplet values recognised and flagged.
 *
 * This layer never changes Piece.notes: evaluation, audio and the library keep using the sounding
 * notes. Every written note keeps the ids of the sounding notes it comes from, so the score view
 * can colour a tied note as one note to play.
 *
 * All arithmetic is done in integer UNITS (48 per quarter note), so triplets never drift.
 */
import type { Measure, Note, Piece, Staff } from './types';

export const UNITS_PER_QUARTER = 48;
const U = UNITS_PER_QUARTER;

const toUnits = (beats: number) => Math.round(beats * U);

export type Step = 'C' | 'D' | 'E' | 'F' | 'G' | 'A' | 'B';
export interface Spelling { step: Step; alter: number; octave: number }

export interface WrittenPitch {
  midi: number;
  spelling: Spelling;
  /** accidental to print, or undefined when the key signature / earlier accidental in the bar covers it */
  show?: 'sharp' | 'flat' | 'natural' | 'double-sharp' | 'double-flat';
  noteId: number;
}

export interface WrittenEvent {
  kind: 'note' | 'rest';
  measure: number;
  staff: Staff;
  /** staff the notes are drawn on when it differs from the voice's staff (cross-staff passage) */
  displayStaff?: Staff;
  /** 1 = upper voice (stems up when two voices), 2 = lower voice */
  voice: number;
  /** position from the start of the bar, in units */
  offset: number;
  /** written duration in units (the real duration of the tuplet note, e.g. 16 for a triplet eighth) */
  dur: number;
  /** notated value: 1 whole, 2 half, 4 quarter, 8 eighth, 16, 32, 64 */
  type: number;
  dots: number;
  tuplet?: { actual: 3; normal: 2 };
  /** pitches of a chord (empty for rests), lowest first */
  pitches: WrittenPitch[];
  tieStart?: boolean;
  tieStop?: boolean;
  /** rest filling a whole empty bar (drawn as a centred whole rest whatever the meter) */
  wholeBar?: boolean;
  /** value could not be expressed in standard notation (sub-grid leftover) */
  irregular?: boolean;
}

export interface WrittenMeasure {
  index: number;
  number: string;
  timeSig: [number, number];
  keyFifths: number;
  length: number; // units
  /** clef of each staff in this bar, as sign + line: G2 treble, F4 bass, C3 alto, C4 tenor, C1 soprano, F3 baritone */
  clefs: [string, string];
  events: WrittenEvent[];
}

const VALID_CLEF = /^(G[12]|F[345]|C[1-5])$/;

/**
 * Clef of each staff, bar by bar.
 *  - The source's clefs win (MusicXML/OMR: Note.clef marks a clef printed in that bar), so alto,
 *    tenor (cello, bassoon, trombone) and other C clefs come through.
 *  - Without source clefs (MIDI), the clef follows the register with hysteresis: the lower staff
 *    switches to treble only when its notes stay high for at least two bars (and back to bass when
 *    they come down), the upper staff likewise switches to bass for low passages. This avoids
 *    a forest of ledger lines without flip-flopping on every bar.
 */
export function computeClefs(piece: Piece): [string, string][] {
  const bars = piece.measures.length;
  const out: [string, string][] = [];
  const byBar: Note[][] = piece.measures.map(() => []);
  for (const n of piece.notes) if (byBar[n.measure]) byBar[n.measure].push(n);
  const hasSource = piece.notes.some((n) => n.clef && VALID_CLEF.test(n.clef));
  if (hasSource) {
    let cur: [string, string] = ['G2', 'F4'];
    for (let b = 0; b < bars; b++) {
      for (const s of [1, 2] as const) {
        const c = byBar[b].filter((n) => n.staff === s).map((n) => n.clef).find((x) => x && VALID_CLEF.test(x));
        if (c) cur = s === 1 ? [c, cur[1]] : [cur[0], c];
      }
      out.push([...cur] as [string, string]);
    }
    return out;
  }
  // register-based choice
  const mean = (b: number, s: Staff) => {
    const ns = byBar[b]?.filter((n) => n.staff === s) ?? [];
    return ns.length ? ns.reduce((a, n) => a + n.midi, 0) / ns.length : NaN;
  };
  const wantTreble = (b: number, s: Staff, cur: string) => {
    const m = mean(b, s);
    if (Number.isNaN(m)) return cur === 'G2';
    return cur === 'G2' ? m >= 55 : m >= 64; // hysteresis: G3 down to leave treble, E4 up to enter it
  };
  const cur: [string, string] = ['G2', 'F4'];
  // initial clefs from the first bars with notes
  for (const s of [1, 2] as Staff[]) {
    const first = [0, 1, 2].map((b) => mean(b, s)).find((x) => !Number.isNaN(x));
    if (first !== undefined) cur[s - 1] = s === 1 ? (first < 55 ? 'F4' : 'G2') : (first >= 64 ? 'G2' : 'F4');
  }
  for (let b = 0; b < bars; b++) {
    for (const s of [1, 2] as Staff[]) {
      const now = cur[s - 1];
      const t1 = wantTreble(b, s, now), t2 = b + 1 < bars ? wantTreble(b + 1, s, now) : t1;
      // change only when this bar and the next agree
      if (t1 && t2 && now !== 'G2') cur[s - 1] = 'G2';
      else if (!t1 && !t2 && now === 'G2') cur[s - 1] = 'F4';
    }
    out.push([...cur] as [string, string]);
  }
  return out;
}

export interface WrittenScore {
  measures: WrittenMeasure[];
}

// ---------------------------------------------------------------- pitch spelling

const STEPS: Step[] = ['F', 'C', 'G', 'D', 'A', 'E', 'B']; // line of fifths, index 0 = F (position -1)
const STEP_PC: Record<Step, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const STEP_INDEX: Record<Step, number> = { C: 0, D: 1, E: 2, F: 3, G: 4, A: 5, B: 6 };

/** Spelling of a line-of-fifths position (0 = C, 1 = G, -1 = F, 7 = C#, -7 = Cb). */
function fromFifthsPos(q: number): { step: Step; alter: number } {
  const i = q + 1; // F = 0
  const step = STEPS[((i % 7) + 7) % 7];
  const alter = Math.floor(i / 7);
  return { step, alter };
}

/** Positions on the line of fifths whose pitch class is pc, in a sensible window. */
function candidates(pc: number): number[] {
  const out: number[] = [];
  for (let q = -15; q <= 19; q++) if ((((q * 7) % 12) + 12) % 12 === pc) out.push(q);
  return out;
}

const octaveOf = (midi: number, step: Step, alter: number) => Math.floor((midi - alter - STEP_PC[step]) / 12) - 1;

/**
 * Spells a MIDI pitch for a key. The key's notes sit in a window of the line of fifths centred a little
 * above the tonic (major: fifths+2; minor: fifths+3, which favours the raised leading tone). Among the
 * spellings of the pitch class we take the closest to that centre; on a tie (an augmented-fourth away,
 * the typical chromatic note) the melodic direction decides: rising -> sharp, falling -> flat.
 */
export function spellPitch(midi: number, fifths: number, mode: 'major' | 'minor' = 'major', direction = 0): Spelling {
  const pc = ((midi % 12) + 12) % 12;
  const centre = fifths + (mode === 'minor' ? 3 : 2);
  let best = 0, bestCost = Infinity;
  for (const q of candidates(pc)) {
    let cost = Math.abs(q - centre);
    // chromatic notes: sharpen going up, flatten going down
    if (direction > 0) cost -= q > centre ? 0.25 : 0;
    if (direction < 0) cost -= q < centre ? 0.25 : 0;
    // avoid double accidentals unless the key already is far out
    const { alter } = fromFifthsPos(q);
    if (Math.abs(alter) >= 2) cost += 3;
    if (cost < bestCost) { bestCost = cost; best = q; }
  }
  const { step, alter } = fromFifthsPos(best);
  return { step, alter, octave: octaveOf(midi, step, alter) };
}

/** Alteration of each step implied by a key signature. */
function keyAlters(fifths: number): Record<Step, number> {
  const r: Record<Step, number> = { C: 0, D: 0, E: 0, F: 0, G: 0, A: 0, B: 0 };
  const sharps: Step[] = ['F', 'C', 'G', 'D', 'A', 'E', 'B'];
  const flats: Step[] = ['B', 'E', 'A', 'D', 'G', 'C', 'F'];
  for (let i = 0; i < Math.min(7, Math.abs(fifths)); i++) {
    if (fifths > 0) r[sharps[i]] = 1; else r[flats[i]] = -1;
  }
  return r;
}

const ACC_NAME: Record<number, WrittenPitch['show']> = { [-2]: 'double-flat', [-1]: 'flat', 0: 'natural', 1: 'sharp', 2: 'double-sharp' };

// ---------------------------------------------------------------- meter and durations

/**
 * Metric boundaries of a bar, coarsest level first. Each level is a list of offsets (units).
 * Level 0 = bar start, then half-bar (only for 4 beats of a simple meter), beat, half-beat, ...
 */
function beatLen(ts: [number, number]): number {
  const [n, d] = ts;
  const compound = d >= 8 && n % 3 === 0 && n > 3;
  return compound ? (3 * 4 * U) / d : (4 * U) / d;
}

function meterLevels(ts: [number, number], barLen: number): number[] {
  const [n, d] = ts;
  const compound = d >= 8 && n % 3 === 0 && n > 3;
  const beat = beatLen(ts);
  const steps: number[] = [barLen];
  if (!compound && n === 4) steps.push(barLen / 2);
  if (compound && n === 12) steps.push(barLen / 2);
  steps.push(beat);
  let s = compound ? beat / 3 : beat / 2;
  while (s >= U / 8 && Number.isInteger(s)) { steps.push(s); s /= 2; }
  return steps.filter((x, i, a) => Number.isInteger(x) && x > 0 && a.indexOf(x) === i);
}

/** Level of a boundary (0 = coarsest) or Infinity if the offset is not on any listed boundary. */
function levelOf(offset: number, steps: number[]): number {
  for (let i = 0; i < steps.length; i++) if (offset % steps[i] === 0) return i;
  return Infinity;
}

interface Value { type: number; dots: number; tuplet?: { actual: 3; normal: 2 } }

const BINARY: [number, Value][] = [];
for (const [type, base] of [[1, 4 * U], [2, 2 * U], [4, U], [8, U / 2], [16, U / 4], [32, U / 8]] as const) {
  BINARY.push([base, { type, dots: 0 }]);
  BINARY.push([base * 1.5, { type, dots: 1 }]);
  if (type <= 8) BINARY.push([base * 1.75, { type, dots: 2 }]);
}
const TRIPLET: [number, Value][] = [];
for (const [type, base] of [[2, 2 * U], [4, U], [8, U / 2], [16, U / 4]] as const) {
  const real = (base * 2) / 3;
  if (Number.isInteger(real)) TRIPLET.push([real, { type, dots: 0, tuplet: { actual: 3, normal: 2 } }]);
}

function valueOf(len: number): Value | undefined {
  for (const [l, v] of BINARY) if (l === len) return v;
  for (const [l, v] of TRIPLET) if (l === len) return v;
  return undefined;
}

/**
 * Splits a span [start, start+len) of a bar into notatable values. A value may run across a metric
 * boundary only when it also starts on a boundary at least as strong (so the middle of a 4/4 bar and
 * every beat in the middle of a syncopation stay visible). Otherwise it is cut at the strongest
 * boundary inside it and each part is treated again.
 */
export function splitSpan(start: number, len: number, ts: [number, number], barLen: number, rest = false): { offset: number; len: number; value?: Value }[] {
  const steps = meterLevels(ts, barLen);
  const out: { offset: number; len: number; value?: Value }[] = [];
  const go = (s: number, l: number, depth: number) => {
    if (l <= 0) return;
    const v = valueOf(l);
    let strongest = Infinity, cut = -1;
    for (let i = 0; i < steps.length; i++) {
      const st = steps[i];
      const first = Math.floor(s / st) * st + st;
      if (first < s + l) { strongest = i; cut = first; break; }
    }
    const startLevel = levelOf(s, steps);
    // rests are stricter: they show every beat unless they start on a stronger boundary
    const crossingOk = cut < 0 || (rest ? startLevel < strongest : startLevel <= strongest);
    // dotted values must start on a beat; tuplet values must not cross a beat
    const tupletOk = !v?.tuplet || cut < 0 || steps[strongest] < beatLen(ts);
    // a triplet value only has to stay inside its beat (its start is off the binary grid by nature)
    if (v && (v.tuplet ? tupletOk : crossingOk)) { out.push({ offset: s, len: l, value: v }); return; }
    if (cut < 0 || depth > 12) {
      // no boundary to cut at: take the largest representable value from the front
      const fit = [...BINARY, ...TRIPLET].map(([x]) => x).filter((x) => x < l).sort((a, b) => b - a)[0];
      if (!fit || depth > 12) { out.push({ offset: s, len: l }); return; }
      go(s, fit, depth + 1); go(s + fit, l - fit, depth + 1); return;
    }
    go(s, cut - s, depth + 1);
    go(cut, s + l - cut, depth + 1);
  };
  go(start, len, 0);
  return out;
}

// ---------------------------------------------------------------- voices

interface Seg { start: number; end: number; notes: Note[] }

/**
 * Groups the notes of one staff into chords and spreads them over at most two voices: a chord goes to
 * voice 1 unless voice 1 is still sounding, notes that start together but end differently are split
 * (the longer, lower part to voice 2), and anything that still overlaps is shortened in its voice.
 */
function assignVoices(notes: Note[]): Map<number, Seg[]> {
  const byStart = new Map<number, Note[]>();
  for (const n of notes) {
    const s = toUnits(n.start);
    (byStart.get(s) ?? byStart.set(s, []).get(s)!).push(n);
  }
  const voices = new Map<number, Seg[]>([[1, []], [2, []]]);
  const endOf = (v: number) => { const a = voices.get(v)!; return a.length ? a[a.length - 1].end : -Infinity; };
  for (const s of [...byStart.keys()].sort((a, b) => a - b)) {
    const group = byStart.get(s)!;
    const byEnd = new Map<number, Note[]>();
    for (const n of group) {
      const e = s + Math.max(1, toUnits(n.dur));
      (byEnd.get(e) ?? byEnd.set(e, []).get(e)!).push(n);
    }
    // highest chord first so the melody lands in voice 1
    const chords = [...byEnd.entries()].map(([end, ns]) => ({ end, ns, top: Math.max(...ns.map((n) => n.midi)) })).sort((a, b) => b.top - a.top);
    for (const c of chords) {
      let v = endOf(1) <= s ? 1 : endOf(2) <= s ? 2 : 0;
      if (v === 0) {
        // both busy: cut the voice that ends first and reuse it
        v = endOf(1) <= endOf(2) ? 1 : 2;
        const last = voices.get(v)!.at(-1)!;
        last.end = s;
        if (last.end <= last.start) voices.get(v)!.pop();
      }
      const same = voices.get(v)!.at(-1);
      if (same && same.start === s && same.end === c.end) same.notes.push(...c.ns);
      else voices.get(v)!.push({ start: s, end: c.end, notes: [...c.ns] });
    }
  }
  return voices;
}

// ---------------------------------------------------------------- main entry

/** Key in force at a beat, from keyChanges (falls back to the piece key). */
function keyAt(piece: Piece, beat: number): { fifths: number; mode: 'major' | 'minor' } {
  let k = { fifths: piece.keyFifths, mode: piece.mode };
  for (const c of piece.keyChanges ?? []) if (c.beat <= beat + 1e-6) k = { fifths: c.fifths, mode: c.mode === 'minor' || c.mode === 'aeolian' ? 'minor' : 'major' };
  return k;
}

function noteSpelling(n: Note, fifths: number, mode: 'major' | 'minor', prevMidi: number | undefined): Spelling {
  const s = n.spelling;
  if (s && STEP_PC[s.step as Step] !== undefined) {
    const step = s.step as Step;
    // trust the source spelling only when it really is this pitch
    if ((STEP_PC[step] + s.alter + (s.octave + 1) * 12) === n.midi) return { step, alter: s.alter, octave: s.octave };
  }
  return spellPitch(n.midi, fifths, mode, prevMidi === undefined ? 0 : Math.sign(n.midi - prevMidi));
}

export function notate(piece: Piece): WrittenScore {
  const clefs = computeClefs(piece);
  const measures: WrittenMeasure[] = piece.measures.map((m: Measure, i) => ({
    index: m.index, number: m.number, timeSig: m.timeSig, keyFifths: keyAt(piece, m.start).fifths, length: toUnits(m.length), clefs: clefs[i] ?? ['G2', 'F4'], events: [],
  }));
  if (!measures.length) return { measures };
  const barStarts = piece.measures.map((m) => toUnits(m.start));
  const barOf = (u: number) => {
    let lo = 0, hi = barStarts.length - 1;
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (barStarts[mid] <= u) lo = mid; else hi = mid - 1; }
    return lo;
  };

  // spell every note once, in time order per staff, so melodic direction is known
  const spelled = new Map<number, Spelling>();
  for (const staff of [1, 2] as Staff[]) {
    let prev: number | undefined;
    for (const n of piece.notes.filter((x) => x.staff === staff).sort((a, b) => a.start - b.start || b.midi - a.midi)) {
      const k = keyAt(piece, n.start);
      spelled.set(n.id, noteSpelling(n, k.fifths, k.mode, prev));
      prev = n.midi;
    }
  }

  // Cross-staff voices: in a file, a voice belongs to the part and may move between staves within a bar
  // (arpeggios). Its notes stay in ONE stream on the voice's home staff, each drawn on its own staff, so
  // the engraver can beam across the staves instead of breaking the figure up with rests.
  const homeOf = crossStaffHomes(piece);
  const streamStaff = (n: Note): Staff => homeOf.get(n.id) ?? n.staff;
  for (const staff of [1, 2] as Staff[]) {
    const voices = assignVoices(piece.notes.filter((n) => streamStaff(n) === staff));
    const used = [...voices.entries()].filter(([, segs]) => segs.length);
    const voiceList = used.length ? used : [[1, []] as [number, Seg[]]];
    for (const [voice, segs] of voiceList) {
      // per bar: cut segments at barlines, fill gaps with rests
      const perBar: { offset: number; len: number; seg?: Seg; tieStop: boolean; tieStart: boolean }[][] = measures.map(() => []);
      for (const seg of segs) {
        let s = seg.start;
        while (s < seg.end) {
          const bi = barOf(s);
          const barEnd = barStarts[bi] + measures[bi].length;
          const e = Math.min(seg.end, bi === measures.length - 1 ? seg.end : barEnd);
          perBar[bi].push({ offset: s - barStarts[bi], len: e - s, seg, tieStop: s > seg.start, tieStart: e < seg.end });
          if (e <= s) break;
          s = e;
        }
      }
      perBar.forEach((items, bi) => {
        const bar = measures[bi];
        // a second voice only gets rests where it has notes in this bar
        if (voice === 2 && !items.length) return;
        items.sort((a, b) => a.offset - b.offset);
        const filled: typeof items = [];
        let cursor = 0;
        for (const it of items) {
          if (it.offset > cursor) filled.push({ offset: cursor, len: it.offset - cursor, tieStop: false, tieStart: false });
          filled.push(it);
          cursor = Math.max(cursor, it.offset + it.len);
        }
        if (cursor < bar.length) filled.push({ offset: cursor, len: bar.length - cursor, tieStop: false, tieStart: false });
        if (filled.length === 1 && !filled[0].seg) {
          bar.events.push({ kind: 'rest', measure: bi, staff, voice, offset: 0, dur: bar.length, type: 1, dots: 0, pitches: [], wholeBar: true });
          return;
        }
        for (const it of filled) {
          const parts = splitSpan(it.offset, it.len, bar.timeSig, bar.length, !it.seg);
          parts.forEach((p, pi) => {
            const v = p.value ?? { type: 4, dots: 0 };
            const ev: WrittenEvent = { kind: it.seg ? 'note' : 'rest', measure: bi, staff, voice, offset: p.offset, dur: p.len, type: v.type, dots: v.dots, pitches: [] };
            if (v.tuplet) ev.tuplet = v.tuplet;
            if (!p.value) ev.irregular = true;
            if (it.seg) {
              ev.pitches = it.seg.notes.map((n) => ({ midi: n.midi, spelling: spelled.get(n.id)!, noteId: n.id })).sort((a, b) => a.midi - b.midi);
              // drawn on the other staff when most of the chord sits there
              const away = it.seg.notes.filter((n) => n.staff !== staff).length;
              if (away * 2 > it.seg.notes.length) ev.displayStaff = staff === 1 ? 2 : 1;
              if (it.tieStop || pi > 0) ev.tieStop = true;
              if (it.tieStart || pi < parts.length - 1) ev.tieStart = true;
            }
            bar.events.push(ev);
          });
        }
      });
    }
  }

  // accidentals: per bar and staff, remember what has been altered (same step and octave)
  for (const bar of measures) {
    bar.events.sort((a, b) => a.offset - b.offset || a.staff - b.staff || a.voice - b.voice);
    const key = keyAlters(bar.keyFifths);
    for (const staff of [1, 2]) {
      const state = new Map<string, number>();
      for (const ev of bar.events) {
        if ((ev.displayStaff ?? ev.staff) !== staff || ev.kind !== 'note') continue;
        for (const p of ev.pitches) {
          const id = p.spelling.step + p.spelling.octave;
          const current = state.has(id) ? state.get(id)! : key[p.spelling.step];
          // a tied continuation keeps the accidental of its first note without printing it
          if (!ev.tieStop && p.spelling.alter !== current) p.show = ACC_NAME[p.spelling.alter];
          state.set(id, p.spelling.alter);
        }
      }
    }
  }
  return { measures };
}

/**
 * Home staff of every note whose voice crosses staves within a bar (files only: a MIDI "voice" is a track).
 * The home staff follows the usual voice numbering (1-4 upper staff, 5-8 lower staff), else the staff
 * holding most of the voice's notes in that bar. Notes not listed stay on their own staff.
 */
export function crossStaffHomes(piece: Piece): Map<number, Staff> {
  const out = new Map<number, Staff>();
  if (piece.source === 'midi') return out;
  const groups = new Map<string, Note[]>();
  for (const n of piece.notes) {
    const k = `${n.measure}:${n.voice}`;
    (groups.get(k) ?? groups.set(k, []).get(k)!).push(n);
  }
  for (const ns of groups.values()) {
    const up = ns.filter((n) => n.staff === 1).length, down = ns.length - up;
    if (!up || !down) continue;
    const v = ns[0].voice % 10;
    const home: Staff = v >= 1 && v <= 4 ? 1 : v >= 5 && v <= 8 ? 2 : up >= down ? 1 : 2;
    for (const n of ns) if (n.staff !== home) out.set(n.id, home);
  }
  return out;
}

/** Staff position helper for renderers: diatonic number (C4 = 28). */
export const diatonicIndex = (s: Spelling) => s.octave * 7 + STEP_INDEX[s.step];
