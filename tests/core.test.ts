import { describe, it, expect } from 'vitest';
import { Midi } from '@tonejs/midi';
import { zipSync, strToU8 } from 'fflate';
import { pcToFifths, keyName, scaleNotes, detectKey, difficulty, pieceStats, fifthsToTonicPc } from '../src/core/analysis';
import { parseMidi } from '../src/core/midi-import';
import { parseMusicXml, parseMxl } from '../src/core/musicxml-import';
import { evaluate, PRESETS, weakestSpan, WaitSession } from '../src/core/evaluator';
import { makeChunks, buildPlan, chunkFromSelection, recommendSize } from '../src/core/chunker';
import { ScaleWarmup } from '../src/core/warmup';
import { PracticeLoop } from '../src/core/practice';
import { RANKS, computeRank, newProfile, placementProfile, rankProgress, masterPiece, addXp, xpForAttempt, touchStreak, assistFor } from '../src/core/ranks';
import { detectPitch, NoteTracker, midiToFreq } from '../src/core/pitch';
import type { Piece, PlayedEvent } from '../src/core/types';

const mkPiece = (notes: [number, number, number?][], bpm = 120, bars = 4): Piece => ({
  id: 't', title: 't', composer: '', source: 'builtin', bpm, keyFifths: 0, mode: 'major', timeSig: [4, 4],
  measures: Array.from({ length: bars }, (_, i) => ({ index: i, number: String(i + 1), start: i * 4, length: 4, timeSig: [4, 4] as [number, number] })),
  notes: notes.map(([midi, start, dur], i) => ({ id: i, midi, start, dur: dur ?? 1, staff: (midi >= 60 ? 1 : 2) as 1 | 2, voice: 1, measure: Math.floor(start / 4) })),
});

describe('analysis', () => {
  it('computes key signatures', () => {
    expect(pcToFifths(0, 'minor')).toBe(-3); // C minor: 3 flats
    expect(pcToFifths(9, 'major')).toBe(3); // A major: 3 sharps
    expect(pcToFifths(9, 'minor')).toBe(0); // A minor
    expect(pcToFifths(3, 'major')).toBe(-3); // Eb major
    expect(keyName(-3, 'minor')).toBe('C minor');
    expect(keyName(-3, 'major')).toBe('Eb major');
    expect(fifthsToTonicPc(2, 'major')).toBe(2);
  });
  it('builds scales', () => {
    expect(scaleNotes(-3, 'minor')).toEqual([60, 62, 63, 65, 67, 68, 70, 72]);
    expect(scaleNotes(0, 'major')).toEqual([60, 62, 64, 65, 67, 69, 71, 72]);
    expect(scaleNotes(0, 'major', 2).length).toBe(15);
    expect(scaleNotes(2, 'major')[0]).toBe(62); // D major
    expect(scaleNotes(5, 'major')[0]).toBe(59); // B major stays near middle C
  });
  it('detects the key from notes', () => {
    const cMaj = [60, 62, 64, 65, 67, 69, 71, 60, 64, 67].map((m) => ({ midi: m, dur: 1 }));
    expect(detectKey(cMaj)).toEqual({ fifths: 0, mode: 'major' });
    const aMin = [57, 59, 60, 62, 64, 65, 68, 57, 60, 64, 57, 64].map((m) => ({ midi: m, dur: 1 }));
    expect(detectKey(aMin).mode).toBe('minor');
  });
  it('rates dense pieces as harder than simple ones', () => {
    const dia = [60, 62, 64, 65, 67];
    const easy = mkPiece(Array.from({ length: 16 }, (_, i) => [dia[i % 5], i, 1] as [number, number, number]), 90, 4);
    const hard: [number, number, number][] = [];
    for (let i = 0; i < 400; i++) { hard.push([48 + (i * 7) % 30, i * 0.25, 0.25], [72 + (i * 5) % 12, i * 0.25, 0.25]); }
    const dense = mkPiece(hard, 150, 25);
    expect(difficulty(easy)).toBeLessThan(3);
    expect(difficulty(dense)).toBeGreaterThan(difficulty(easy) + 3);
    expect(pieceStats(dense).bothHands).toBe(true);
  });
});

