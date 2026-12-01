import { describe, expect, it } from 'vitest';
import { barRhythmWrong, parseMusicXml } from '../src/core/musicxml-import';
import { repairRhythm } from '../src/core/rhythm-repair';
import { inferDynamics } from '../src/core/dynamics';
import { dueNoteIds } from '../src/core/due';
import { computeClefs } from '../src/core/notation';
import { writtenToMusicXml } from '../src/core/notation-musicxml';
import { factorAt, positionOf } from '../src/ui/tempo-fader';
import { SCHEMA_VERSION, type Note, type Piece } from '../src/core/types';
import { judgeDynamics, judgePedal } from '../src/core/expression';
import { evaluate, PRESETS } from '../src/core/evaluator';
import { buildPiece, kindOf } from '../src/core/import-source';
import { balanceDynamics, chordGain, LEVEL } from '../src/core/loudness';

const piece = (notes: Partial<Note>[], bars = 2, over: Partial<Piece> = {}): Piece => ({
  id: 't', title: 't', composer: '', source: 'musicxml', bpm: 100, keyFifths: 0, mode: 'major', timeSig: [4, 4],
  measures: Array.from({ length: bars }, (_, i) => ({ index: i, number: String(i + 1), start: i * 4, length: 4, timeSig: [4, 4] as [number, number] })),
  notes: notes.map((n, i) => ({ id: i, midi: 60, start: 0, dur: 1, staff: 1, voice: 1, measure: 0, ...n })) as Note[],
  ...over,
});

const xml = (bars: string[]) => `<?xml version="1.0"?><score-partwise version="3.1"><part-list><score-part id="P1"><part-name>P</part-name></score-part></part-list><part id="P1">${bars.map((b, i) => `<measure number="${i + 1}">${i === 0 ? '<attributes><divisions>4</divisions><time><beats>4</beats><beat-type>4</beat-type></time><staves>2</staves></attributes>' : ''}${b}</measure>`).join('')}</part></score-partwise>`;
const n = (step: string, oct: number, dur: number, voice = 1, staff = 1) => `<note><pitch><step>${step}</step><octave>${oct}</octave></pitch><duration>${dur}</duration><voice>${voice}</voice><staff>${staff}</staff></note>`;
const full = n('C', 4, 16);

describe('bar check straight from the file', () => {
  it('accepts cross-staff voices, short secondary voices and cadenza bars', () => {
    expect(barRhythmWrong(new Map([['1:1', 4], ['2:5', 4]]), 4)).toBe(false);
    expect(barRhythmWrong(new Map([['1:1', 4], ['2:3', 0.5], ['2:5', 4]]), 4)).toBe(false); // short voice 3
    expect(barRhythmWrong(new Map([['1:1', 20.5], ['2:5', 20.5]]), 4)).toBe(false);          // cadenza
  });
  it('flags voices that disagree or a bar that is too short', () => {
    expect(barRhythmWrong(new Map([['1:1', 6], ['2:5', 4]]), 4)).toBe(true);
    expect(barRhythmWrong(new Map([['1:1', 3], ['2:5', 3]]), 4)).toBe(true);
  });
  it('does not flag a correct bar with rests and a tie across the barline', () => {
    const p = parseMusicXml(xml([
      `<note><rest/><duration>8</duration><voice>1</voice><staff>1</staff></note><note><pitch><step>E</step><octave>4</octave></pitch><duration>8</duration><tie type="start"/><voice>1</voice><staff>1</staff></note><backup><duration>16</duration></backup>${n('C', 3, 16, 5, 2)}`,
      `<note><pitch><step>E</step><octave>4</octave></pitch><duration>8</duration><tie type="stop"/><voice>1</voice><staff>1</staff></note><note><rest/><duration>8</duration><voice>1</voice><staff>1</staff></note><backup><duration>16</duration></backup>${n('C', 3, 16, 5, 2)}`,
      `${full}<backup><duration>16</duration></backup>${n('C', 3, 16, 5, 2)}`,
    ]));
    expect(p.suspect).toBeUndefined();
  });
});

describe('incomplete bars do not shift the rest of the piece', () => {
  it('keeps notes of later bars inside their bar', () => {
    // bar 2 is a beat short (recognition error); bar 3's note must still start at beat 8
    const p = parseMusicXml(xml([full, n('D', 4, 12), full, full]));
    const third = p.notes.find((x) => x.measure === 2)!;
    expect(third.start).toBe(8);
    expect(p.measures[2].start).toBe(8);
  });
});

