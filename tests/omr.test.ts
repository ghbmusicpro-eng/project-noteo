import { describe, expect, it } from 'vitest';
// @ts-ignore -- Node built-in; the project ships no @types/node (tests run in Node anyway)
import { createRequire } from 'module';
import { joinOmrParts } from '../src/core/omr-join';
import { modeForSignature } from '../src/core/analysis';
import type { Note, Piece } from '../src/core/types';

declare const Buffer: { from(s: string): Uint8Array };
const require = (createRequire as (u: string) => (id: string) => unknown)(import.meta.url);
const omr = require('../electron/omr.cjs') as {
  parseLog: (t: string) => { total: number; failed: number[]; exportBlocked: boolean };
  goodRuns: (total: number, failed: number[]) => number[][];
  checkPdf: (b: Uint8Array) => void;
};

const part = (bars: number, notes: Partial<Note>[], over: Partial<Piece> = {}): Piece => ({
  id: 'p', title: 'T', composer: '', source: 'musicxml', bpm: 100, keyFifths: 0, mode: 'major', timeSig: [4, 4],
  measures: Array.from({ length: bars }, (_, i) => ({ index: i, number: String(i + 1), start: i * 4, length: 4, timeSig: [4, 4] as [number, number] })),
  notes: notes.map((n, i) => ({ id: i, midi: 60, start: 0, dur: 1, staff: 1, voice: 0, measure: 0, ...n })) as Note[],
  keyChanges: [{ beat: 0, fifths: 0, mode: 'major', confidence: 1 }], timeChanges: [{ beat: 0, signature: [4, 4] }],
  ...over,
});

describe('Audiveris log reading', () => {
  const log = [
    'INFO [Moonlight#] Book.java:560  | 22 sheets in C:\\x.pdf',
    'WARN [Moonlight#19]                 Book.java:2044 | Error processing stub',
    'INFO [Moonlight] Book.java:596  | Could not export since transcription did not complete successfully',
  ].join('\n');
  it('finds the page count, the failed pages and the blocked export', () => {
    expect(omr.parseLog(log)).toEqual({ total: 22, failed: [19], exportBlocked: true });
  });
  it('builds runs of readable pages around failures', () => {
    expect(omr.goodRuns(22, [19])).toEqual([[1, 18], [20, 22]]);
    expect(omr.goodRuns(5, [1, 3, 5])).toEqual([[2, 2], [4, 4]]);
    expect(omr.goodRuns(3, [])).toEqual([[1, 3]]);
  });
  it('rejects files that are not PDFs or are encrypted', () => {
    expect(() => omr.checkPdf(Buffer.from('hello world'))).toThrow(/not a PDF/);
    expect(() => omr.checkPdf(Buffer.from('%PDF-1.7 /Encrypt 5 0 R'))).toThrow(/encrypted/);
    expect(() => omr.checkPdf(Buffer.from('%PDF-1.7 fine'))).not.toThrow();
  });
});

describe('mode for a key signature without <mode>', () => {
  it('tells A minor from C major', () => {
    // A harmonic-minor line with G#, ending on A in the bass
    const am = [57, 60, 64, 69, 68, 69, 71, 72, 64, 68, 45].map((midi, i) => ({ midi, dur: 1, measure: i < 4 ? 0 : i < 10 ? 1 : 2 }));
    const c = [48, 60, 64, 67, 72, 65, 69, 67, 71, 72, 48].map((midi, i) => ({ midi, dur: 1, measure: i < 4 ? 0 : i < 10 ? 1 : 2 }));
    expect(modeForSignature(am, 0)).toBe('minor');
    expect(modeForSignature(c, 0)).toBe('major');
  });
});

describe('joining recognised page runs', () => {
  it('shifts later parts, renumbers ids and bars, and marks the missing page', () => {
    const a = part(2, [{ start: 0, measure: 0 }, { start: 4, measure: 1, tieIds: [0] }], { suspect: [1] });
    const b = part(3, [{ start: 0, measure: 0, midi: 62 }, { start: 8, measure: 2, midi: 64 }], { suspect: [0] });
    const p = joinOmrParts([{ piece: b, sheets: [20, 22] }, { piece: a, sheets: [1, 18] }], [19]);
    expect(p.measures.map((m) => m.number)).toEqual(['1', '2', '3', '4', '5']);
    expect(p.measures.map((m) => m.start)).toEqual([0, 4, 8, 12, 16]);
    expect(p.notes.map((n) => [n.id, n.start, n.measure, n.midi])).toEqual([[0, 0, 0, 60], [1, 4, 1, 60], [2, 8, 2, 62], [3, 16, 4, 64]]);
    expect(p.notes[1].tieIds).toEqual([0]);
    expect(p.suspect).toEqual([1, 2]);
    expect(p.marks).toEqual([{ beat: 8, kind: 'text', text: '⚠ page 19 missing' }]);
    expect(p.validation![0].message).toMatch(/page 19.*bar 3/);
    expect(p.keyChanges!.length).toBe(1);
    expect(new Set(p.notes.map((n) => n.id)).size).toBe(p.notes.length);
  });
  it('returns a single part unchanged in content', () => {
    const a = part(2, [{ start: 0 }, { start: 5, measure: 1 }]);
    const p = joinOmrParts([{ piece: a, sheets: [1, 4] }]);
    expect(p.notes.map((n) => n.start)).toEqual([0, 5]);
    expect(p.marks).toBeUndefined();
  });
});
