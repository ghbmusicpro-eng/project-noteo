import type { Piece, Chunk, PlayedEvent } from '../core/types';
import { makeChunks, buildPlan, chunkFromSelection, recommendSize, makeChunk, type ChunkSize, type PlanStep } from '../core/chunker';
import { evaluate, weakestSpan, WaitSession, PRESETS, type EvalReport } from '../core/evaluator';
import { PracticeLoop, type LoopMessage } from '../core/practice';
import type { Assist } from '../core/ranks';

export interface Region { startBeat: number; endBeat: number; label: string; firstMeasure: number; lastMeasure: number }

/** Practice state machine for one piece: plan → step region → (optional) focus loop on the weakest bars. */
export class PracticeSession {
  size: ChunkSize = 'auto';
  custom: { a: number; b: number } | null = null;
  chunks: Chunk[] = [];
  plan: PlanStep[] = [];
  stepIdx = 0;
  loop!: PracticeLoop;
  focus: Region | null = null;
  targetBpm: number;
  hand: 1 | 2 | 'both' = 'both';
  scores: number[] = [];
  finished = false;
  clearedSteps = 0;

  constructor(public piece: Piece, public assist: Assist, bpm = piece.bpm) {
    this.targetBpm = bpm;
    this.rebuild();
  }

  get suggestedSize(): 1 | 2 { return recommendSize(this.piece, 0); }

  setSize(size: ChunkSize) { this.size = size; this.custom = null; this.rebuild(); }
  setCustom(a: number, b: number) {
    this.custom = { a: Math.min(a, b), b: Math.max(a, b) };
    this.rebuild();
  }

  rebuild() {
    if (this.custom) {
      this.chunks = [chunkFromSelection(this.piece, this.custom.a, this.custom.b)];
    } else {
      const sz = this.size === 'auto' ? (this.assist.defaultChunk === 'auto' ? 'auto' : this.assist.defaultChunk) : this.size;
      this.chunks = makeChunks(this.piece, sz);
    }
    this.plan = buildPlan(this.chunks);
    this.stepIdx = 0;
    this.focus = null;
    this.finished = false;
    this.scores = [];
    this.clearedSteps = 0;
    this.newLoop(false);
  }

  slowOpts?: { after: number; pct: number };

  private newLoop(isFocus: boolean) {
    this.loop = new PracticeLoop({ passesRequired: isFocus ? 2 : this.assist.passesRequired, targetBpm: this.targetBpm, minTempoPct: 0.5, slow: this.slowOpts });
  }

  setBpm(b: number) { this.targetBpm = b; this.loop = new PracticeLoop({ passesRequired: this.loop.passesRequired, targetBpm: b, minTempoPct: 0.5, slow: this.slowOpts }); }

  get step(): PlanStep { return this.plan[Math.min(this.stepIdx, this.plan.length - 1)]; }
  get region(): Region {
    if (this.focus) return this.focus;
    const s = this.step;
    const c = this.chunks.find((x) => x.id === s.chunkIds[0])!;
    const last = this.chunks.find((x) => x.id === s.chunkIds[s.chunkIds.length - 1])!;
    return { startBeat: s.startBeat, endBeat: s.endBeat, label: s.label, firstMeasure: c.firstMeasure, lastMeasure: last.lastMeasure };
  }
  get bpm(): number { return this.loop.bpm; }

  notesInRegion(r = this.region) {
    return this.piece.notes.filter((n) => n.start >= r.startBeat - 1e-6 && n.start < r.endBeat - 1e-6 && (this.hand === 'both' || n.staff === this.hand));
  }

  evaluate(played: PlayedEvent[], t0: number): EvalReport {
    const r = this.region;
    return evaluate(this.piece, played, {
      bpm: this.bpm, t0, regionStartBeat: r.startBeat, regionEndBeat: r.endBeat, preset: PRESETS[this.assist.presetId], hand: this.hand,
    });
  }

  /** Apply an attempt result; returns what the UI should announce. */
  submit(report: EvalReport): { message: LoopMessage; stepDone: boolean; pieceDone: boolean; focusStarted: Region | null; focusEnded: boolean } {
    const res = this.loop.record(report);
    this.scores.push(report.overall);
    let stepDone = false, pieceDone = false, focusStarted: Region | null = null, focusEnded = false;
    if (!report.passed && !this.focus && report.faults.length) {
      const span = weakestSpan(report, this.piece, 2);
      const reg = this.region;
      if (span && (span.endMeasure - span.startMeasure + 1) < (reg.lastMeasure - reg.firstMeasure + 1)) {
        const c = makeChunk(this.piece, this.piece.measures[span.startMeasure].start, this.piece.measures[span.endMeasure].start + this.piece.measures[span.endMeasure].length, 99);
        const keepBpm = this.bpm;
        this.focus = { startBeat: c.startBeat, endBeat: c.endBeat, label: c.label, firstMeasure: c.firstMeasure, lastMeasure: c.lastMeasure };
        this.newLoop(true);
        this.loop.tempoPct = Math.min(1, keepBpm / this.targetBpm);
        focusStarted = this.focus;
      }
    }
    if (res.status === 'complete') {
      if (this.focus) { this.focus = null; this.newLoop(false); focusEnded = true; }
      else {
        stepDone = true;
        this.clearedSteps++;
        if (this.stepIdx >= this.plan.length - 1) { this.finished = true; pieceDone = true; }
        else { this.stepIdx++; this.newLoop(false); }
      }
    }
    return { message: res.message, stepDone, pieceDone, focusStarted, focusEnded };
  }

  get averageScore(): number { return this.scores.length ? this.scores.reduce((a, b) => a + b, 0) / this.scores.length : 0; }
  makeWait(): WaitSession { return new WaitSession(this.notesInRegion()); }
}