describe('rhythm repair', () => {
  it('halves a voice read as eighths instead of sixteenths (missed beam)', () => {
    const notes = Array.from({ length: 16 }, (_, i) => ({ start: i * 0.5, dur: 0.5, measure: 0, midi: 60 + (i % 5) }));
    const p = piece([...notes, { start: 8, dur: 4, measure: 1 }], 2, { measures: [{ index: 0, number: '1', start: 0, length: 8, timeSig: [4, 4] }, { index: 1, number: '2', start: 8, length: 4, timeSig: [4, 4] }], suspect: [0] });
    const { piece: r, repaired } = repairRhythm(p);
    expect(repaired).toEqual([0]);
    expect(r.measures.map((m) => [m.start, m.length])).toEqual([[0, 4], [4, 4]]);
    expect(r.notes.filter((x) => x.measure === 0).every((x) => x.dur === 0.25)).toBe(true);
    expect(r.notes.find((x) => x.measure === 1)!.start).toBe(4);
    expect(r.suspect).toBeUndefined();
  });
  it('stretches a short voice that rushes (missed dots), leaves correct voices alone', () => {
    const p = piece([{ start: 0, dur: 1 }, { start: 1, dur: 1 }, { start: 2, dur: 1 }, { start: 0, dur: 4, staff: 2, voice: 5, midi: 48 }], 1, { suspect: [0] });
    const { piece: r } = repairRhythm(p);
    expect(r.notes.filter((x) => x.staff === 1).map((x) => [x.start, x.dur])).toEqual([[0, 1.3333333333333333], [1.3333333333333333, 1.3333333333333333], [2.6666666666666665, 1.3333333333333333]].map(([a, b]) => [Math.round(a * 24) / 24, Math.round(b * 24) / 24]));
    expect(r.notes.find((x) => x.staff === 2)!.dur).toBe(4);
  });
  it('does nothing without suspect bars', () => {
    const p = piece([{ start: 0, dur: 4 }], 1);
    expect(repairRhythm(p).piece).toBe(p);
  });
});

describe('dynamics from MIDI velocity', () => {
  const bars = Array.from({ length: 8 }, (_, i) => ({ start: i * 4 }));
  it('prints a mark at the start and when the level changes for more than a bar', () => {
    const notes = bars.flatMap((_, i) => Array.from({ length: 4 }, () => ({ measure: i, vel: i < 4 ? 0.35 : 0.9 })));
    const marks = inferDynamics(notes, bars);
    expect(marks[0]).toMatchObject({ beat: 0, kind: 'dyn', text: 'p' });
    expect(marks.at(-1)!.text).toBe('ff');
  });
  it('prints nothing when all velocities are equal', () => {
    expect(inferDynamics(bars.flatMap((_, i) => [{ measure: i, vel: 0.79 }, { measure: i, vel: 0.79 }]), bars)).toEqual([]);
  });
});

describe('notes lit as "play now"', () => {
  const p = piece([{ midi: 64, start: 0 }, { midi: 64, start: 2 }, { midi: 64, start: 5, measure: 1 }]);
  it('lights only the due note, not every note of that pitch', () => {
    expect([...dueNoteIds(p, new Set([64]), { startBeat: 0, endBeat: 4 }, null)]).toEqual([0]);
    expect([...dueNoteIds(p, new Set([64]), { startBeat: 0, endBeat: 8 }, 2.1)]).toEqual([1]);
    // a held note stops being "play now" half a beat after it was struck
    const held = piece([{ midi: 48, start: 0, dur: 4 }]);
    expect(dueNoteIds(held, new Set([48]), null, 0.2).size).toBe(1);
    expect(dueNoteIds(held, new Set([48]), null, 2).size).toBe(0);
    expect([...dueNoteIds(p, new Set([64]), { startBeat: 0, endBeat: 4 }, null, new Map([[0, 'perfect']]))]).toEqual([1]);
  });
});

