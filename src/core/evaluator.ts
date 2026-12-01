import type { Note, Piece, PlayedEvent } from './types';

export type NoteStatus = 'perfect' | 'good' | 'early' | 'late' | 'missed' | 'wrong';

export interface Tolerances {
  /** within this many ms the note counts as perfectly on time */
  perfect: number;
  /** still considered correct rhythm */
  good: number;
  /** beyond this a matching note is flagged early/late (up to matchWindow) */
  matchWindow: number;
}

export interface LevelPreset {
  id: string;
  tol: Tolerances;
  requireTiming: boolean;
  passPitch: number;
  passRhythm: number;
}

export const PRESETS: Record<string, LevelPreset> = {
  rookie: { id: 'rookie', tol: { perfect: 90, good: 180, matchWindow: 450 }, requireTiming: false, passPitch: 0.8, passRhythm: 0 },
  apprentice: { id: 'apprentice', tol: { perfect: 80, good: 150, matchWindow: 400 }, requireTiming: true, passPitch: 0.85, passRhythm: 0.55 },
  intermediate: { id: 'intermediate', tol: { perfect: 65, good: 120, matchWindow: 350 }, requireTiming: true, passPitch: 0.9, passRhythm: 0.7 },
  advanced: { id: 'advanced', tol: { perfect: 55, good: 100, matchWindow: 320 }, requireTiming: true, passPitch: 0.93, passRhythm: 0.78 },
  pro: { id: 'pro', tol: { perfect: 45, good: 85, matchWindow: 300 }, requireTiming: true, passPitch: 0.95, passRhythm: 0.85 },
  virtuoso: { id: 'virtuoso', tol: { perfect: 40, good: 70, matchWindow: 280 }, requireTiming: true, passPitch: 0.97, passRhythm: 0.9 },
  maestro: { id: 'maestro', tol: { perfect: 30, good: 55, matchWindow: 250 }, requireTiming: true, passPitch: 0.98, passRhythm: 0.94 },
};

export interface EvalOptions {
  bpm: number;
  /** ms timestamp on the played-events clock that corresponds to regionStartBeat */
  t0: number;
  regionStartBeat: number;
  regionEndBeat: number;
  preset: LevelPreset;
  /** limit evaluation to one hand */
  hand?: 1 | 2 | 'both';
}

export interface NoteResult {
  note: Note;
  status: NoteStatus;
  /** played minus expected, in ms (positive = late) */
  deltaMs: number | null;
  playedMidi?: number;
  /** key velocity of the matching played note (0..1), when the input reports it */
  velocity?: number;
}

export interface Fault {
  measure: number;
  beatInMeasure: number;
  kind: 'early' | 'late' | 'wrong' | 'missed';
  deltaMs?: number;
  expectedMidi: number;
  playedMidi?: number;
}

export interface EvalReport {
  results: NoteResult[];
  extras: PlayedEvent[];
  pitchAccuracy: number;
  rhythmScore: number;
  overall: number;
  avgAbsDeltaMs: number;
  /** ms of drift per beat: positive = dragging, negative = rushing */
  driftMsPerBeat: number;
  trend: 'steady' | 'rushing' | 'dragging';
  faults: Fault[];
  faultMeasures: number[];
  passed: boolean;
  /** dynamics and pedal, filled in by the practice screen (see core/expression.ts) */
  expression?: import('./expression').ExpressionReport;
}

export function expectedTime(note: Note, o: Pick<EvalOptions, 'bpm' | 't0' | 'regionStartBeat'>): number {
  return o.t0 + ((note.start - o.regionStartBeat) * 60000) / o.bpm;
}

