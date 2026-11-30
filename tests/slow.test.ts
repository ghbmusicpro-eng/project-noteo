import { describe, it, expect } from 'vitest';
import { PracticeLoop } from '../src/core/practice';
import type { EvalReport } from '../src/core/evaluator';

const rep = (passed: boolean) => ({ passed, overall: passed ? 1 : 0.3 }) as unknown as EvalReport;

describe('slow catch-up', () => {
  it('slows after N misses, needs 2 clean slow runs, then returns to full tempo', () => {
    const loop = new PracticeLoop({ passesRequired: 2, targetBpm: 100, minTempoPct: 0.5, slow: { after: 4, pct: 0.5 } });
    for (let i = 0; i < 3; i++) loop.record(rep(false));
    const r = loop.record(rep(false));
    expect(r.message).toBe('slow');
    expect(loop.bpm).toBe(50);
    expect(loop.record(rep(true)).message).toBe('again');
    expect(loop.bpm).toBe(50);
    expect(loop.record(rep(true)).message).toBe('normal');
    expect(loop.bpm).toBe(100);
  });
  it('a miss during slow practice resets the clean count', () => {
    const loop = new PracticeLoop({ passesRequired: 2, targetBpm: 100, minTempoPct: 0.5, slow: { after: 4, pct: 0.5 } });
    for (let i = 0; i < 4; i++) loop.record(rep(false));
    loop.record(rep(true)); loop.record(rep(false));
    expect(loop.record(rep(true)).message).toBe('again');
    expect(loop.record(rep(true)).message).toBe('normal');
  });
  it('is off when not configured', () => {
    const loop = new PracticeLoop({ passesRequired: 2, targetBpm: 100, minTempoPct: 0.5 });
    for (let i = 0; i < 6; i++) expect(loop.record(rep(false)).message).not.toBe('slow');
  });
});