describe('clefs', () => {
  it('keeps source clefs, including C clefs', () => {
    const p = piece([{ staff: 1, clef: 'C4' }, { staff: 2, clef: 'F4', midi: 48 }, { staff: 1, clef: 'G2', measure: 1, start: 4 }]);
    expect(computeClefs(p)).toEqual([['C4', 'F4'], ['G2', 'F4']]);
  });
  it('moves the lower staff to treble only when it stays high for two bars', () => {
    const lh = (bar: number, midi: number) => ({ staff: 2 as const, midi, measure: bar, start: bar * 4 });
    const p = piece([lh(0, 48), lh(1, 67), lh(2, 69), lh(3, 50), lh(4, 67), lh(5, 48)], 6);
    // one low bar between high ones does not flip the clef; two low bars in a row (end) do
    expect(computeClefs(p).map((c) => c[1])).toEqual(['F4', 'G2', 'G2', 'G2', 'G2', 'F4']);
  });
});

describe('cross-staff voices', () => {
  it('keep one voice across both staves, each note on its own staff, beamed together', () => {
    // voice 1 arpeggio: two sixteenths on the bass staff, two on the treble staff, then a half-bar rest
    const arp = ([{ midi: 44, staff: 2 }, { midi: 49, staff: 2 }, { midi: 56, staff: 1 }, { midi: 61, staff: 1 }] as { midi: number; staff: 1 | 2 }[])
      .map((x, i) => ({ ...x, start: i * 0.25, dur: 0.25, voice: 1 }));
    const p = piece([...arp, { midi: 37, staff: 2 as const, voice: 5, start: 0, dur: 4 }], 1);
    const x = writtenToMusicXml(p);
    const voice1 = [...x.matchAll(/<note id="n(\d)-0">[\s\S]*?<voice>(\d)<\/voice>[\s\S]*?<staff>(\d)<\/staff>([\s\S]*?)<\/note>/g)]
      .filter((m) => +m[1] < 4).map((m) => ({ voice: m[2], staff: m[3], beam: /<beam number="1">(\w+)/.exec(m[4])?.[1] }));
    expect(voice1.map((v) => v.voice)).toEqual(['1', '1', '1', '1']);
    expect(voice1.map((v) => v.staff)).toEqual(['2', '2', '1', '1']);
    expect(voice1.map((v) => v.beam)).toEqual(['begin', 'continue', 'continue', 'end']);
  });
});

describe('engraving output', () => {
  it('beams eighths by half bar in 4/4 and writes dynamics, hairpins, pedal and articulations', () => {
    const notes = Array.from({ length: 8 }, (_, i) => ({ start: i * 0.5, dur: 0.5, midi: 60 + i }));
    notes[0] = { ...notes[0], art: ['accent', 'stac'], trem: 3 } as never;
    const p = piece(notes, 1, { marks: [{ beat: 0, kind: 'dyn', text: 'mf' }, { beat: 1, kind: 'wedge', end: 3, cres: true }], pedals: [{ start: 0, end: 2 }] });
    const x = writtenToMusicXml(p);
    const beams = [...x.matchAll(/<beam number="1">(\w+)<\/beam>/g)].map((m) => m[1]);
    expect(beams).toEqual(['begin', 'continue', 'continue', 'end', 'begin', 'continue', 'continue', 'end']);
    expect(x).toContain('<dynamics><mf/></dynamics>');
    expect(x).toContain('<wedge type="crescendo"');
    expect(x).toContain('<wedge type="stop"');
    expect(x).toContain('<pedal type="start"');
    expect(x).toContain('<accent/>');
    expect(x).toContain('<tremolo type="single">3</tremolo>');
  });
});

describe('tempo fader', () => {
  it('has the original tempo at the centre, 2x at the top and 1/4 at the bottom', () => {
    expect(factorAt(0)).toBe(1);
    expect(factorAt(1)).toBe(2);
    expect(factorAt(-1)).toBe(0.25);
    expect(positionOf(0.5)).toBeCloseTo(-0.5);
    expect(positionOf(factorAt(0.3))).toBeCloseTo(0.3);
  });
});

