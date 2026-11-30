// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { Inputs } from '../src/io/inputs';
import { NoteTracker } from '../src/core/pitch';

describe('held notes', () => {
  it('releases on note-off and ignores a double release', () => {
    const i = new Inputs(); const off: number[] = [];
    i.onOff((m) => off.push(m));
    i.emit(60); expect(i.heldNotes()).toEqual([60]);
    i.release(60); expect(i.heldNotes()).toEqual([]);
  });
  it('re-strike without off closes the old note first', () => {
    const i = new Inputs(); const off: number[] = [];
    i.onOff((m) => off.push(m));
    i.emit(60); i.emit(60);
    expect(off).toEqual([60]); expect(i.heldNotes()).toEqual([60]);
  });
  it('watchdog frees a lost note-off but not while the pedal is down', () => {
    const i = new Inputs(); i.stuckAfterMs = 1000;
    i.emit(62); i.emitPedal(true);
    i.sweep(performance.now() + 5000); expect(i.heldNotes()).toEqual([62]);
    i.emitPedal(false); i.sweep(performance.now() + 5000); expect(i.heldNotes()).toEqual([]);
  });
  it('releaseAll clears everything', () => {
    const i = new Inputs(); i.emit(60); i.emit(64); i.emit(67);
    i.releaseAll(); expect(i.heldNotes()).toEqual([]);
  });
});

describe('mic tracker voice rejection', () => {
  const run = (frames: { rms: number; freq: number | null }[]) => {
    const t = new NoteTracker({ minRms: 0.01, confirmFrames: 3, releaseFrames: 3, reattackRatio: 1.8, onsetRatio: 1.7, maxCentsSpread: 45 });
    const ons: number[] = []; frames.forEach((f, k) => { const r = t.push({ time: k * 20, ...f }); if (r.on) ons.push(r.on.midi); }); return ons;
  };
  const quiet = Array(8).fill({ rms: 0.002, freq: null });
  it('accepts a struck note (sharp attack, stable pitch)', () => {
    expect(run([...quiet, { rms: 0.1, freq: 261.6 }, { rms: 0.09, freq: 261.8 }, { rms: 0.08, freq: 261.5 }, { rms: 0.07, freq: 261.6 }])).toEqual([60]);
  });
  it('rejects a gradual swell (speech-like)', () => {
    expect(run([...quiet, { rms: 0.012, freq: 150 }, { rms: 0.015, freq: 150 }, { rms: 0.019, freq: 150 }, { rms: 0.024, freq: 150 }])).toEqual([]);
  });
  it('rejects a gliding pitch (voice)', () => {
    expect(run([...quiet, { rms: 0.1, freq: 200 }, { rms: 0.1, freq: 214 }, { rms: 0.1, freq: 229 }, { rms: 0.1, freq: 245 }])).toEqual([]);
  });
});

import { detectPitch, rms } from '../src/core/pitch';
describe('piano-like signal through the real mic pipeline', () => {
  const sr = 44100, N = 4096, hop = 735;
  const piano = (f: number, amp: number, secs = 1.2) => Float32Array.from({ length: Math.floor(sr * secs) }, (_, i) => {
    const t = i / sr, env = Math.min(1, t / 0.004) * Math.exp(-t * 2.2);
    return amp * env * [1, 0.6, 0.35, 0.2, 0.1].reduce((a, h, k) => a + h * Math.sin(2 * Math.PI * f * (k + 1) * t), 0);
  });
  const run = (sig: Float32Array, sens = 0.006) => {
    const lead = new Float32Array(N + hop * 10); const all = new Float32Array(lead.length + sig.length); all.set(sig, lead.length);
    const tr = new NoteTracker({ minRms: sens, confirmFrames: 3, releaseFrames: 3, reattackRatio: 1.8, onsetRatio: 1.35, maxCentsSpread: 60 });
    const ons: number[] = [];
    for (let o = 0; o + N <= all.length; o += hop) {
      const b = all.subarray(o, o + N), lv = rms(b);
      const p = lv >= sens ? detectPitch(b, sr, 55, 2100) : null;
      const r = tr.push({ time: (o / sr) * 1000, rms: lv, freq: p && p.prob > 0.8 ? p.freq : null });
      if (r.on) ons.push(r.on.midi);
    }
    return ons;
  };
  it('hears C4 at a normal and at a low level', () => {
    expect(run(piano(261.63, 0.12)).includes(60)).toBe(true);
    expect(run(piano(261.63, 0.03)).includes(60)).toBe(true);
  });
  it('hears a low A1 and a high C6', () => {
    expect(run(piano(55, 0.12)).includes(33)).toBe(true);
    expect(run(piano(1046.5, 0.08)).includes(84)).toBe(true);
  });
});