const smf = (events: number[]): Uint8Array => {
  const head = [0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 0, 0, 1, 0x01, 0xe0];
  const trk = [...events, 0x00, 0xff, 0x2f, 0x00];
  const len = trk.length;
  return Uint8Array.from([...head, 0x4d, 0x54, 0x72, 0x6b, (len >> 24) & 255, (len >> 16) & 255, (len >> 8) & 255, len & 255, ...trk]);
};

describe('midi import', () => {
  it('reads a key signature meta event (C minor = 3 flats)', () => {
    const p = parseMidi(smf([
      0x00, 0xff, 0x51, 0x03, 0x07, 0xa1, 0x20, // 120 bpm
      0x00, 0xff, 0x59, 0x02, 0xfd, 0x01, // 3 flats, minor
      0x00, 0x90, 60, 100, 0x83, 0x60, 0x80, 60, 0,
    ]), { title: 'k' });
    expect(p.keyFifths).toBe(-3);
    expect(p.mode).toBe('minor');
    expect(p.bpm).toBe(120);
  });
  it('reads tempo, time signature, key, hands and measures', () => {
    const m = new Midi();
    m.header.setTempo(96);
    m.header.timeSignatures.push({ ticks: 0, timeSignature: [3, 4] });
    const t = m.addTrack();
    t.addNote({ midi: 72, ticks: 0, durationTicks: 480 });
    t.addNote({ midi: 48, ticks: 0, durationTicks: 1440 });
    t.addNote({ midi: 74, ticks: 1440, durationTicks: 480 });
    const p = parseMidi(m.toArray());
    expect(p.bpm).toBe(96);
    expect(p.timeSig).toEqual([3, 4]);
    expect(p.notes.length).toBe(3);
    expect(p.notes.find((n) => n.midi === 48)!.staff).toBe(2);
    expect(p.notes.find((n) => n.midi === 74)!.measure).toBe(1);
    expect(p.measures[0].length).toBe(3);
  });
  it('rejects files without notes', () => {
    const m = new Midi();
    m.addTrack();
    expect(() => parseMidi(m.toArray())).toThrow(/No playable notes/);
  });
});

const XML = `<?xml version="1.0"?>
<score-partwise version="3.1"><work><work-title>Test Piece</work-title></work>
<identification><creator type="composer">J. Doe</creator></identification>
<part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list>
<part id="P1">
<measure number="1">
 <attributes><divisions>2</divisions><key><fifths>-3</fifths><mode>minor</mode></key><time><beats>3</beats><beat-type>4</beat-type></time><staves>2</staves></attributes>
 <direction><sound tempo="72"/></direction>
 <note><pitch><step>C</step><octave>5</octave></pitch><duration>2</duration><voice>1</voice><staff>1</staff></note>
 <note><pitch><step>E</step><alter>-1</alter><octave>5</octave></pitch><chord/><duration>2</duration><voice>1</voice><staff>1</staff></note>
 <note><pitch><step>D</step><octave>5</octave></pitch><duration>4</duration><tie type="start"/><voice>1</voice><staff>1</staff></note>
 <backup><duration>6</duration></backup>
 <note><pitch><step>C</step><octave>3</octave></pitch><duration>6</duration><voice>2</voice><staff>2</staff></note>
</measure>
<measure number="2">
 <note><pitch><step>D</step><octave>5</octave></pitch><duration>2</duration><tie type="stop"/><voice>1</voice><staff>1</staff></note>
 <note><rest/><duration>4</duration><voice>1</voice><staff>1</staff></note>
 <backup><duration>6</duration></backup>
 <note><pitch><step>G</step><octave>2</octave></pitch><duration>6</duration><voice>2</voice><staff>2</staff></note>
</measure>
</part></score-partwise>`;

