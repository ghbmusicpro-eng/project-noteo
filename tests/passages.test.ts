import { describe, expect, it } from 'vitest';
import { splitPassages } from '../src/core/passages';
import type { Piece } from '../src/core/types';
const piece = (n: number, pickup = false): Piece => ({ id: 'p', title: 'p', composer: '', source: 'midi', bpm: 100, keyFifths: 0, mode: 'major', timeSig: [4, 4], notes: [],
  measures: Array.from({ length: n }, (_, i) => ({ index: i, number: String(pickup ? i : i + 1), start: i * 4, length: 4, timeSig: [4, 4] as [number, number] })) });
describe('splitting a piece into passages', () => {
  it('cuts 4-bar passages and merges a lone last bar', () => {
    expect(splitPassages(piece(8)).map((p) => p.label)).toEqual(['1–4', '5–8']);
    expect(splitPassages(piece(9)).map((p) => p.label)).toEqual(['1–4', '5–9']);
    expect(splitPassages(piece(10)).map((p) => p.label)).toEqual(['1–4', '5–8', '9–10']);
  });
  it('keeps a pickup bar with the first passage and clamps the size', () => {
    expect(splitPassages(piece(9, true))[0].label).toBe('0–4');
    expect(splitPassages(piece(6), 9).length).toBe(2);
    expect(splitPassages(piece(4), 1).map((p) => p.label)).toEqual(['1–2', '3–4']);
  });
});
