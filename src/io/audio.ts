/** Web Audio: plays notes with the recorded piano (see sampler.ts) and a metronome click. A small synth is kept for when the samples cannot be read. */
let ctx: AudioContext | null = null;
let master: GainNode | null = null;

let recording = false;
/** iPhone and iPad: tells the system whether the app only plays, or also listens to the microphone. */
export function soundSession(type: 'playback' | 'play-and-record'): void {
  recording = type === 'play-and-record';
  const session = (navigator as unknown as { audioSession?: { type: string } }).audioSession;
  try { if (session) session.type = type; } catch { /* older browser */ }
}

export function audio(): AudioContext {
  if (!ctx) {
    ctx = new AudioContext({ latencyHint: 'interactive' });
    // iPhone: heard even when the ring switch is on silent, like a music app
    if (!recording) soundSession('playback');
    // phones start the sound only from a touch, and cut it when the app goes to the background
    const wake = () => { if (ctx && ctx.state !== 'running' && ctx.state !== 'closed') void ctx.resume(); };
    for (const e of ['pointerdown', 'pointerup', 'keydown']) document.addEventListener(e, wake, true);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) wake(); });
    master = ctx.createGain();
    master.gain.value = 0.7;
    // a soft limiter keeps chords and pedalled notes from clipping
    const lim = ctx.createDynamicsCompressor();
    lim.threshold.value = -12; lim.knee.value = 8; lim.ratio.value = 20; lim.attack.value = 0.002; lim.release.value = 0.2;
    master.connect(lim).connect(ctx.destination);
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

export const masterNode = (): GainNode => { audio(); return master!; };

export const midiHz = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

let voices = 0;
const MAX_VOICES = 24;

import { expandOrnaments, type OrnNote } from '../core/ornaments';
import { chordGain } from '../core/loudness';
import type { Warp } from '../core/tempo';
import { sampler } from './sampler';

export function playNote(midi: number, when = 0, dur = 0.8, vel = 0.7): void {
  if (sampler.ready) { sampler.noteOn(midi, vel, when, dur); return; }
  if (!sampler.failed) { sampler.whenReady(() => { if (sampler.ready) sampler.noteOn(midi, vel, when, dur); }); return; }
  if (voices >= MAX_VOICES) return;
  const c = audio();
  const t = c.currentTime + Math.max(0, when);
  const f = midiHz(midi);
  const g = c.createGain();
  const len = Math.min(2.5, Math.max(0.25, dur));
  const peak = 0.2 * vel;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + 0.008);
  g.gain.exponentialRampToValueAtTime(peak * 0.35, t + 0.25);
  g.gain.exponentialRampToValueAtTime(0.0001, t + len + 0.25);
  g.connect(master!);
  voices++;
  [[1, 1], [2, 0.35]].forEach(([mult, amp], i) => {
    const o = c.createOscillator();
    o.type = 'sine';
    o.frequency.value = f * mult;
    const og = c.createGain();
    og.gain.value = amp;
    o.connect(og).connect(g);
    o.start(t);
    o.stop(t + len + 0.3);
    if (i === 1) o.onended = () => { voices--; g.disconnect(); };
  });
}

export type MetroSound = 'click' | 'cowbell' | 'pulse';
let metroKind: MetroSound = 'click';
export const setMetroSound = (k: MetroSound) => { metroKind = k; };

/** One metronome tick in the chosen sound: a sharp click, a cowbell, or a soft low pulse. */
export function click(when = 0, accent = false, kind: MetroSound = metroKind): void {
  const c = audio();
  const t = c.currentTime + Math.max(0, when);
  const g = c.createGain();
  g.connect(master!);
  if (kind === 'cowbell') {
    // classic two-square-wave cowbell through a band-pass filter
    const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = accent ? 900 : 780; bp.Q.value = 1.2;
    bp.connect(g);
    for (const f of accent ? [587, 880] : [540, 800]) { const o = c.createOscillator(); o.type = 'square'; o.frequency.value = f; o.connect(bp); o.start(t); o.stop(t + 0.28); }
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(accent ? 0.5 : 0.34, t + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.26);
  } else if (kind === 'pulse') {
    // soft low thump, like a heartbeat
    const o = c.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(accent ? 190 : 140, t); o.frequency.exponentialRampToValueAtTime(accent ? 90 : 60, t + 0.12);
    o.connect(g);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(accent ? 0.9 : 0.6, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
    o.start(t); o.stop(t + 0.2);
  } else {
    const o = c.createOscillator(); o.type = 'square';
    o.frequency.value = accent ? 1600 : 1000;
    o.connect(g);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(accent ? 0.22 : 0.14, t + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
    o.start(t); o.stop(t + 0.06);
  }
}

let seqTimer = 0;
export function stopSequence(): void { clearInterval(seqTimer); seqTimer = 0; }

/** Plays notes (beats -> seconds at bpm) with a short look-ahead so dense pieces never flood the audio graph. Returns total seconds. */
export interface SeqMetro { on: () => boolean; unit: number; perBar: number; beatOffset: number }
export function playSequence(rawNotes: OrnNote[], bpm: number, onEnd?: () => void, metro?: SeqMetro, tempo?: { warp: Warp; base: number }): number {
  stopSequence();
  const spb = 60 / bpm;
  const notes = expandOrnaments(rawNotes);
  const sorted = [...notes].sort((a, b) => a.start - b.start);
  // how many notes are struck together, for chord loudness compensation
  const together = new Map<number, number>();
  for (const n of sorted) { const k = Math.round(n.start * 50); together.set(k, (together.get(k) ?? 0) + 1); }
  // seconds from the start of playback for a beat, following the rit./accel. curve when there is one
  const w0 = tempo ? tempo.warp.w(tempo.base) : 0;
  const sec = (b: number) => (tempo ? tempo.warp.w(tempo.base + b) - w0 : b) * spb;
  const c = audio();
  const t0 = c.currentTime + 0.08;
  let i = 0;
  let nextTick = metro ? Math.ceil((metro.beatOffset - 1e-9) / metro.unit) * metro.unit - metro.beatOffset : 0;
  const end = sorted.length ? Math.max(...sorted.map((n) => sec(n.start + n.dur))) : 0;
  const pump = () => {
    const horizon = c.currentTime + 0.4 - t0;
    while (i < sorted.length && sec(sorted[i].start) <= horizon) {
      const n = sorted[i++];
      playNote(n.midi, t0 + sec(n.start) - c.currentTime, (sec(n.start + n.dur) - sec(n.start)) * (n.len ?? (n.stac ? 0.5 : 1)), (n.vel ?? 0.7) * chordGain(together.get(Math.round(n.start * 50)) ?? 1));
    }
    if (metro) while (sec(nextTick) <= horizon) {
      if (metro.on()) click(t0 + sec(nextTick) - c.currentTime, Math.round((metro.beatOffset + nextTick) / metro.unit) % Math.round(metro.perBar / metro.unit) === 0);
      nextTick += metro.unit;
    }
    if (i >= sorted.length && c.currentTime - t0 > end) { stopSequence(); onEnd?.(); }
  };
  pump();
  seqTimer = window.setInterval(pump, 100);
  return end;
}

/** Seconds between a sound being scheduled and being heard (output buffer), used to keep the screen in step with the speakers. */
export function outputDelay(): number { const c = audio(); return c.outputLatency || c.baseLatency || 0; }