describe('musicxml import', () => {
  it('parses pitches, chords, ties, backups and metadata', () => {
    const p = parseMusicXml(XML);
    expect(p.title).toBe('Test Piece');
    expect(p.composer).toBe('J. Doe');
    expect(p.keyFifths).toBe(-3);
    expect(p.mode).toBe('minor');
    expect(p.timeSig).toEqual([3, 4]);
    expect(p.bpm).toBe(72);
    expect(p.measures.length).toBe(2);
    expect(p.measures[1].start).toBe(3);
    const c5 = p.notes.find((n) => n.midi === 72)!;
    expect(c5).toMatchObject({ start: 0, dur: 1, staff: 1, measure: 0 });
    expect(p.notes.find((n) => n.midi === 75)!.start).toBe(0); // Eb5 chord note
    const d5 = p.notes.find((n) => n.midi === 74)!;
    expect(d5.dur).toBe(3); // 2 + 1 beats tied across the bar line
    expect(d5.start).toBe(1);
    expect(p.notes.find((n) => n.midi === 48)!.staff).toBe(2);
    expect(p.notes.find((n) => n.midi === 43)!.start).toBe(3);
    expect(p.notes.length).toBe(5);
    expect(p.musicXml).toContain('score-partwise');
  });
  it('reads compressed .mxl containers', () => {
    const zip = zipSync({
      'META-INF/container.xml': strToU8('<container><rootfiles><rootfile full-path="score.xml"/></rootfiles></container>'),
      'score.xml': strToU8(XML),
    });
    expect(parseMxl(zip).title).toBe('Test Piece');
  });
  it('rejects invalid input with a helpful message', () => {
    expect(() => parseMusicXml('<nope')).toThrow(/not valid MusicXML/);
    expect(() => parseMusicXml('<score-timewise/>')).toThrow(/score-partwise/);
  });
});

describe('evaluator', () => {
  const piece = mkPiece([[60, 0], [62, 1], [64, 2], [65, 3], [67, 4], [69, 5]], 120, 2);
  const ms = (beat: number, bpm = 120) => 1000 + (beat * 60000) / bpm;
  const opts = (preset = 'intermediate') => ({ bpm: 120, t0: 1000, regionStartBeat: 0, regionEndBeat: 8, preset: PRESETS[preset] });

  it('scores a clean performance as passed', () => {
    const played: PlayedEvent[] = piece.notes.map((n, i) => ({ midi: n.midi, time: ms(n.start) + (i % 2 ? 12 : -9) }));
    const r = evaluate(piece, played, opts());
    expect(r.pitchAccuracy).toBe(1);
    expect(r.results.every((x) => x.status === 'perfect')).toBe(true);
    expect(r.passed).toBe(true);
    expect(r.faults.length).toBe(0);
  });
  it('locates a late note, a wrong note and a missed note', () => {
    const played: PlayedEvent[] = [
      { midi: 60, time: ms(0) },
      { midi: 62, time: ms(1) + 210 }, // late
      { midi: 63, time: ms(2) + 10 }, // wrong pitch (expected E)
      // F missing
      { midi: 67, time: ms(4) - 5 },
      { midi: 69, time: ms(5) + 3 },
    ];
    const r = evaluate(piece, played, opts());
    const by = (m: number) => r.results.find((x) => x.note.midi === m)!;
    expect(by(62).status).toBe('late');
    expect(Math.round(by(62).deltaMs!)).toBe(210);
    expect(by(64).status).toBe('wrong');
    expect(by(64).playedMidi).toBe(63);
    expect(by(65).status).toBe('missed');
    expect(r.passed).toBe(false);
    expect(r.faults.map((f) => f.kind).sort()).toEqual(['late', 'missed', 'wrong']);
    expect(r.faultMeasures[0]).toBe(0);
    expect(weakestSpan(r, piece, 2)).toEqual({ startMeasure: 0, endMeasure: 0 });
  });
  it('detects rushing and dragging', () => {
    const rush: PlayedEvent[] = piece.notes.map((n) => ({ midi: n.midi, time: ms(n.start) - n.start * 25 }));
    expect(evaluate(piece, rush, opts()).trend).toBe('rushing');
    const drag: PlayedEvent[] = piece.notes.map((n) => ({ midi: n.midi, time: ms(n.start) + n.start * 25 }));
    expect(evaluate(piece, drag, opts()).trend).toBe('dragging');
  });
  it('is more lenient for rookies than for maestros', () => {
    const played: PlayedEvent[] = piece.notes.map((n) => ({ midi: n.midi, time: ms(n.start) + 120 }));
    expect(evaluate(piece, played, opts('rookie')).passed).toBe(true);
    expect(evaluate(piece, played, opts('maestro')).passed).toBe(false);
  });
  it('counts extra notes as a penalty', () => {
    const played: PlayedEvent[] = [...piece.notes.map((n) => ({ midi: n.midi, time: ms(n.start) })), { midi: 80, time: ms(6.5) }];
    const r = evaluate(piece, played, { ...opts(), regionEndBeat: 8 });
    expect(r.extras.length).toBe(1);
    expect(r.overall).toBeLessThan(1);
  });
  it('wait mode only advances on the right notes (chords included)', () => {
    const w = new WaitSession(mkPiece([[60, 0], [64, 0], [67, 1]]).notes);
    expect(w.press(61)).toMatchObject({ correct: false });
    expect(w.mistakes).toBe(1);
    expect(w.press(60)).toMatchObject({ correct: true, advanced: false });
    expect(w.press(64)).toMatchObject({ correct: true, advanced: true });
    expect(w.press(67)).toMatchObject({ advanced: true, done: true });
  });
});

