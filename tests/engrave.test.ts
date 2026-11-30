import { describe, it, expect } from 'vitest';
import { stemUp, stemTip, beamLine, displacedHeads, beamBeatLength } from '../src/core/engrave';
const sp = 10;
describe('engraving rules', () => {
  it('stem direction follows the note furthest from the middle line', () => {
    expect(stemUp([0, 1, 6])).toBe(true);   // far low note
    expect(stemUp([4])).toBe(false);        // middle line: down
    expect(stemUp([7, 8, 2])).toBe(false);  // far high note
    expect(stemUp([2, 6])).toBe(false);     // tie: down
  });
  it('single stems are 3.5 spaces, longer to reach the middle line', () => {
    const mid = 100;
    expect(stemTip(96, false, sp, mid)).toBe(131);       // note near the middle line, stem down
    expect(stemTip(40, false, sp, mid)).toBe(100);       // high note above the staff: stem reaches the middle line
  });
  it('beam: flat when an inner note pokes out, slope capped, stems >= 3 spaces', () => {
    const xs = [0, 20, 40, 60];
    let b = beamLine(xs, [100, 80, 100, 100], true, sp, 150);
    expect(b.slope).toBe(0);
    b = beamLine(xs, [200, 180, 160, 100], true, sp, 150);
    expect(Math.abs(b.slope * 60)).toBeLessThanOrEqual(sp * 1.25 + 1e-9);
    [200, 180, 160, 100].forEach((e, k) => expect(e - (b.b0 + b.slope * xs[k])).toBeGreaterThanOrEqual(sp * 3 - 1e-6));
  });
  it('tiny rises are levelled and slopes snap to quarter spaces', () => {
    expect(beamLine([0, 40], [100, 103], true, sp, 150).slope).toBe(0);
    const r = beamLine([0, 40], [100, 88], true, sp, 150).slope * 40;
    expect(Math.abs(r / (sp * 0.25) - Math.round(r / (sp * 0.25)))).toBeLessThan(1e-9);
  });
  it('seconds in a chord are displaced', () => {
    expect([...displacedHeads([2, 3], true)]).toEqual([1]);
    expect([...displacedHeads([2, 3], false)]).toEqual([0]);
    expect([...displacedHeads([2, 4, 6], true)]).toEqual([]);
    expect([...displacedHeads([2, 3, 4], true)]).toEqual([1]);
  });
  it('compound metre beams by the dotted quarter', () => { expect(beamBeatLength(6, 8)).toBe(1.5); expect(beamBeatLength(4, 4)).toBe(1); expect(beamBeatLength(2, 4)).toBe(1); });
});
