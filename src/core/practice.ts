import type { EvalReport } from './evaluator';

export interface LoopOptions {
  /** number of consecutive passes needed to clear the passage */
  passesRequired: number;
  targetBpm: number;
  /** smallest tempo as a fraction of the target when slowing down */
  minTempoPct: number;
  /** after `after` misses in a row, play the passage at `pct` of the tempo until it is clean twice, then return to full tempo */
  slow?: { after: number; pct: number; passes?: number };
}

export type LoopMessage = 'cleared' | 'slower' | 'faster' | 'again' | 'keep' | 'slow' | 'normal';

export type LoopStatus = 'ready' | 'inprogress' | 'complete';

/**
 * "Play it until you get it": after failures the tempo eases off, after successes it
 * climbs back to the target. The passage is cleared after N consecutive passes at full tempo.
 */
export class PracticeLoop {
  attempt = 0;
  consecutive = 0;
  failStreak = 0;
  missRun = 0;
  slowMode = false;
  slowClean = 0;
  tempoPct = 1;
  status: LoopStatus = 'ready';
  history: { attempt: number; passed: boolean; bpm: number; overall: number }[] = [];

  constructor(private opts: LoopOptions) {}

  get bpm(): number { return Math.round(this.opts.targetBpm * this.tempoPct); }
  get passesRequired(): number { return this.opts.passesRequired; }

  record(report: EvalReport): { status: LoopStatus; message: LoopMessage; bpm: number } {
    this.attempt++;
    this.status = 'inprogress';
    this.history.push({ attempt: this.attempt, passed: report.passed, bpm: this.bpm, overall: report.overall });
    let message: LoopMessage = 'keep';
    if (this.slowMode) {
      // slow catch-up: need clean runs at the slow tempo, then back to full speed
      if (report.passed) {
        this.slowClean++;
        message = 'again';
        if (this.slowClean >= (this.opts.slow?.passes ?? 2)) {
          this.slowMode = false; this.tempoPct = 1; this.slowClean = 0; this.missRun = 0; this.consecutive = 0; this.failStreak = 0;
          message = 'normal';
        }
      } else { this.slowClean = 0; message = 'keep'; }
      return { status: this.status, message, bpm: this.bpm };
    }
    this.missRun = report.passed ? 0 : this.missRun + 1;
    if (!report.passed && this.opts.slow && this.missRun >= this.opts.slow.after) {
      this.slowMode = true; this.slowClean = 0; this.consecutive = 0; this.failStreak = 0;
      this.tempoPct = this.opts.slow.pct;
      return { status: this.status, message: 'slow', bpm: this.bpm };
    }
    if (report.passed) {
      this.failStreak = 0;
      if (this.tempoPct < 1) {
        this.tempoPct = Math.min(1, this.tempoPct + 0.1);
        this.consecutive = 0;
        message = 'faster';
      } else {
        this.consecutive++;
        if (this.consecutive >= this.opts.passesRequired) {
          this.status = 'complete';
          message = 'cleared';
        } else message = 'again';
      }
    } else {
      this.consecutive = 0;
      this.failStreak++;
      message = 'keep';
      if (this.failStreak >= 2 && this.tempoPct > this.opts.minTempoPct) {
        this.tempoPct = Math.max(this.opts.minTempoPct, Math.round((this.tempoPct - 0.1) * 100) / 100);
        this.failStreak = 0;
        message = 'slower';
      }
    }
    return { status: this.status, message, bpm: this.bpm };
  }
}
