import type { Note, Piece } from './types';
import { buildTimeMap } from './quantize';

export type Duration = number;
export interface GridEvent { start: number; duration: Duration; midi?: number; tieToNext?: boolean }
export interface DictationResult { correct: boolean; differences: { index: number; kind: 'pitch' | 'duration' | 'onset' | 'missing' | 'extra' }[] }
export function gradeDictation(expected: GridEvent[], answer: GridEvent[]): DictationResult {
  const differences: DictationResult['differences'] = [];
  const used = new Set<number>();
  expected.forEach((e, i) => {
    const j = answer.findIndex((a, k) => !used.has(k) && Math.abs(a.start - e.start) < 1e-6 && Math.abs(a.duration - e.duration) < 1e-6 && (a.midi ?? 0) === (e.midi ?? 0));
    if (j >= 0) used.add(j);
    else {
      const pitch = answer.some((a) => Math.abs(a.start - e.start) < 1e-6 && (a.midi ?? 0) === (e.midi ?? 0));
      const onset = answer.some((a) => (a.midi ?? 0) === (e.midi ?? 0) && Math.abs(a.duration - e.duration) < 1e-6);
      differences.push({ index: i, kind: pitch ? 'duration' : onset ? 'onset' : 'missing' });
    }
  });
  answer.forEach((_, i) => { if (!used.has(i)) differences.push({ index: i, kind: 'extra' }); });
  return { correct: differences.length === 0, differences };
}

export interface TimingGrade { pitch: number; timing: number; results: { expected: GridEvent; playedMidi?: number; deltaMs?: number; status: 'ok' | 'early' | 'late' | 'wrong' | 'missing' }[] }
export function gradePerformance(expected: GridEvent[], played: { midi?: number; timeMs: number }[], bpm: number, toleranceMs: number): TimingGrade {
  const used = new Set<number>(); const results: TimingGrade['results'] = [];
  for (const e of expected) {
    const target = e.start * 60000 / bpm;
    let best = -1, delta = Infinity;
    played.forEach((p, i) => { if (!used.has(i) && Math.abs(p.timeMs - target) <= toleranceMs && (p.midi === undefined || p.midi === e.midi) && Math.abs(p.timeMs - target) < Math.abs(delta)) { best = i; delta = p.timeMs - target; } });
    if (best >= 0) { used.add(best); results.push({ expected: e, playedMidi: played[best].midi, deltaMs: delta, status: Math.abs(delta) <= toleranceMs / 2 ? 'ok' : delta < 0 ? 'early' : 'late' }); }
    else {
      const wrong = played.findIndex((p, i) => !used.has(i) && Math.abs(p.timeMs - target) <= toleranceMs);
      if (wrong >= 0) used.add(wrong);
      results.push({ expected: e, playedMidi: wrong >= 0 ? played[wrong].midi : undefined, deltaMs: wrong >= 0 ? played[wrong].timeMs - target : undefined, status: wrong >= 0 ? 'wrong' : 'missing' });
    }
  }
  const pitch = results.filter((r) => r.status !== 'wrong' && r.status !== 'missing').length / Math.max(1, results.length);
  const timing = results.reduce((s, r) => s + (r.status === 'ok' ? 1 : r.status === 'early' || r.status === 'late' ? .5 : 0), 0) / Math.max(1, results.length);
  return { pitch, timing, results };
}

export function quantizePhrase(events: { midi: number; start: number; duration: number }[], beatsPerSecond?: number): GridEvent[] {
  if (!events.length) return [];
  const times = events.map((e) => e.start);
  const bps = beatsPerSecond ?? 2;
  const beats = times.map((t) => t * bps);
  const map = events.length >= 20 ? buildTimeMap(beats) : null;
  const snap = (t: number) => Math.round((map?.toBeat(t) ?? t) * 12) / 12;
  return events.map((e) => ({ start: snap(e.start * bps), duration: Math.max(1 / 6, snap(e.duration * bps)) as Duration, midi: e.midi })).sort((a, b) => a.start - b.start);
}

export function phraseToPiece(events: GridEvent[], title = 'My phrase'): Piece {
  let id = 0;
  const length = Math.max(4, ...events.map((e) => e.start + e.duration));
  const measures = Array.from({ length: Math.ceil(length / 4) }, (_, index) => ({ index, number: String(index + 1), start: index * 4, length: 4, timeSig: [4, 4] as [number, number] }));
  return { id: 'phrase-' + Date.now().toString(36), title, composer: '', source: 'musicxml', notes: events.map((e) => ({ id: id++, midi: e.midi ?? 60, start: e.start, dur: e.duration, staff: 1, voice: 1, measure: Math.floor(e.start / 4) })), measures, bpm: 90, keyFifths: 0, mode: 'major', timeSig: [4, 4] };
}
