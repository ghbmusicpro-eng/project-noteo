import { describe, it, expect } from 'vitest';
import { expandOrnaments, neighbour } from '../src/core/ornaments';
import { parseMusicXml } from '../src/core/musicxml-import';

describe('ornaments', () => {
  it('diatonic neighbours follow the key signature (4 sharps)', () => {
    expect(neighbour(68, 4, 1)).toBe(69);
    expect(neighbour(68, 4, -1)).toBe(66);
    expect(neighbour(60, 0, 1)).toBe(62);
  });
  it('a trill alternates main and upper note quickly and ends on the main note', () => {
    const out = expandOrnaments([{ midi: 68, start: 0, dur: 2, trill: true, upper: 69 }]);
    expect(out.length).toBeGreaterThan(8);
    expect(out[0].midi).toBe(68);
    expect(out[1].midi).toBe(69);
    expect(out[out.length - 1].midi).toBe(68);
    const end = out[out.length - 1];
    expect(end.start + end.dur).toBeCloseTo(2, 5);
  });
  it('grace notes come just before the main note', () => {
    const out = expandOrnaments([{ midi: 60, start: 4, dur: 1, grace: [62] }]);
    expect(out[0].midi).toBe(62);
    expect(out[0].start).toBeLessThan(4);
    expect(out[1].midi).toBe(60);
  });
  it('MusicXML trill-mark, turn and grace notes are imported', () => {
    const xml = `<?xml version="1.0"?><score-partwise><part-list><score-part id="P1"><part-name>P</part-name></score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>1</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time></attributes>
<note><grace/><pitch><step>D</step><octave>4</octave></pitch><type>eighth</type></note>
<note><pitch><step>C</step><octave>4</octave></pitch><duration>2</duration><type>half</type><notations><ornaments><trill-mark/></ornaments></notations></note>
<note><pitch><step>E</step><octave>4</octave></pitch><duration>2</duration><type>half</type><notations><ornaments><turn/></ornaments></notations></note></measure></part></score-partwise>`;
    const p = parseMusicXml(xml);
    expect(p.notes.length).toBe(2);
    expect(p.notes[0].trill).toBe(true);
    expect(p.notes[0].upper).toBe(62);
    expect(p.notes[0].grace).toEqual([62]);
    expect(p.notes[1].turn).toBe(true);
    expect(p.notes[1].lower).toBe(62);
  });
});

import { buildTempoMap, makeWarp, tempoWord } from '../src/core/tempo';
describe('tempo changes', () => {
  it('classifies words', () => {
    expect(tempoWord('rit.....')?.kind).toBe('slow');
    expect(tempoWord('rall.')?.target).toBe(0.7);
    expect(tempoWord('allargando')?.kind).toBe('slow');
    expect(tempoWord('A Tempo')?.kind).toBe('reset');
    expect(tempoWord('accel.')?.kind).toBe('fast');
    expect(tempoWord('dolce')).toBeNull();
  });
  it('slowing makes the same beats take longer, a tempo restores', () => {
    const map = buildTempoMap([{ beat: 8, kind: 'slow', target: 0.7 }, { beat: 12, kind: 'reset', target: 1 }], 4);
    const w = makeWarp(map);
    expect(w.w(8)).toBeCloseTo(8, 3);
    expect(w.w(12) - w.w(8)).toBeGreaterThan(4.3);
    expect(w.w(20) - w.w(16)).toBeCloseTo(4, 3);
    expect(w.beatAt(w.w(10.3))).toBeCloseTo(10.3, 2);
  });
});
