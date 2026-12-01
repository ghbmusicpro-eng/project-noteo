import { describe, expect, it } from 'vitest';
import { Midi } from '@tonejs/midi';
import { parseMidi } from '../src/core/midi-import';
import { parseMusicXml } from '../src/core/musicxml-import';
import { migratePiece, SCHEMA_VERSION, type Note, type Piece } from '../src/core/types';
import { notate, spellPitch, splitSpan, UNITS_PER_QUARTER as U } from '../src/core/notation';
import { writtenToMusicXml } from '../src/core/notation-musicxml';

const piece = (notes: Partial<Note>[], over: Partial<Piece> = {}): Piece => {
  const ts = over.timeSig ?? [4, 4];
  const len = (ts[0] * 4) / ts[1];
  const ns = notes.map((n, i) => ({ id: i, midi: 60, start: 0, dur: 1, staff: 1, voice: 0, measure: 0, ...n })) as Note[];
  const end = Math.max(len, ...ns.map((n) => n.start + n.dur));
  const count = Math.ceil(end / len - 1e-9);
  return {
    id: 't', title: 't', composer: '', source: 'midi', bpm: 100, keyFifths: 0, mode: 'major', timeSig: ts,
    measures: Array.from({ length: count }, (_, i) => ({ index: i, number: String(i + 1), start: i * len, length: len, timeSig: ts })),
    notes: ns, ...over,
  };
};
const label = (s: { step: string; alter: number }) => s.step + (s.alter > 0 ? '#'.repeat(s.alter) : 'b'.repeat(-s.alter));

describe('MIDI import fixes', () => {
  it('splits hands by continuity, not by a middle-C line (identity bug)', () => {
    const m = new Midi();
    const t = m.addTrack();
    // right-hand melody walks down below middle C over a low left-hand bass
    [64, 62, 60, 59, 57].forEach((midi, i) => {
      t.addNote({ midi, ticks: i * 480, durationTicks: 480 });
      t.addNote({ midi: 36, ticks: i * 480, durationTicks: 480 });
    });
    const p = parseMidi(m.toArray());
    expect(p.notes.find((n) => n.midi === 59)!.staff).toBe(1);
    expect(p.notes.find((n) => n.midi === 57)!.staff).toBe(1);
    expect(p.notes.filter((n) => n.midi === 36).every((n) => n.staff === 2)).toBe(true);
  });
  it('keeps key, time and tempo changes', () => {
    const m = new Midi();
    m.header.setTempo(100);
    m.header.tempos.push({ ticks: 1920, bpm: 80 });
    m.header.timeSignatures.push({ ticks: 0, timeSignature: [4, 4] }, { ticks: 1920, timeSignature: [3, 4] });
    m.header.update();
    const t = m.addTrack();
    for (let i = 0; i < 7; i++) t.addNote({ midi: 67, ticks: i * 480, durationTicks: 480 });
    // (@tonejs/midi drops key names when writing, so key changes are checked on the parsed object)
    const p = parseMidi(m.toArray());
    expect(p.keyChanges!.length).toBeGreaterThan(0);
    expect(p.keyChanges![0].beat).toBe(0);
    expect(p.timeChanges!.map((c) => c.signature)).toEqual([[4, 4], [3, 4]]);
    expect(p.absoluteTempo!.map((x) => x.bpm)).toEqual([100, 80]);
    expect(p.schemaVersion).toBe(SCHEMA_VERSION);
  });
});

describe('MusicXML import fixes', () => {
  it('uses the FIRST key signature for the piece and keeps modulations', () => {
    const xml = `<?xml version="1.0"?><score-partwise version="3.1"><part-list><score-part id="P1"><part-name>P</part-name></score-part></part-list><part id="P1">
<measure number="1"><attributes><divisions>1</divisions><key><fifths>-1</fifths><mode>major</mode></key><time><beats>4</beats><beat-type>4</beat-type></time></attributes>
<note><pitch><step>F</step><octave>4</octave></pitch><duration>4</duration></note></measure>
<measure number="2"><attributes><key><fifths>2</fifths><mode>major</mode></key></attributes>
<note><pitch><step>D</step><octave>4</octave></pitch><duration>4</duration></note></measure></part></score-partwise>`;
    const p = parseMusicXml(xml);
    expect(p.keyFifths).toBe(-1);
    expect(p.keyChanges!.map((k) => k.fifths)).toEqual([-1, 2]);
  });
});