describe('chunker', () => {
  const piece = mkPiece(Array.from({ length: 32 }, (_, i) => [60 + (i % 7), i, 1] as [number, number, number]), 100, 8);
  it('splits into 2-bar sections by default for easy music', () => {
    expect(recommendSize(piece, 0)).toBe(2);
    const ch = makeChunks(piece, 'auto');
    expect(ch.length).toBe(4);
    expect(ch[0]).toMatchObject({ startBeat: 0, endBeat: 8, label: 'Bars 1–2' });
  });
  it('supports half bars, 1, 3 and 4 bars and custom selections', () => {
    expect(makeChunks(piece, 0.5).length).toBe(16);
    expect(makeChunks(piece, 0.5)[0].label).toContain('first half');
    expect(makeChunks(piece, 1).length).toBe(8);
    expect(makeChunks(piece, 3).map((c) => c.endBeat - c.startBeat)).toEqual([12, 12, 8]);
    expect(makeChunks(piece, 4).length).toBe(2);
    const sel = chunkFromSelection(piece, 5, 3);
    expect(sel).toMatchObject({ firstMeasure: 3, lastMeasure: 5, startBeat: 12, endBeat: 24 });
    expect(makeChunks(piece, 2, { startMeasure: 4, endMeasure: 7 }).length).toBe(2);
  });
  it('recommends single bars when the music is busy', () => {
    const busy = mkPiece(Array.from({ length: 160 }, (_, i) => [60 + (i % 12), i * 0.25, 0.25] as [number, number, number]), 100, 10);
    expect(recommendSize(busy, 0)).toBe(1);
  });
  it('builds a learn/combine plan', () => {
    const plan = buildPlan(makeChunks(piece, 'auto'));
    expect(plan[0]).toMatchObject({ type: 'learn' });
    expect(plan[2]).toMatchObject({ type: 'combine' });
    expect(plan[plan.length - 1]).toMatchObject({ type: 'combine', startBeat: 0, endBeat: 32 });
  });
});

describe('scale warm-up', () => {
  const scale = scaleNotes(-3, 'minor');
  it('gives three attempts, then demonstrates, then asks for a replay', () => {
    const w = new ScaleWarmup(scale);
    expect(w.press(60).type).toBe('ok');
    expect(w.press(62).type).toBe('ok');
    const f1 = w.press(64); // E natural instead of Eb
    expect(f1).toMatchObject({ type: 'attemptFailed', expected: 63, played: 64, attempt: 1 });
    expect(w.attempt).toBe(2);
    [60, 62, 63, 65, 67].forEach((m) => expect(w.press(m).type).toBe('ok'));
    expect(w.press(69).type).toBe('attemptFailed'); // A natural instead of Ab
    expect(w.attempt).toBe(3);
    expect(w.press(60).type).toBe('ok');
    expect(w.press(61).type).toBe('demoStart');
    expect(w.phase).toBe('demo');
    expect(w.press(60).type).toBe('ignored');
    w.demoFinished();
    expect(w.phase).toBe('replay');
    scale.forEach((m, i) => expect(w.press(m).type).toBe(i === scale.length - 1 ? 'complete' : 'ok'));
    expect(w.phase).toBe('done');
    expect(w.failedAttempts.length).toBe(3);
  });
  it('completes on a clean first attempt', () => {
    const w = new ScaleWarmup(scale);
    const types = scale.map((m) => w.press(m).type);
    expect(types[types.length - 1]).toBe('complete');
    expect(w.attempt).toBe(1);
  });
});

