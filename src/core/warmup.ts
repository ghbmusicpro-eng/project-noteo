/**
 * Scale warm-up before a piece: the player gets a few attempts at the scale of the piece's key.
 * After the last failed attempt Noteo demonstrates the scale, then asks for it once more.
 */
export type WarmupPhase = 'attempt' | 'demo' | 'replay' | 'done';

export interface WarmupEvent {
  type: 'ok' | 'wrong' | 'attemptFailed' | 'demoStart' | 'complete' | 'ignored';
  index?: number;
  attempt?: number;
  expected?: number;
  played?: number;
}

export class ScaleWarmup {
  phase: WarmupPhase = 'attempt';
  attempt = 1;
  index = 0;
  readonly failedAttempts: { attempt: number; at: number; expected: number; played: number }[] = [];

  constructor(public readonly scale: number[], public readonly maxAttempts = 3) {}

  get expected(): number | undefined { return this.scale[this.index]; }

  /** Feed a note-on. */
  press(midi: number): WarmupEvent {
    if (this.phase === 'done' || this.phase === 'demo') return { type: 'ignored' };
    const exp = this.scale[this.index];
    if (midi === exp) {
      const i = this.index;
      this.index++;
      if (this.index >= this.scale.length) {
        this.phase = 'done';
        return { type: 'complete', index: i, attempt: this.attempt };
      }
      return { type: 'ok', index: i, attempt: this.attempt };
    }
    // wrong note
    const info = { attempt: this.attempt, at: this.index, expected: exp, played: midi };
    if (this.phase === 'replay') {
      this.index = 0;
      return { type: 'wrong', ...info };
    }
    this.failedAttempts.push(info);
    this.index = 0;
    if (this.attempt >= this.maxAttempts) {
      this.phase = 'demo';
      return { type: 'demoStart', ...info };
    }
    this.attempt++;
    return { type: 'attemptFailed', ...info };
  }

  /** Call when the demonstration has finished playing. */
  demoFinished(): void {
    if (this.phase === 'demo') {
      this.phase = 'replay';
      this.index = 0;
    }
  }

  skip(): void { this.phase = 'done'; }
}