describe('saved pieces migration', () => {
  it('upgrades v1 pieces and drops broken ones', () => {
    const v1 = piece([{ start: 1 }, { start: 0 }]);
    const up = migratePiece(v1)!;
    expect(up.schemaVersion).toBe(1); // marked old, so it gets rebuilt from its source
    expect(up.notes.map((n) => n.start)).toEqual([0, 1]);
    expect(up.keyChanges![0].fifths).toBe(0);
    expect(migratePiece({ id: 'x' })).toBeNull();
    expect(migratePiece(null)).toBeNull();
  });
});

describe('pitch spelling', () => {
  it('follows the key', () => {
    expect(label(spellPitch(66, 0))).toBe('F#');   // C major
    expect(label(spellPitch(70, 0))).toBe('Bb');
    expect(label(spellPitch(66, -6))).toBe('Gb');  // Gb major
    expect(label(spellPitch(68, 0, 'minor'))).toBe('G#'); // A minor leading tone
    expect(label(spellPitch(61, 7))).toBe('C#');   // C# major tonic
    expect(label(spellPitch(65, 6))).toBe('E#');   // F# major leading tone
  });
  it('uses melodic direction for the ambiguous chromatic note', () => {
    expect(label(spellPitch(68, 0, 'major', 1))).toBe('G#');
    expect(label(spellPitch(68, 0, 'major', -1))).toBe('Ab');
  });
  it('gets the octave right across the B/C line', () => {
    expect(spellPitch(60, 7).octave).toBe(3); // B#3 in C# major... (enharmonic of C4)
    expect(label(spellPitch(60, 7))).toBe('B#');
    expect(spellPitch(59, -6).octave).toBe(4); // Cb4
  });
});

describe('metric splitting', () => {
  const vals = (start: number, len: number, ts: [number, number] = [4, 4]) =>
    splitSpan(start * U, len * U, ts, ((ts[0] * 4) / ts[1]) * U).map((p) => [p.offset / U, p.len / U]);
  it('keeps the middle of a 4/4 bar visible', () => {
    expect(vals(1, 2)).toEqual([[1, 1], [2, 1]]);       // half on beat 2 -> quarter~quarter
    expect(vals(0, 2)).toEqual([[0, 2]]);               // half on beat 1 is fine
    expect(vals(1, 1.5)).toEqual([[1, 1], [2, 0.5]]);   // dotted quarter on beat 2 is split
    expect(vals(0, 1.5)).toEqual([[0, 1.5]]);           // dotted quarter on beat 1 is fine
  });
  it('shows the beat inside a syncopation', () => {
    expect(vals(0.5, 1)).toEqual([[0.5, 0.5], [1, 0.5]]);
  });
  it('groups 6/8 by dotted quarter', () => {
    expect(vals(0, 1.5, [6, 8])).toEqual([[0, 1.5]]);
    expect(vals(1, 1, [6, 8])).toEqual([[1, 0.5], [1.5, 0.5]]); // across the middle of 6/8
  });
  it('recognises triplets', () => {
    const p = splitSpan(0, U / 3 * 2 / 2 * 1, [4, 4], 4 * U); // 16 units = one triplet eighth
    expect(p[0].value?.tuplet).toEqual({ actual: 3, normal: 2 });
    expect(p[0].value?.type).toBe(8);
    // the 2nd and 3rd notes of a triplet stay whole
    expect(vals(2 + 1 / 3, 1 / 3)).toEqual([[2 + 1 / 3, 1 / 3]]);
    expect(vals(2 + 2 / 3, 1 / 3)).toEqual([[2 + 2 / 3, 1 / 3]]);
  });
});

