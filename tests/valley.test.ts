import { describe, expect, it } from 'vitest';
import { PLACES } from '../src/ui/looks';
import { valley } from '../src/ui/valley';

describe('the valley', () => {
  for (let turn = 0; turn < 11; turn++) it(`world ${turn + 1}: twelve levels that can be tapped, and Noto beside them`, () => {
    const land = valley('t', PLACES[turn % PLACES.length], { turn, extra: turn % 2 ? 330 : 12, bass: turn === 2 });
    expect(land.spots).toHaveLength(12);
    expect(land.svg + decodeURIComponent(land.leaf + land.bloom)).not.toMatch(/NaN|undefined|Infinity/);
    land.spots.forEach((p, i) => {
      expect(p.x).toBeGreaterThan(60); expect(p.x).toBeLessThan(330); expect(p.y).toBeLessThan(land.height - 150);
      if (i) expect(Math.hypot(p.x - land.spots[i - 1].x, p.y - land.spots[i - 1].y)).toBeGreaterThan(74);
      const n = land.beside(i); expect(n.x).toBeGreaterThan(44); expect(n.x).toBeLessThan(346);
      for (const q of land.spots) expect(Math.hypot((q.x - n.x) / 60, (q.y - n.y) / 55)).toBeGreaterThan(1);
    });
  });
});
