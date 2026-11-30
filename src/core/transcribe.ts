import { detectPitch, rms } from './pitch';
import type { GridEvent } from './training';

/** Monophonic audio-to-events. Frame timestamps are retained for honest timing feedback. */
export function transcribeMonophonic(samples: Float32Array, sampleRate: number): GridEvent[] {
  const window = 4096, hop = Math.round(sampleRate * .04);
  const frames: { midi: number | null; time: number; amp: number }[] = [];
  for (let at = 0; at + window <= samples.length; at += hop) {
    const buf = samples.slice(at, at + window);
    const p = rms(buf) > .005 ? detectPitch(buf, sampleRate, 55, 2100) : null;
    frames.push({ midi: p && p.prob > .8 ? Math.round(69 + 12 * Math.log2(p.freq / 440)) : null, time: at / sampleRate, amp: rms(buf) });
  }
  const events: GridEvent[] = [];
  let current: { midi: number; start: number; last: number } | null = null;
  for (const f of frames) {
    if (current && f.midi !== current.midi) {
      events.push({ start: current.start, duration: Math.max(.04, f.time - current.start), midi: current.midi });
      current = null;
    }
    if (f.midi !== null && !current) current = { midi: f.midi, start: f.time, last: f.time };
    if (current) current.last = f.time;
  }
  if (current) events.push({ start: current.start, duration: Math.max(.04, current.last + hop / sampleRate - current.start), midi: current.midi });
  if (events.length < 2) return events;
  const gaps = events.slice(1).map((e, i) => e.start - events[i].start).filter((x) => x > .08).sort((a, b) => a - b);
  const quarter = Math.max(.2, gaps[Math.floor(gaps.length / 2)] || .5);
  return events.map((e) => ({ ...e, start: e.start / quarter, duration: Math.max(.25, Math.round(e.duration / quarter * 12) / 12) })).map((e) => ({ ...e, start: Math.round(e.start * 12) / 12 }));
}