describe('MusicXML export of the notation layer', () => {
  it('round-trips through the MusicXML importer (ties, triplets, rests, two voices, two staves)', () => {
    const src = piece([
      { midi: 72, start: 0, dur: 0.5 }, { midi: 74, start: 0.5, dur: 0.5 }, { midi: 76, start: 1, dur: 1 },
      { midi: 78, start: 2, dur: 1 / 3 }, { midi: 79, start: 2 + 1 / 3, dur: 1 / 3 }, { midi: 81, start: 2 + 2 / 3, dur: 1 / 3 },
      { midi: 83, start: 3, dur: 2 }, { midi: 64, start: 4, dur: 2 }, { midi: 67, start: 5, dur: 1 },
      { midi: 48, start: 0, dur: 4, staff: 2 }, { midi: 55, start: 0, dur: 4, staff: 2 },
    ]);
    const xml = writtenToMusicXml(src);
    expect(xml).toContain('id="n0-0"');
    expect(xml).toContain('<time-modification>');
    const back = parseMusicXml(xml);
    const key = (n: Note) => `${n.midi}@${Math.round(n.start * 48)}+${Math.round(n.dur * 48)}/${n.staff}`;
    expect(back.notes.map(key).sort()).toEqual(src.notes.map(key).sort());
  });
});

describe('notate', () => {
  it('ties a note across the barline and keeps it ONE note to play', () => {
    const w = notate(piece([{ start: 3, dur: 2 }]));
    const n = w.measures.flatMap((m) => m.events).filter((e) => e.kind === 'note');
    expect(n.map((e) => [e.measure, e.offset / U, e.dur / U])).toEqual([[0, 3, 1], [1, 0, 1]]);
    expect(n[0].tieStart && n[1].tieStop).toBe(true);
    expect(new Set(n.map((e) => e.pitches[0].noteId)).size).toBe(1);
  });
  it('fills gaps with rests and empty bars with a whole-bar rest', () => {
    const p = piece([{ start: 0, dur: 1 }], { timeSig: [3, 4] });
    const bar = notate(p).measures[0];
    const rests = bar.events.filter((e) => e.kind === 'rest' && e.staff === 1);
    expect(rests.map((r) => [r.offset / U, r.dur / U])).toEqual([[1, 1], [2, 1]]);
    const lh = bar.events.filter((e) => e.staff === 2);
    expect(lh.length).toBe(1);
    expect(lh[0].wholeBar).toBe(true);
  });
  it('prints accidentals only when needed, with courtesy naturals in the bar', () => {
    const w = notate(piece([{ midi: 66, start: 0 }, { midi: 66, start: 1 }, { midi: 65, start: 2 }, { midi: 66, start: 4 }]));
    const shown = w.measures.flatMap((m) => m.events).filter((e) => e.kind === 'note').map((e) => e.pitches[0].show ?? '-');
    expect(shown).toEqual(['sharp', '-', 'natural', 'sharp']);
  });
  it('respects the source spelling of a MusicXML note', () => {
    const w = notate(piece([{ midi: 66, spelling: { step: 'G', alter: -1, octave: 4 } }]));
    const p = w.measures[0].events.find((e) => e.kind === 'note')!.pitches[0];
    expect(label(p.spelling)).toBe('Gb');
  });
  it('separates a held note under a moving melody into two voices', () => {
    const w = notate(piece([{ midi: 72, start: 0, dur: 1 }, { midi: 74, start: 1, dur: 1 }, { midi: 64, start: 0, dur: 2 }]));
    const ev = w.measures[0].events.filter((e) => e.kind === 'note');
    expect(ev.find((e) => e.pitches[0].midi === 64)!.voice).toBe(2);
    expect(ev.find((e) => e.pitches[0].midi === 74)!.voice).toBe(1);
  });
  it('uses the key change in force for the bar', () => {
    const p = piece([{ midi: 66, start: 0 }, { midi: 66, start: 4 }], { keyChanges: [{ beat: 0, fifths: 0, mode: 'major', confidence: 1 }, { beat: 4, fifths: 1, mode: 'major', confidence: 1 }] });
    const w = notate(p);
    expect(w.measures[1].keyFifths).toBe(1);
    const shown = w.measures.map((m) => m.events.find((e) => e.kind === 'note')!.pitches[0].show);
    expect(shown).toEqual(['sharp', undefined]);
  });
});
