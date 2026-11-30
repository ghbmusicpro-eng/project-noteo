import { describe, it, expect } from 'vitest';
import { PracticeSession } from '../src/ui/session';
import { assistFor } from '../src/core/ranks';
import { LIBRARY } from '../src/core/library';
import type { PlayedEvent } from '../src/core/types';

const ode = LIBRARY.find((p) => p.id === 'ode-to-joy')!;
const play = (ps: PracticeSession, t0: number, mutate?: (n: { midi: number; time: number }, i: number) => { midi: number; time: number } | null): PlayedEvent[] => {
  const spb = 60000 / ps.bpm, r = ps.region;
  return ps.notesInRegion().map((n, i) => ({ midi: n.midi, time: t0 + (n.start - r.startBeat) * spb })).map((e, i) => mutate ? mutate(e, i) : e).filter(Boolean) as PlayedEvent[];
};

describe('practice session', () => {
  it('progresses through the plan on clean runs', () => {
    const ps = new PracticeSession(ode, assistFor('intermediate'));
    expect(ps.plan.length).toBeGreaterThan(3);
    const first = ps.region;
    for (let i = 0; i < ps.loop.passesRequired; i++) {
      const out = ps.submit(ps.evaluate(play(ps, 1000), 1000));
      if (i < ps.loop.passesRequired - 1) expect(out.message).toBe('again');
    }
    expect(ps.stepIdx).toBe(1);
    expect(ps.region.startBeat).not.toBe(first.startBeat);
  });
  it('isolates the faulty bars into a focus loop and eases the tempo after repeated failures', () => {
    const ps = new PracticeSession(ode, assistFor('intermediate'));
    ps.setSize(4); // 4-bar section
    const bad = (e: { midi: number; time: number }, i: number) => (i >= 8 && i <= 11 ? { ...e, midi: e.midi + 1 } : e);
    const out = ps.submit(ps.evaluate(play(ps, 0, bad), 0));
    expect(out.focusStarted).not.toBeNull();
    expect(ps.focus!.lastMeasure - ps.focus!.firstMeasure).toBeLessThan(2);
    expect(ps.region.startBeat).toBe(ps.focus!.startBeat);
    // two failures slow the tempo
    ps.submit(ps.evaluate([], 0));
    const o2 = ps.submit(ps.evaluate([], 0));
    expect(o2.message).toBe('slower');
    expect(ps.bpm).toBeLessThan(ps.targetBpm);
    // clearing the focus loop returns to the section
    let ended = false;
    for (let i = 0; i < 12 && !ended; i++) ended = ps.submit(ps.evaluate(play(ps, 0), 0)).focusEnded;
    expect(ended).toBe(true);
    expect(ps.focus).toBeNull();
  });
  it('supports custom selections and hand filtering', () => {
    const ps = new PracticeSession(ode, assistFor('advanced'));
    ps.setCustom(5, 2);
    expect(ps.plan.length).toBe(1);
    expect(ps.region).toMatchObject({ firstMeasure: 2, lastMeasure: 5 });
    ps.hand = 2;
    expect(ps.notesInRegion().every((n) => n.staff === 2)).toBe(true);
  });
});
