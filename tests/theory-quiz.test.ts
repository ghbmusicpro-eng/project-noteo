import { describe, expect, it } from 'vitest';
import { above, name, makeQuiz, type Topic } from '../src/core/theory-quiz';

describe('theory quiz spelling', () => {
  it('spells by letter first', () => {
    expect(name(above({ l: 1, a: 0 }, 2, 4), 'en')).toBe('F♯');   // major 3rd above D
    expect(name(above({ l: 6, a: -1 }, 2, 4), 'en')).toBe('D');   // major 3rd above B♭
    expect(name(above({ l: 4, a: 0 }, 6, 11), 'fr')).toBe('Fa♯'); // major 7th above Sol
    expect(name(above({ l: 2, a: -1 }, 2, 3), 'en')).toBe('G♭');  // minor 3rd above E♭
  });
  it('every question has its answer among 2-4 distinct options and an explanation', () => {
    for (const topic of ['intervals', 'chords', 'scales', 'keys'] as Topic[]) for (let lv = 0; lv < 3; lv++) for (let i = 0; i < 40; i++) {
      const q = makeQuiz(topic, 'en', lv);
      expect(q.options).toContain(q.answer);
      expect(new Set(q.options).size).toBe(q.options.length);
      expect(q.options.length).toBeGreaterThanOrEqual(2);
      expect(q.explain.length).toBeGreaterThan(10);
    }
  });
});