describe('judging expression', () => {
  const bars4 = (marks: Piece['marks'], pedals?: Piece['pedals']) => piece(
    Array.from({ length: 16 }, (_, i) => ({ start: i, dur: 1, measure: Math.floor(i / 4), midi: 60 + (i % 3) })), 4, { marks, pedals });
  const res = (p: Piece, vel: (i: number) => number) => p.notes.map((note, i) => ({ note, status: 'perfect' as const, deltaMs: 0, playedMidi: note.midi, velocity: vel(i) }));
  it('rewards playing the f passage louder than the p passage (relative, any keyboard)', () => {
    const p = bars4([{ beat: 0, kind: 'dyn', text: 'p' }, { beat: 8, kind: 'dyn', text: 'f' }]);
    expect(judgeDynamics(p, res(p, (i) => (i < 8 ? 0.4 : 0.8)))!.score).toBe(1);
    const bad = judgeDynamics(p, res(p, () => 0.6 + Math.random() * 0.001))!;
    expect(bad).toBeNull(); // no velocity information (all equal): not judged
    const wrong = judgeDynamics(p, res(p, (i) => (i < 8 ? 0.8 : 0.4)))!;
    expect(wrong.score).toBe(0);
    expect(wrong.faults[0]).toMatchObject({ measure: 2, level: 'f', issue: 'louder', than: 'p' });
  });
  it('checks the pedal is held over marked ranges and changed between them', () => {
    const p = bars4(undefined, [{ start: 0, end: 4 }, { start: 4, end: 8 }]);
    const o = { bpm: 60, t0: 0, regionStartBeat: 0, regionEndBeat: 16 }; // 1 beat = 1000 ms
    const good = judgePedal(p, [{ time: 0, down: true }, { time: 3900, down: false }, { time: 4050, down: true }, { time: 8000, down: false }], o)!;
    expect(good.score).toBeCloseTo(1, 1);
    expect(good.faults).toEqual([]);
    const held = judgePedal(p, [{ time: 0, down: true }], o)!;
    expect(held.faults.map((f) => f.issue)).toEqual(['change']);
    const none = judgePedal(p, [], o)!;
    expect(none.score).toBe(0);
    expect(none.faults.every((f) => f.issue === 'missing')).toBe(true);
  });
  it('does not count tremolo repeats or grace notes as extra notes', () => {
    const p = piece([{ midi: 64, start: 0, dur: 2, trem: 3 }, { midi: 67, start: 2, dur: 1, grace: [65] }]);
    const o = { bpm: 60, t0: 0, regionStartBeat: 0, regionEndBeat: 4, preset: PRESETS.rookie };
    const played = [0, 250, 500, 750, 1000, 1250].map((time) => ({ midi: 64, time })).concat([{ midi: 65, time: 1850 }, { midi: 67, time: 2000 }]);
    const r = evaluate(p, played, o);
    expect(r.extras).toEqual([]);
    expect(r.pitchAccuracy).toBe(1);
  });
});

describe('rebuilding a piece from its kept original file', () => {
  it('gives the same piece as the import', () => {
    const data = new TextEncoder().encode(xml([full, full]));
    const a = buildPiece({ kind: 'xml', name: 'x.xml', data }, 'X').piece;
    expect(a.notes.length).toBe(2);
    expect(a.schemaVersion).toBe(SCHEMA_VERSION);
    expect(kindOf('song.MID')).toBe('midi');
    expect(kindOf('a.musicxml')).toBe('xml');
    expect(kindOf('a.pdf')).toBeUndefined();
  });
});

describe('balanced loudness', () => {
  const p = (marks: Piece['marks'], n = 8) => balanceDynamics(piece(Array.from({ length: n }, (_, i) => ({ start: i, dur: 1, measure: Math.floor(i / 4) })), 2, { marks }));
  it('an sf accents only its own note, then the level resumes', () => {
    const r = p([{ beat: 0, kind: 'dyn', text: 'p' }, { beat: 2, kind: 'dyn', text: 'sf' }]);
    expect(r.notes[2].vel!).toBeGreaterThan(r.notes[1].vel!);
    expect(r.notes[3].vel).toBe(r.notes[1].vel);
  });
  it('levels rise in even steps and a crescendo stops at its target', () => {
    const r = p([{ beat: 0, kind: 'dyn', text: 'p' }, { beat: 0, kind: 'wedge', end: 4, cres: true }, { beat: 4, kind: 'dyn', text: 'f' }]);
    const v = r.notes.map((n) => n.vel!);
    for (let i = 1; i < 4; i++) expect(v[i]).toBeGreaterThan(v[i - 1]);
    expect(v[3]).toBeLessThanOrEqual(LEVEL.f);
    expect(v[4]).toBe(LEVEL.f);
    expect(LEVEL.ff - LEVEL.f).toBeCloseTo(LEVEL.f - LEVEL.mf, 1);
  });
  it('leaves pieces without dynamics (MIDI performances) alone, softens dense chords', () => {
    const q = piece([{ start: 0, vel: 0.9 }]);
    expect(balanceDynamics(q)).toBe(q);
    expect(chordGain(1)).toBe(1);
    expect(chordGain(6)).toBeLessThan(0.75);
  });
});