describe('practice loop', () => {
  const rep = (passed: boolean) => ({ passed, overall: passed ? 0.95 : 0.4 }) as never;
  it('slows down after repeated failures and speeds back up', () => {
    const l = new PracticeLoop({ passesRequired: 2, targetBpm: 100, minTempoPct: 0.5 });
    l.record(rep(false));
    expect(l.record(rep(false)).message).toBe('slower');
    expect(l.bpm).toBe(90);
    expect(l.record(rep(true)).message).toBe('faster');
    expect(l.bpm).toBe(100);
    expect(l.record(rep(true)).message).toBe('again');
    expect(l.record(rep(true)).message).toBe('cleared');
    expect(l.status).toBe('complete');
  });
  it('never goes below the minimum tempo', () => {
    const l = new PracticeLoop({ passesRequired: 1, targetBpm: 100, minTempoPct: 0.6 });
    for (let i = 0; i < 20; i++) l.record(rep(false));
    expect(l.bpm).toBe(60);
  });
});

describe('ranks', () => {
  it('starts as Rookie and climbs with XP', () => {
    const p = newProfile();
    expect(computeRank(p).id).toBe('rookie');
    expect(computeRank({ ...p, xp: 500 }).id).toBe('apprentice');
  });
  it('requires mastered pieces for higher ranks', () => {
    let p = { ...newProfile(), xp: 7000 };
    expect(computeRank(p).id).toBe('apprentice'); // intermediate gate unmet
    expect(rankProgress(p).blockedByGate).toBe(true);
    p = masterPiece(p, 'a', { title: 'A', difficulty: 3.5, date: '2026-01-01', accuracy: 0.95 }).profile;
    expect(computeRank(p).id).toBe('intermediate');
    for (const id of ['b', 'c', 'd']) p = masterPiece(p, id, { title: id, difficulty: 5.5, date: '2026-01-01', accuracy: 0.95 }).profile;
    expect(computeRank(p).id).toBe('advanced');
    const top = { ...p, xp: 95000 };
    expect(computeRank(top).id).toBe('advanced'); // maestro needs 12 hard pieces
  });
  it('reaches Maestro only with the full requirements', () => {
    let p = { ...newProfile(), xp: 100000 };
    for (let i = 0; i < 12; i++) p = masterPiece(p, 'p' + i, { title: 'p', difficulty: i < 3 ? 9.2 : 8.4, date: 'd', accuracy: 0.97 }).profile;
    expect(computeRank(p).id).toBe('maestro');
    expect(rankProgress(p).next).toBeNull();
  });
  it('placement lets experienced players skip ahead but not past Advanced', () => {
    expect(computeRank(placementProfile('intermediate')).id).toBe('intermediate');
    expect(computeRank(placementProfile('advanced')).id).toBe('advanced');
    expect(computeRank(placementProfile('new')).id).toBe('rookie');
  });
  it('awards XP by difficulty, quality and streak, and reports rank-ups', () => {
    const easy = xpForAttempt({ difficulty: 2, passed: true, overall: 0.9, bars: 2, tempoPct: 1, streak: 0 });
    const hard = xpForAttempt({ difficulty: 8, passed: true, overall: 0.9, bars: 2, tempoPct: 1, streak: 0 });
    const failed = xpForAttempt({ difficulty: 8, passed: false, overall: 0.4, bars: 2, tempoPct: 1, streak: 0 });
    expect(hard).toBeGreaterThan(easy * 2);
    expect(failed).toBeLessThan(hard / 4);
    expect(xpForAttempt({ difficulty: 2, passed: true, overall: 0.9, bars: 2, tempoPct: 1, streak: 10 })).toBeGreaterThan(easy);
    const r = addXp({ ...newProfile(), xp: 390 }, 20);
    expect(r.rankUp?.id).toBe('apprentice');
  });
  it('tracks streaks across days', () => {
    let p = touchStreak(newProfile(), '2026-03-01');
    expect(p.streak).toBe(1);
    p = touchStreak(p, '2026-03-02');
    expect(p.streak).toBe(2);
    p = touchStreak(p, '2026-03-02');
    expect(p.streak).toBe(2);
    p = touchStreak(p, '2026-03-05');
    expect(p.streak).toBe(1);
    expect(p.bestStreak).toBe(2);
  });
  it('adapts assistance to the level', () => {
    expect(assistFor('rookie').waitMode).toBe(true);
    expect(assistFor('maestro').waitMode).toBe(false);
    expect(assistFor('maestro').passesRequired).toBeGreaterThan(assistFor('rookie').passesRequired);
    expect(RANKS.length).toBe(7);
  });
});

