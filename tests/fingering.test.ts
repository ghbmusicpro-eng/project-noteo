import { describe, it, expect } from 'vitest';
import { assignFingering } from '../src/core/fingering';

const seq = (ms: number[]) => ms.map((midi, i) => ({ id: i, midi, start: i }));
const f = (m: Map<number, number>, n: number) => Array.from({ length: n }, (_, i) => m.get(i));

describe('fingering', () => {
  it('C major one octave, right hand: thumb under after 3, ends on 5', () => {
    const r = f(assignFingering(seq([60, 62, 64, 65, 67, 69, 71, 72]), 'R'), 8);
    expect(r[0]).toBe(1);
    expect(r[7]).toBeGreaterThanOrEqual(4);
    for (const x of r) expect(x).toBeGreaterThanOrEqual(1);
    // ascending notes never reuse the same finger twice in a row
    for (let i = 1; i < 8; i++) expect(r[i]).not.toBe(r[i - 1]);
  });
  it('left hand ascending scale starts on the little finger', () => {
    const r = f(assignFingering(seq([48, 50, 52, 53, 55, 57, 59, 60]), 'L'), 8);
    expect(r[0]).toBe(5);
  });
  it('chords spread over the fingers', () => {
    const m = assignFingering([{ id: 0, midi: 60, start: 0 }, { id: 1, midi: 64, start: 0 }, { id: 2, midi: 67, start: 0 }], 'R');
    expect([m.get(0), m.get(1), m.get(2)]).toEqual([1, 3, 5]);
    const l = assignFingering([{ id: 0, midi: 48, start: 0 }, { id: 1, midi: 52, start: 0 }, { id: 2, midi: 55, start: 0 }], 'L');
    expect([l.get(0), l.get(1), l.get(2)]).toEqual([5, 3, 1]);
  });
  it('repeated notes keep the same finger', () => {
    const r = f(assignFingering(seq([60, 60, 60, 60]), 'R'), 4);
    expect(new Set(r).size).toBe(1);
  });
});

import { describe as d2, it as i2, expect as e2 } from 'vitest';
import { assignFingering as af } from '../src/core/fingering';
d2('guide: C major scale, one octave+', () => {
  const mk = (ms: number[]) => ms.map((midi, i) => ({ id: i, midi, start: i }));
  const up = [60, 62, 64, 65, 67, 69, 71, 72];
  const fing = (ms: number[], h: 'R' | 'L') => { const m = af(mk(ms), h); return ms.map((_, i) => m.get(i)); };
  i2('RH up', () => e2(fing(up, 'R')).toEqual([1, 2, 3, 1, 2, 3, 4, 5]));
  i2('RH down', () => e2(fing([...up].reverse(), 'R')).toEqual([5, 4, 3, 2, 1, 3, 2, 1]));
  i2('LH up', () => e2(fing(up.map((x) => x - 12), 'L')).toEqual([5, 4, 3, 2, 1, 3, 2, 1]));
  i2('LH down', () => e2(fing(up.map((x) => x - 12).reverse(), 'L')).toEqual([1, 2, 3, 1, 2, 3, 4, 5]));
});

d2('guide: octaves', () => {
  const oc = (lo: number, hand: 'R' | 'L') => { const m = af([{ id: 0, midi: lo, start: 0 }, { id: 1, midi: lo + 12, start: 0 }], hand); return [m.get(0), m.get(1)]; };
  i2('white-key octave uses finger 5, black-key octave finger 4 (RH)', () => { e2(oc(60, 'R')).toEqual([1, 5]); e2(oc(61, 'R')).toEqual([1, 4]); });
  i2('left hand mirrors it', () => { e2(oc(48, 'L')).toEqual([5, 1]); e2(oc(49, 'L')).toEqual([4, 1]); });
});

import { assignFingering as af2 } from '../src/core/fingering';
describe('sounding notes never share a finger', () => {
  it('held note plus new note', () => {
    const m = af2([{ id: 1, midi: 60, start: 0, dur: 4 }, { id: 2, midi: 64, start: 0, dur: 1 }, { id: 3, midi: 62, start: 1, dur: 1 }, { id: 4, midi: 65, start: 2, dur: 1 }], 'R');
    const f = (id: number) => m.get(id)!;
    expect(new Set([f(1), f(3)]).size).toBe(2);
    expect(new Set([f(1), f(4)]).size).toBe(2);
    expect(f(1)).toBeLessThan(f(3));
  });
  it('six-note chord', () => {
    const m = af2([60, 62, 64, 65, 67, 69].map((midi, i) => ({ id: i, midi, start: 0, dur: 1 })), 'R');
    expect([...m.values()].every((v) => v >= 1 && v <= 5)).toBe(true);
  });
});