export function evaluate(piece: Piece, played: PlayedEvent[], o: EvalOptions): EvalReport {
  const win = o.preset.tol.matchWindow;
  const expected = piece.notes
    .filter((n) => n.start >= o.regionStartBeat - 1e-6 && n.start < o.regionEndBeat - 1e-6 && (!o.hand || o.hand === 'both' || n.staff === o.hand))
    .sort((a, b) => a.start - b.start || a.midi - b.midi);
  const events = [...played].sort((a, b) => a.time - b.time);
  const used = new Array(events.length).fill(false);
  const results: NoteResult[] = expected.map((note) => ({ note, status: 'missed' as NoteStatus, deltaMs: null }));

  // pass 1: right pitch, closest in time
  expected.forEach((note, i) => {
    const et = expectedTime(note, o);
    let best = -1, bestD = Infinity;
    events.forEach((e, j) => {
      if (used[j] || e.midi !== note.midi) return;
      const d = Math.abs(e.time - et);
      if (d <= win && d < bestD) { best = j; bestD = d; }
    });
    if (best >= 0) {
      used[best] = true;
      const delta = events[best].time - et;
      const ad = Math.abs(delta);
      results[i] = {
        note,
        deltaMs: delta,
        playedMidi: note.midi,
        velocity: events[best].velocity,
        status: ad <= o.preset.tol.perfect ? 'perfect' : ad <= o.preset.tol.good ? 'good' : delta < 0 ? 'early' : 'late',
      };
    }
  });
  // pass 2: wrong pitch near the expected time
  expected.forEach((note, i) => {
    if (results[i].status !== 'missed') return;
    const et = expectedTime(note, o);
    let best = -1, bestD = Infinity;
    events.forEach((e, j) => {
      if (used[j]) return;
      const d = Math.abs(e.time - et);
      if (d <= win && d < bestD) { best = j; bestD = d; }
    });
    if (best >= 0) {
      used[best] = true;
      results[i] = { note, status: 'wrong', deltaMs: events[best].time - et, playedMidi: events[best].midi };
    }
  });
  // notes an ornament asks for are not mistakes: tremolo repeats, trill/mordent/turn neighbours,
  // grace notes just before the main note
  const msPerBeat = 60000 / o.bpm;
  expected.forEach((note) => {
    const ornament = note.trem || note.trill || note.mord || note.turn || note.grace?.length;
    if (!ornament) return;
    const et = expectedTime(note, o);
    const allowed = new Set([note.midi, note.upper, note.lower, ...(note.grace ?? [])].filter((x): x is number => typeof x === 'number'));
    const from = et - (note.grace?.length ? Math.min(400, msPerBeat) : win), to = et + note.dur * msPerBeat;
    events.forEach((e, j) => { if (!used[j] && allowed.has(e.midi) && e.time >= from && e.time <= to) used[j] = true; });
  });
  const extras = events.filter((_, j) => !used[j] && events[j].time >= o.t0 - win);

  const n = Math.max(1, expected.length);
  const correct = results.filter((r) => r.playedMidi === r.note.midi && r.status !== 'wrong').length;
  const pitchAccuracy = expected.length ? correct / n : 1;

  const timingScore = (r: NoteResult) => {
    if (r.status === 'perfect') return 1;
    if (r.status === 'good') return 0.8;
    if (r.status === 'early' || r.status === 'late') return Math.max(0, 1 - Math.abs(r.deltaMs ?? 0) / win) * 0.55;
    return 0;
  };
  const rhythmScore = expected.length ? results.reduce((s, r) => s + timingScore(r), 0) / n : 1;
  const matched = results.filter((r) => r.deltaMs !== null && r.status !== 'wrong');
  const avgAbs = matched.length ? matched.reduce((s, r) => s + Math.abs(r.deltaMs!), 0) / matched.length : 0;

  // drift = slope of delta against beat position
  let drift = 0;
  if (matched.length >= 4) {
    const xs = matched.map((r) => r.note.start), ys = matched.map((r) => r.deltaMs!);
    const mx = xs.reduce((a, b) => a + b, 0) / xs.length, my = ys.reduce((a, b) => a + b, 0) / ys.length;
    let num = 0, den = 0;
    xs.forEach((x, i) => { num += (x - mx) * (ys[i] - my); den += (x - mx) ** 2; });
    drift = den ? num / den : 0;
  }
  const trend = Math.abs(drift) < 8 ? 'steady' : drift < 0 ? 'rushing' : 'dragging';

  const faults: Fault[] = [];
  for (const r of results) {
    const m = piece.measures[r.note.measure];
    const base = { measure: r.note.measure, beatInMeasure: r.note.start - (m?.start ?? 0), expectedMidi: r.note.midi, playedMidi: r.playedMidi, deltaMs: r.deltaMs ?? undefined };
    if (r.status === 'wrong') faults.push({ ...base, kind: 'wrong' });
    else if (r.status === 'missed') faults.push({ ...base, kind: 'missed' });
    else if (r.status === 'early' || r.status === 'late') faults.push({ ...base, kind: r.status });
  }
  const counts = new Map<number, number>();
  faults.forEach((f) => counts.set(f.measure, (counts.get(f.measure) ?? 0) + 1));
  const faultMeasures = [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0]).map(([m]) => m);

  const penalty = Math.min(0.2, extras.length * 0.02);
  const overall = Math.max(0, pitchAccuracy * (o.preset.requireTiming ? 0.6 : 1) + (o.preset.requireTiming ? rhythmScore * 0.4 : 0) - penalty);
  const passed = pitchAccuracy >= o.preset.passPitch && (!o.preset.requireTiming || rhythmScore >= o.preset.passRhythm);

  return { results, extras, pitchAccuracy, rhythmScore, overall, avgAbsDeltaMs: avgAbs, driftMsPerBeat: drift, trend, faults, faultMeasures, passed };
}

/** The bar range worth rehearsing next: the worst measure, widened by one neighbour if short. */
export function weakestSpan(report: EvalReport, piece: Piece, maxBars = 2): { startMeasure: number; endMeasure: number } | null {
  if (!report.faultMeasures.length) return null;
  const worst = report.faultMeasures[0];
  const faultSet = new Set(report.faultMeasures);
  let a = worst, b = worst;
  while (b - a + 1 < maxBars) {
    if (faultSet.has(b + 1) && b + 1 < piece.measures.length) b++;
    else if (faultSet.has(a - 1) && a - 1 >= 0) a--;
    else break;
  }
  return { startMeasure: a, endMeasure: b };
}

/** Beginner "wait mode": the piece waits for the right notes, no timing. */
export class WaitSession {
  private groups: number[][];
  private pos = 0;
  private held = new Set<number>();
  mistakes = 0;
  constructor(notes: Note[]) {
    const sorted = [...notes].sort((a, b) => a.start - b.start || a.midi - b.midi);
    const map = new Map<number, number[]>();
    for (const n of sorted) {
      const k = Math.round(n.start * 1000);
      map.set(k, [...(map.get(k) ?? []), n.midi]);
    }
    this.groups = [...map.entries()].sort((a, b) => a[0] - b[0]).map(([, v]) => v);
  }
  get done() { return this.pos >= this.groups.length; }
  get position() { return this.pos; }
  get total() { return this.groups.length; }
  get expected(): number[] { return this.groups[this.pos] ?? []; }
  press(midi: number): { correct: boolean; advanced: boolean; done: boolean } {
    if (this.done) return { correct: false, advanced: false, done: true };
    const exp = this.groups[this.pos];
    if (!exp.includes(midi)) {
      this.mistakes++;
      this.held.clear();
      return { correct: false, advanced: false, done: false };
    }
    this.held.add(midi);
    if (exp.every((m) => this.held.has(m))) {
      this.pos++;
      this.held.clear();
      return { correct: true, advanced: true, done: this.done };
    }
    return { correct: true, advanced: false, done: false };
  }
}