describe('pitch detection', () => {
  const sine = (f: number, sr = 44100, n = 4096, amp = 0.5) => Float32Array.from({ length: n }, (_, i) => amp * Math.sin((2 * Math.PI * f * i) / sr));
  it('finds the frequency of piano-range tones', () => {
    for (const midi of [45, 60, 69, 76, 84]) {
      const f = midiToFreq(midi);
      const r = detectPitch(sine(f), 44100)!;
      expect(r).not.toBeNull();
      expect(Math.abs(r.freq - f) / f).toBeLessThan(0.01);
    }
  });
  it('returns null for silence', () => {
    expect(detectPitch(new Float32Array(4096), 44100)).toBeNull();
  });
  it('turns frames into note-on and note-off events', () => {
    const t = new NoteTracker();
    const ev: string[] = [];
    let time = 0;
    const feed = (rms: number, freq: number | null, n: number) => {
      for (let i = 0; i < n; i++) { const r = t.push({ time, rms, freq }); time += 20; if (r.on) ev.push('on' + r.on.midi); if (r.off !== undefined) ev.push('off' + r.off); }
    };
    feed(0.2, 440, 6);
    feed(0.0, null, 4);
    feed(0.2, midiToFreq(72), 5);
    expect(ev).toEqual(['on69', 'off69', 'on72']);
  });
});

import { buildTimeMap } from '../src/core/quantize';
import { mergePedals } from '../src/core/midi-import';
describe('adaptive quantization', () => {
  it('puts a rubato sixteenth stream on a clean grid at a corrected tempo', () => {
    // sixteenths played at 0.19 "beats" with +-20 % jitter in a file declared at the wrong tempo
    let t = 4; const st: number[] = [];
    for (let i = 0; i < 200; i++) { st.push(t); t += 0.19 * (1 + 0.2 * Math.sin(i * 1.7)); }
    const m = buildTimeMap(st)!;
    expect(m.pulse).toBe(0.25);
    expect(m.quarter).toBeGreaterThan(0.7); expect(m.quarter).toBeLessThan(0.82);
    const ks = st.map((s) => Math.round(m.toBeat(s) / 0.25));
    expect(ks[199]).toBeGreaterThan(190); expect(ks[199]).toBeLessThan(210);
    for (let i = 1; i < ks.length; i++) expect(ks[i]).toBeGreaterThanOrEqual(ks[i - 1]);
  });
  it('leaves a proper binary grid at quarter = 1', () => {
    const st = Array.from({ length: 100 }, (_, i) => i * 0.5);
    expect(buildTimeMap(st)!.quarter).toBe(1);
  });
  it('merges pedal flutter', () => {
    expect(mergePedals([{ start: 0, end: 3 }, { start: 3.2, end: 6 }, { start: 6.1, end: 6.4 }, { start: 20, end: 24 }])).toEqual([{ start: 0, end: 6.4 }, { start: 20, end: 24 }]);
  });
});
